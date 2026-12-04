import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { resolveLegalState } from '@/lib/legal/serverProfile'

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
    // 연령 판정은 서버 저장값으로만 한다(예전 user_metadata 값은 여기서 서버로 옮긴다).
    const state = data.user ? await resolveLegalState(data.user) : 'needs'
    if (state === 'under14') {
      await supabase.auth.signOut()
      return NextResponse.json({ error: '만 14세 미만은 이용할 수 없어요.' }, { status: 403 })
    }
    const needsLegalProfile = state === 'needs'

    return NextResponse.json({ success: true, user: data.user, needsLegalProfile })
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || '로그인 처리 중 오류가 발생했습니다.' },
      { status: 500 }
    )
  }
}
