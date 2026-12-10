import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireAiAccess } from '@/lib/auth/aiGate'
import { SETUP_UNAVAILABLE_MESSAGE, refundConfigured } from '@/lib/credits/suite'
import { refundNote, settleRefund } from '@/lib/credits/refund'
import { generateSuiteText, suiteTextErrorResponse } from '@/lib/ai/suiteText'
import { COMPOSE_SYSTEM, buildUserContent, parseComposeReply, sanitizeDraft, sanitizeMessages } from '@/lib/studio/composeChat'

/**
 * 대화형 작곡 도우미 한 턴. 새 과금 키는 없다 — 가사 초안과 같은 텍스트 경로(`studio.prompt.gpt-4o-mini`)를
 * 쓰고, 차감·실패 환불은 게이트웨이가 한다. 형식이 깨져 읽지 못하면 한 번만 다시 시키고(멱등키 다름),
 * 둘 다 실패하면 두 차감을 모두 돌려준다(generate-lyrics 와 같은 규칙).
 */
const FORMAT_FAILED = '답을 정리하지 못했어요. 잠시 후 다시 시도해 주세요.'

export async function POST(request: Request) {
  try {
    const gate = await requireAiAccess('generate-lyrics')
    if (!gate.ok) return gate.response

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: '로그인이 필요해요.' }, { status: 401 })

    const body = await request.json().catch(() => ({}))
    const messages = sanitizeMessages(body?.messages)
    if (!messages) return NextResponse.json({ error: '보낼 말을 적어 주세요.' }, { status: 400 })
    const draft = sanitizeDraft(body?.draft)

    if (!refundConfigured()) {
      console.error('[credits] COOKIEPLAY_SERVICE_TOKEN 미설정 — 작곡 도우미를 차감 전에 막습니다')
      return NextResponse.json({ error: SETUP_UNAVAILABLE_MESSAGE }, { status: 503 })
    }

    const requestId = typeof body?.requestId === 'string' && /^[0-9a-f-]{36}$/i.test(body.requestId) ? body.requestId : crypto.randomUUID()
    const userContent = buildUserContent(messages, draft)
    const choice = 'gpt-4o-mini'

    const first = await generateSuiteText({ choice, system: COMPOSE_SYSTEM, user: userContent, idempotencyKey: `compose:${user.id}:${requestId}` })
    if (!first.ok) return suiteTextErrorResponse(first)
    const parsedFirst = parseComposeReply(first.text)
    if (parsedFirst) return NextResponse.json({ ...parsedFirst, balance: first.balance })

    const second = await generateSuiteText({
      choice,
      system: `${COMPOSE_SYSTEM}\n\nREMINDER: your previous reply could not be parsed. Output ONLY the raw JSON object.`,
      user: userContent,
      idempotencyKey: `compose:${user.id}:${requestId}:retry`,
    })
    if (second.ok) {
      const parsedSecond = parseComposeReply(second.text)
      if (parsedSecond) {
        await settleRefund({ supabase, userId: user.id, ledgerId: first.ledgerId ?? '', reason: '작곡 도우미 형식 오류로 재생성', action: 'compose', ref: requestId })
        return NextResponse.json({ ...parsedSecond, balance: second.balance })
      }
    }
    const r1 = await settleRefund({ supabase, userId: user.id, ledgerId: first.ledgerId ?? '', reason: '작곡 도우미 형식 오류', action: 'compose', ref: requestId })
    const r2 = second.ok
      ? await settleRefund({ supabase, userId: user.id, ledgerId: second.ledgerId ?? '', reason: '작곡 도우미 형식 오류', action: 'compose', ref: requestId })
      : { refunded: true, pending: false }
    const settled = { refunded: r1.refunded && r2.refunded, pending: r1.pending || r2.pending }
    return NextResponse.json({ error: `${FORMAT_FAILED} ${refundNote(settled)}`, refunded: settled.refunded }, { status: 502 })
  } catch (err) {
    console.error('API POST compose-chat error:', err)
    return NextResponse.json({ error: '작곡 도우미 중 오류가 발생했어요.' }, { status: 500 })
  }
}
