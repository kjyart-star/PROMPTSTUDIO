import { NextResponse } from 'next/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { requireAiAccess } from '@/lib/auth/aiGate'
import { creditErrorResponse, spendCredits } from '@/lib/credits/suite'
import { refundNote, settleRefund } from '@/lib/credits/refund'
import { SUNO_COST_USD_PER_SONG, reportProviderUsage } from '@/lib/suite/provider'
import { createApipassOpTask, getSunoStatus, parseTaskRef } from '@/lib/suno/channel'
import { hasServiceKey, serviceCreds, SERVICE_KEY_MISSING } from '@/lib/supabase/serviceKey'
import { takeQuota } from '@/lib/studio/usageLimit'
import { buildMidi, pickMidiInstruments } from '@/lib/studio/midi'

/**
 * 분리한 스템으로 MIDI 받기 — 유료(music.midi).
 *   POST { historyId }   스템 분리가 끝난 곡만. 선차감 → 접수. 접수가 안 되면 바로 환불.
 *   GET  ?historyId=…    진행 확인. 끝나면 .mid 를 우리 스토리지에 저장하고 서명 주소를 준다.
 *                        공급사가 실패하면 여기서 한 번만 환불한다.
 * 상태는 곡의 form.midi 에 둔다(스템과 같은 방식).
 */
interface MidiState { status: 'processing' | 'done' | 'failed'; taskRef?: string; ledgerId?: string; attempt?: number; refunded?: boolean; path?: string }

const adminStorage = () => { const { url, key } = serviceCreds(); return createAdminClient(url, key) }

async function loadOwned(historyId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 }) } as const
  const { data: item, error } = await supabase.from('song_history').select('*').eq('id', historyId).eq('user_id', user.id).maybeSingle()
  if (error) return { error: NextResponse.json({ error: 'History lookup failed' }, { status: 500 }) } as const
  if (!item) return { error: NextResponse.json({ error: '곡을 찾을 수 없어요.' }, { status: 404 }) } as const
  return { supabase, user, item } as const
}

const signed = async (path: string) => (await adminStorage().storage.from('tracks').createSignedUrl(path, 3600)).data?.signedUrl ?? ''

export async function POST(request: Request) {
  try {
    if (!hasServiceKey()) return NextResponse.json(SERVICE_KEY_MISSING, { status: 503 })
    const gate = await requireAiAccess('suno/midi')
    if (!gate.ok) return gate.response
    const body = await request.json().catch(() => ({}))
    const historyId = typeof body.historyId === 'string' ? body.historyId : ''
    if (!historyId) return NextResponse.json({ error: 'historyId is required' }, { status: 400 })

    const owned = await loadOwned(historyId)
    if ('error' in owned) return owned.error
    const { supabase, user, item } = owned
    const form = (item.form && typeof item.form === 'object' ? item.form : {}) as Record<string, any>
    const prev = form.midi as MidiState | undefined
    if (prev?.status === 'processing') return NextResponse.json({ status: 'processing' })
    if (prev?.status === 'done') return NextResponse.json({ status: 'done' })

    const stemRef = form.stems?.status === 'done' && typeof form.stems.taskRef === 'string' ? form.stems.taskRef : ''
    if (!stemRef || parseTaskRef(stemRef).channel !== 'apipass') {
      return NextResponse.json({ error: '먼저 스템 분리를 마쳐야 MIDI 로 받을 수 있어요.' }, { status: 409 })
    }

    const limited = await takeQuota(user.id, 'ops')
    if (limited) return limited

    const attempt = (prev?.attempt ?? 0) + 1
    const spend = await spendCredits({ action: 'music.midi', idempotencyKey: `music.midi:${user.id}:${historyId}:${attempt}`, ref: historyId, reason: 'MIDI 변환' })
    if (!spend.ok) return creditErrorResponse(spend)

    const markFailed = (refunded: boolean) => supabase.from('song_history')
      .update({ form: { ...form, midi: { status: 'failed', attempt, refunded, ...(refunded ? {} : { ledgerId: spend.ledgerId }) } satisfies MidiState } })
      .eq('id', historyId).eq('user_id', user.id)
    const settle = (reason: string, detail?: unknown) => settleRefund({ supabase, userId: user.id, ledgerId: spend.ledgerId, reason, action: 'music.midi', ref: historyId, detail })

    const outcome = await createApipassOpTask('suno/midi', { taskId: parseTaskRef(stemRef).ref })
    if (!outcome.ok) {
      const settled = await settle('MIDI 접수 실패', { attempts: outcome.attempts })
      await markFailed(settled.refunded)
      return NextResponse.json({ error: `${outcome.message} ${refundNote(settled)}`, refunded: settled.refunded, refundPending: settled.pending }, { status: 502 })
    }
    const state: MidiState = { status: 'processing', taskRef: outcome.taskRef, ledgerId: spend.ledgerId, attempt }
    const { error: saveError } = await supabase.from('song_history').update({ form: { ...form, midi: state } }).eq('id', historyId).eq('user_id', user.id)
    if (saveError) {
      const settled = await settle('MIDI 기록 실패')
      await markFailed(settled.refunded)
      return NextResponse.json({ error: `MIDI 를 시작하지 못했어요. ${refundNote(settled)}`, refunded: settled.refunded, refundPending: settled.pending }, { status: 500 })
    }
    void reportProviderUsage({ providerId: 'apipass', action: 'music.midi', model: 'suno-midi', ref: outcome.taskRef, userId: user.id, costUsd: SUNO_COST_USD_PER_SONG.apipass })
    return NextResponse.json({ status: 'processing', balance: spend.balance })
  } catch (err) {
    console.error('Midi POST error:', err)
    return NextResponse.json({ error: 'MIDI 를 시작하지 못했어요.' }, { status: 500 })
  }
}

