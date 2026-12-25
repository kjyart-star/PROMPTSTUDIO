import { createClient as createAdminClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { hasAdminSecondFactor } from '@/lib/auth/adminSecond'
import { isBannedUser } from '@/lib/auth/ban'

/** 서비스 키 클라이언트(RLS 우회) — 서버 라우트 안에서만. 키가 없으면 null. */
export function adminDb() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!key || !process.env.NEXT_PUBLIC_SUPABASE_URL) return null
  return createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL, key)
}

export type Authed = { user: { id: string }; supabase: Awaited<ReturnType<typeof createClient>> }

/** 로그인(+정지 아님) 확인. 실패하면 응답을 돌려준다. */
export async function requireUser(): Promise<Authed | NextResponse> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: '로그인이 필요해요.' }, { status: 401 })
  if (await isBannedUser(supabase, user.id)) return NextResponse.json({ error: '이용이 제한된 계정입니다.' }, { status: 403 })
  return { user, supabase }
}

/** 관리자(+2차 확인) 확인 — 다른 관리자 라우트와 같은 규칙 */
export async function requireAdminUser(): Promise<Authed | NextResponse> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const { data: profile } = await supabase.from('profiles').select('is_admin').eq('id', user.id).single()
  if (!profile?.is_admin || !(await hasAdminSecondFactor(user.id))) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  return { user, supabase }
}

/** 관리자 계정인가(올리기 한도 면제용) — 조회가 실패하면 일반 사용자로 본다 */
export async function isAdminAccount(supabase: Authed['supabase'], userId: string): Promise<boolean> {
  try {
    const { data, error } = await supabase.from('profiles').select('is_admin').eq('id', userId).maybeSingle()
    return !error && data?.is_admin === true
  } catch {
    return false
  }
}

export const isResponse = (v: unknown): v is NextResponse => v instanceof NextResponse
