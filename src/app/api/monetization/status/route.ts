import { NextResponse } from 'next/server'
import { getSettings, isEventOpen } from '@/lib/monetization/settings'

/** 공개: 이벤트 상태와 공개해도 되는 설정값(가격·배분율은 정해졌을 때만 숫자, 아니면 null) */
export async function GET() {
  const s = await getSettings()
  const res = NextResponse.json({ eventOpen: isEventOpen(s), eventEndsOn: s.eventEndsOn, prices: s.prices, revenueShareRate: s.settlement.revenueShareRate, carryoverMinKrw: s.settlement.carryoverMinKrw })
  res.headers.set('Cache-Control', 'public, max-age=60')
  return res
}
