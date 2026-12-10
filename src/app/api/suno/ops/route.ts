import { NextResponse } from 'next/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { requireAiAccess } from '@/lib/auth/aiGate'
import { creditErrorResponse, spendCredits } from '@/lib/credits/suite'
import { handleIntakeFailure } from '@/lib/suno/intakeFail'
import { SUNO_COST_USD_PER_SONG, reportProviderUsage } from '@/lib/suite/provider'
import { createApipassOpTask } from '@/lib/suno/channel'
import { hasServiceKey, serviceCreds, SERVICE_KEY_MISSING } from '@/lib/supabase/serviceKey'
import { takeQuota } from '@/lib/studio/usageLimit'
import {
  OP_ACTION, OP_LABEL, OP_MODEL, SOURCE_URL_TTL_SEC, UNSUPPORTED_MESSAGE,
  buildOpInput, opAvailable, opIdempotencyKey, type OpParams, type SunoOpKind,
} from '@/lib/suno/ops'

/**
 * 곡 도구(APIPASS 수노) — 연장 · 구간 다시 만들기 · 스타일 바꾸기 · 보컬 추가 · 반주 추가.
 *   POST { op, historyId, requestId, durationSec, ...params }
 *   순서: 소유·지원 확인 → 입력 검사(돈 받기 전) → 선차감 → 접수 → 새 곡 기록(처리 중).
 *   접수가 안 되면 바로 환불하고 기록을 「실패」로 남긴다. 접수 뒤의 진행·저장·실패 환불은
 *   기존 /api/suno/status 가 그대로 맡는다(결과 곡 2개는 새 곡으로 보관함에 저장된다).
 * 원곡은 건드리지 않는다.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const OPS = Object.keys(OP_ACTION) as SunoOpKind[]

/** 공급사가 받아 갈 원본 주소 — 우리 스토리지 경로면 서명 주소(6시간)를, 외부 공개 주소면 그대로 */
async function sourceUrlOf(audioUrl: string): Promise<string> {
  if (/^https?:\/\//i.test(audioUrl)) return audioUrl
  const { url, key } = serviceCreds()
  const { data } = await createAdminClient(url, key).storage.from('tracks').createSignedUrl(audioUrl, SOURCE_URL_TTL_SEC)
  return data?.signedUrl ?? ''
}

export async function POST(request: Request) {
  try {
    if (!hasServiceKey()) return NextResponse.json(SERVICE_KEY_MISSING, { status: 503 })
    const gate = await requireAiAccess('suno/ops')
    if (!gate.ok) return gate.response

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 })

    const body = await request.json().catch(() => ({}))
    const kind = body.op as SunoOpKind
    if (!OPS.includes(kind)) return NextResponse.json({ error: 'op is invalid' }, { status: 400 })
    const historyId = typeof body.historyId === 'string' ? body.historyId : ''
    if (!historyId) return NextResponse.json({ error: 'historyId is required' }, { status: 400 })
    const requestId = typeof body.requestId === 'string' && UUID_RE.test(body.requestId) ? body.requestId : ''
    if (!requestId) return NextResponse.json({ error: 'requestId is required' }, { status: 400 })

    const { data: item, error: lookupErr } = await supabase.from('song_history').select('*').eq('id', historyId).eq('user_id', user.id).maybeSingle()
    if (lookupErr) return NextResponse.json({ error: 'History lookup failed' }, { status: 500 })
    if (!item) return NextResponse.json({ error: '곡을 찾을 수 없어요.' }, { status: 404 })

    // 같은 요청이 다시 오면 같은 작업을 돌려준다(두 번 접수·차감하지 않는다)
    const { data: previous } = await supabase.from('song_history').select('id,suno_task_id').eq('id', requestId).eq('user_id', user.id).maybeSingle()
    if (previous?.suno_task_id) return NextResponse.json({ taskId: previous.suno_task_id, historyId: previous.id })
    if (previous) return NextResponse.json({ error: '이미 접수 중인 요청이에요.' }, { status: 409 })

    // 돈을 받기 전에 지원 여부와 입력을 모두 거른다
    if (!opAvailable(item, kind)) return NextResponse.json({ error: UNSUPPORTED_MESSAGE }, { status: 409 })
    const params = body as OpParams & { durationSec?: unknown }
    const durationSec = Number(body.durationSec)
    const needsUrl = kind === 'add_vocals' || kind === 'add_instrumental'
    const sourceUrl = needsUrl ? await sourceUrlOf(String(item.audio_url)) : undefined
    const built = buildOpInput(kind, item, params, { durationSec, sourceUrl })
    if (!built.ok) return NextResponse.json({ error: built.error }, { status: 400 })

    const limited = await takeQuota(user.id, 'ops')
    if (limited) return limited

    const form = { kind, source_history_id: historyId, requestId, ...(typeof item.form?.instrumentalOnly === 'boolean' && kind !== 'add_vocals' ? { instrumentalOnly: item.form.instrumentalOnly } : {}) }
    const { error: insertErr } = await supabase.from('song_history').insert({
      id: requestId, user_id: user.id, title: built.title,
      prompt: String(built.input.style ?? built.input.tags ?? item.prompt ?? ''),
      lyrics: String(built.input.prompt ?? built.input.fullLyrics ?? item.lyrics ?? ''),
      status: 'processing', is_published: false, form,
    })
    if (insertErr) return NextResponse.json({ error: '작업 기록을 만들지 못했어요.' }, { status: 500 })

    const action = OP_ACTION[kind]
    const spend = await spendCredits({ action, idempotencyKey: opIdempotencyKey(kind, user.id, requestId), ref: requestId, reason: OP_LABEL[kind] })
    if (!spend.ok) {
      await supabase.from('song_history').delete().eq('id', requestId).eq('user_id', user.id)
      return creditErrorResponse(spend)
    }

    const outcome = await createApipassOpTask(OP_MODEL[kind], built.input)
    if (!outcome.ok) {
      return handleIntakeFailure({ supabase, userId: user.id, historyId: requestId, form, ledgerId: spend.ledgerId, action, outcome })
    }

    void reportProviderUsage({
      providerId: 'apipass', action, model: `suno-${kind}`, ref: outcome.taskRef, userId: user.id, costUsd: SUNO_COST_USD_PER_SONG.apipass,
    })
    const { data: saved, error: saveErr } = await supabase.from('song_history')
      .update({ suno_task_id: outcome.taskRef, status: 'processing', form: { ...form, ...(spend.ledgerId ? { ledger_id: spend.ledgerId } : {}) } })
      .eq('id', requestId).eq('user_id', user.id).select('id').maybeSingle()
    if (saveErr || !saved) {
      return NextResponse.json({ error: '접수는 됐지만 기록을 남기지 못했어요. 고객센터에 문의해 주세요.', taskId: outcome.taskRef, historyId: requestId }, { status: 500 })
    }
    return NextResponse.json({ taskId: outcome.taskRef, historyId: requestId, balance: spend.balance })
  } catch (err) {
    console.error('suno/ops POST error:', err)
    return NextResponse.json({ error: '요청을 시작하지 못했어요.' }, { status: 500 })
  }
}
