import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { email, password } = body

    if (!email || !password) {
      return NextResponse.json(
        { error: '이메일과 비밀번호를 입력해주세요.' },
        { status: 400 }
      )
    }

    const supabase = await createClient()
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    // 생년월일을 아직 안 받은 기존 회원 — 화면이 한 번만 물어보고 보낸다.
    const needsLegalProfile = !data.user?.user_metadata?.birth_date

    return NextResponse.json({ success: true, user: data.user, needsLegalProfile })
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || '로그인 처리 중 오류가 발생했습니다.' },
      { status: 500 }
    )
  }
}
