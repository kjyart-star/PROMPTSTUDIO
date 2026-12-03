import { NextResponse } from 'next/server'
import { isResponse, requireUser } from '@/lib/monetization/server'

/** 열리면 알려 주세요(사전 신청) — 로그인 사용자 1클릭. 본인 행만 읽고 쓴다(RLS). */
export async function GET() {
  const a = await requireUser()
  if (isResponse(a)) return a
  const { data } = await a.supabase.from('membership_waitlist').select('kind')
  return NextResponse.json({ kinds: (data ?? []).map((r: { kind: string }) => r.kind) })
}

export async function POST(request: Request) {
  const a = await requireUser()
  if (isResponse(a)) return a
  const { kind } = await request.json().catch(() => ({}))
  if (kind !== 'listener' && kind !== 'creator') return NextResponse.json({ error: 'kind 가 올바르지 않아요.' }, { status: 400 })
  const { error } = await a.supabase.from('membership_waitlist').insert({ user_id: a.user.id, kind })
  if (error && error.code !== '23505') return NextResponse.json({ error: '신청하지 못했어요. 잠시 뒤 다시 시도해 주세요.' }, { status: 500 })
  return NextResponse.json({ ok: true, already: error?.code === '23505' })
}
