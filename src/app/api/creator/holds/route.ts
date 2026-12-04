import { NextResponse } from 'next/server'
import { isResponse, requireUser } from '@/lib/monetization/server'

/** 내 정산 보류(이상치 확인 중)와 조정 줄 — 본인 것만(RLS). 표가 없으면 빈 목록. */
export async function GET() {
  const a = await requireUser()
  if (isResponse(a)) return a
  const { data: holds } = await a.supabase.from('settlement_holds').select('id, month, codes, status, appeal_due, appeal_text, resolve_note, created_at').order('created_at', { ascending: false }).limit(12)
  const { data: adjustments } = await a.supabase.from('settlement_adjustments').select('month, apply_month, amount_krw, reason').order('id', { ascending: false }).limit(24)
  return NextResponse.json({ holds: holds ?? [], adjustments: adjustments ?? [] })
}
