import { NextResponse } from 'next/server'
import { adminDb, isResponse, requireAdminUser } from '@/lib/monetization/server'
import { runSettlement } from '@/lib/monetization/settlementRun'

/** 정산 회차 목록 — 관리자만 */
export async function GET() {
  const a = await requireAdminUser()
  if (isResponse(a)) return a
  const db = adminDb()
  if (!db) return NextResponse.json({ error: '서비스 키가 없어요.' }, { status: 503 })
  const { data } = await db.from('settlement_runs').select('*').order('id', { ascending: false }).limit(50)
  return NextResponse.json({ runs: data ?? [] })
}

/** 한 달 정산 계산(모의 실행) — 새 회차로 기록. 돈은 움직이지 않는다. */
export async function POST(request: Request) {
  const a = await requireAdminUser()
  if (isResponse(a)) return a
  const { month } = await request.json().catch(() => ({}))
  const r = await runSettlement(String(month ?? ''), a.user.id)
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 })
  return NextResponse.json(r)
}
