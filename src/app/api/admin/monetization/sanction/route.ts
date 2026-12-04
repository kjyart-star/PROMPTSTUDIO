import { NextResponse } from 'next/server'
import { adminDb, isResponse, requireAdminUser } from '@/lib/monetization/server'
import { addSanction, shouldRestrict, type SanctionLevel } from '@/lib/monetization/sanctions'

/** 계정 제재 기록(관리자 전용) — 0 안내·1 경고·2 제한·3 정지·4 해지. 경고가 3회가 되면 자동으로 단계 2(올리기 제한). 기록은 추가만 된다. */
export async function POST(request: Request) {
  const a = await requireAdminUser()
  if (isResponse(a)) return a
  const db = adminDb()
  if (!db) return NextResponse.json({ error: '서비스 키가 없어요.' }, { status: 503 })
  const { userId, level, reason, songId } = await request.json().catch(() => ({}))
  if (typeof userId !== 'string' || !/^[0-9a-f-]{36}$/i.test(userId) || !Number.isInteger(level) || level < 0 || level > 4 || typeof reason !== 'string' || reason.trim().length < 2) {
    return NextResponse.json({ error: 'userId, level(0~4), reason 이 필요해요.' }, { status: 400 })
  }
  const { error } = await addSanction(db, { userId, level: level as SanctionLevel, reason: reason.trim(), songId: typeof songId === 'string' ? songId : null, createdBy: a.user.id })
  if (error) return NextResponse.json({ error: '기록하지 못했어요.' }, { status: 500 })
  let escalated = false
  if (level === 1) {
    const { count } = await db.from('account_sanctions').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('level', 1)
    if (shouldRestrict(count ?? 0) && (count ?? 0) % 3 === 0) { await addSanction(db, { userId, level: 2, reason: `경고 ${count}회 누적`, createdBy: a.user.id }); escalated = true }
  }
  return NextResponse.json({ ok: true, escalated })
}
