import { NextResponse } from 'next/server'
import { adminDb, isResponse, requireUser } from '@/lib/monetization/server'
import { hit } from '@/lib/rateLimit'

/** 소명서 제출 — 내 정산 보류에 한 번, 기한 안에. 접수되면 다음 회차의 재계산 결과와 함께 운영팀이 본다. */
export async function POST(request: Request) {
  const a = await requireUser()
  if (isResponse(a)) return a
  if (!hit(`hold-appeal:${a.user.id}`, 10, 3600_000)) return NextResponse.json({ error: '잠시 뒤 다시 시도해 주세요.' }, { status: 429 })
  const db = adminDb()
  if (!db) return NextResponse.json({ error: '지금은 처리할 수 없어요.' }, { status: 503 })
  const { holdId, text } = await request.json().catch(() => ({}))
  const body = typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, 2000) : ''
  if (!Number.isInteger(holdId)) return NextResponse.json({ error: 'holdId 가 필요해요.' }, { status: 400 })
  if (body.length < 10) return NextResponse.json({ error: '소명 내용을 10자 이상 적어 주세요.' }, { status: 400 })
  const { data: h } = await db.from('settlement_holds').select('id, creator_id, status, appeal_due').eq('id', holdId).eq('creator_id', a.user.id).maybeSingle()
  if (!h) return NextResponse.json({ error: '찾을 수 없어요.' }, { status: 404 })
  if (h.status !== 'hold') return NextResponse.json({ error: '소명을 낼 수 없는 상태예요.' }, { status: 409 })
  if (h.appeal_due && Date.parse(h.appeal_due) < Date.now()) return NextResponse.json({ error: '소명 기한이 지났어요.' }, { status: 410 })
  const { data: moved } = await db.from('settlement_holds').update({ status: 'appealed', appeal_text: body, appeal_at: new Date().toISOString() }).eq('id', h.id).eq('status', 'hold').select('id')
  if (!moved?.length) return NextResponse.json({ error: '이미 접수됐어요.' }, { status: 409 })
  return NextResponse.json({ ok: true })
}
