import { NextResponse } from 'next/server'
import { isResponse, requireAdminUser } from '@/lib/monetization/server'
import { getSettings, mergeSettings, resetSettingsCache, saveSettings } from '@/lib/monetization/settings'

/** 수익화 설정값(이벤트 종료일·가격·배분율·이월 기준) — 관리자만 */
export async function GET() {
  const a = await requireAdminUser()
  if (isResponse(a)) return a
  resetSettingsCache()
  return NextResponse.json(await getSettings())
}

export async function PUT(request: Request) {
  const a = await requireAdminUser()
  if (isResponse(a)) return a
  const m = mergeSettings(await getSettings(), await request.json().catch(() => ({})))
  if (!m.ok) return NextResponse.json({ error: m.error }, { status: 400 })
  if (!(await saveSettings(m.value, a.user.id))) return NextResponse.json({ error: '저장하지 못했어요.' }, { status: 500 })
  return NextResponse.json(m.value)
}