export async function GET(request: Request) {
  try {
    if (!hasServiceKey()) return NextResponse.json(SERVICE_KEY_MISSING, { status: 503 })
    const historyId = new URL(request.url).searchParams.get('historyId') || ''
    if (!historyId) return NextResponse.json({ error: 'historyId is required' }, { status: 400 })
    const owned = await loadOwned(historyId)
    if ('error' in owned) return owned.error
    const { supabase, user, item } = owned
    const form = (item.form && typeof item.form === 'object' ? item.form : {}) as Record<string, any>
    const st = form.midi as MidiState | undefined
    if (!st) return NextResponse.json({ status: 'none' })
    const save = (next: MidiState) => supabase.from('song_history').update({ form: { ...form, midi: next } }).eq('id', historyId).eq('user_id', user.id)

    if (st.status === 'done' && st.path) return NextResponse.json({ status: 'done', midiUrl: await signed(st.path) })
    if (st.status === 'failed') {
      let refunded = !!st.refunded
      if (!refunded && st.ledgerId) {
        refunded = (await settleRefund({ supabase, userId: user.id, ledgerId: st.ledgerId, reason: 'MIDI 실패 자동 환불', action: 'music.midi', ref: historyId })).refunded
        if (refunded) await save({ ...st, refunded: true })
      }
      return NextResponse.json({ status: 'failed', refunded })
    }
    if (!st.taskRef) return NextResponse.json({ status: 'processing' })

    const out = await getSunoStatus(st.taskRef)
    if (!out.ok || out.state === 'processing') return NextResponse.json({ status: 'processing' })

    const instruments = out.state === 'succeeded' ? pickMidiInstruments((out as any).raw) : null
    // 공급사가 success 라고 해도 노트가 아직 비어 있으면 끝난 것이 아니다 — 계속 기다린다
    if (out.state === 'succeeded' && !instruments) return NextResponse.json({ status: 'processing' })
    if (!instruments) {
      let refunded = !!st.refunded
      if (!refunded && st.ledgerId) {
        refunded = (await settleRefund({ supabase, userId: user.id, ledgerId: st.ledgerId, reason: 'MIDI 실패 자동 환불', action: 'music.midi', ref: historyId, detail: { providerMessage: out.message } })).refunded
      }
      console.error(`[suno] MIDI 실패 history=${historyId} refunded=${refunded}`)
      await save({ ...st, status: 'failed', refunded })
      return NextResponse.json({ status: 'failed', refunded })
    }
    try {
      const path = `midi/${user.id}/${historyId}.mid`
      const { error } = await adminStorage().storage.from('tracks').upload(path, buildMidi(instruments), { upsert: true, contentType: 'audio/midi' })
      if (error) throw error
      await save({ ...st, status: 'done', path })
      return NextResponse.json({ status: 'done', midiUrl: await signed(path) })
    } catch (e) {
      console.error('Midi store error:', e) // 아직 끝난 게 아니다 — 다음 조회에서 다시 저장한다(환불하지 않는다)
      return NextResponse.json({ status: 'processing' })
    }
  } catch (err) {
    console.error('Midi GET error:', err)
    return NextResponse.json({ error: '확인하지 못했어요.' }, { status: 500 })
  }
}
