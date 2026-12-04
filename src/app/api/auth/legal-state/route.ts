import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { resolveLegalState } from '@/lib/legal/serverProfile'

/** 로그인한 사람의 생년월일 확인 상태(서버 저장값 기준). 화면이 자동 이동 여부를 정할 때 쓴다. */
export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ state: 'anonymous' }, { status: 401 })
  const state = await resolveLegalState(user)
  if (state === 'under14') await supabase.auth.signOut()
  return NextResponse.json({ state })
}
