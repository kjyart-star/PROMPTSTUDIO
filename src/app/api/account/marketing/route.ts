import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { readMarketing, setMarketing } from '@/lib/legal/serverProfile'

/** 이벤트·혜택 소식 수신 동의 — 계정 설정의 토글 하나. 기본 꺼짐, 로그인한 본인만. */
export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: '먼저 로그인해 주세요.' }, { status: 401 })
  return NextResponse.json({ optIn: readMarketing(user) })
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: '먼저 로그인해 주세요.' }, { status: 401 })
  const body = await request.json().catch(() => ({}))
  if (typeof body.optIn !== 'boolean') {
    return NextResponse.json({ error: '값을 다시 확인해 주세요.' }, { status: 400 })
  }
  const ok = await setMarketing(user.id, body.optIn)
  if (!ok) return NextResponse.json({ error: '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.' }, { status: 500 })
  return NextResponse.json({ optIn: body.optIn })
}
