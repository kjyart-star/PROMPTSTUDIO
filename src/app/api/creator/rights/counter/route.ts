import { NextResponse } from 'next/server'
import { adminDb, isResponse, requireUser } from '@/lib/monetization/server'
import { parseCounter, restoreOnDate } from '@/lib/monetization/rights'
import { MODERATION } from '@/lib/monetization/config'
import { hit } from '@/lib/rateLimit'

/**
 * 재개 요구 — 권리자 통지로 숨겨진 내 곡에 권리 소명·진술을 내면, 권리자에게 알리고 재개 예정일을 정한다.
 * 그 날까지 권리자의 소송 제기 통지가 없으면 자동으로 재개된다(없으면 관리자가 판단). 곡 주인 본인만, 한 통지에 한 번.
 */
export async function POST(request: Request) {
  const a = await requireUser()
  if (isResponse(a)) return a
  if (!hit(`rights-counter:${a.user.id}`, 10, 3600_000)) return NextResponse.json({ error: '잠시 뒤 다시 시도해 주세요.' }, { status: 429 })
  const db = adminDb()
  if (!db) return NextResponse.json({ error: '지금은 처리할 수 없어요.' }, { status: 503 })
  const { noticeId, statement } = await request.json().catch(() => ({}))
  const text = parseCounter(statement)
  if (!Number.isInteger(noticeId)) return NextResponse.json({ error: 'noticeId 가 필요해요.' }, { status: 400 })
  if (!text) return NextResponse.json({ error: '권리를 가지고 있다는 소명을 10자 이상 적어 주세요.' }, { status: 400 })
  const { data: n } = await db.from('rights_notices').select('id, owner_id, status').eq('id', noticeId).eq('owner_id', a.user.id).maybeSingle()
  if (!n) return NextResponse.json({ error: '찾을 수 없어요.' }, { status: 404 })
  if (n.status !== 'hidden') return NextResponse.json({ error: '재개 요구를 할 수 없는 상태예요.' }, { status: 409 })
  const restoreOn = restoreOnDate()
  const { data: moved } = await db.from('rights_notices').update({ status: 'counter', counter_text: text, counter_at: new Date().toISOString(), restore_on: restoreOn }).eq('id', n.id).eq('status', 'hidden').select('id')
  if (!moved?.length) return NextResponse.json({ error: '이미 처리된 요청이에요.' }, { status: 409 })
  await db.from('rights_notice_events').insert({ notice_id: n.id, event: 'counter', note: `재개 요구 접수 — 재개 예정일 ${restoreOn}(${MODERATION.rightsRestoreAfterDays}일)`, actor: a.user.id })
  return NextResponse.json({ ok: true, restoreOn })
}
