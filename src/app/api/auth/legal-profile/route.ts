import { serverError } from '@/lib/apiError'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { checkLegalInput } from '@/lib/legal/consent'
import { birthdateRequired } from '@/lib/legal/flags'
import { resolveLegalState, saveServerProfile } from '@/lib/legal/serverProfile'

/**
 * 기존 회원·구글로 들어온 회원이 생년월일과 약관 동의를 한 번만 남기는 길.
 *
 * - 로그인 세션 필수.
 * - 만 나이는 서버가 다시 계산한다. 만 14세 미만이면 403 과 가입 불가 문구를 돌려주고 로그아웃한다.
 * - 이미 생년월일이 있으면 덮어쓰지 않고 거부한다(나이를 고쳐 쓰는 길을 막는다).
 */
export async function POST(request: Request) {
  if (!birthdateRequired()) {
    return NextResponse.json({ error: 'not_enabled' }, { status: 404 })
  }
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: '먼저 로그인해 주세요.' }, { status: 401 })
    }
    // 서버 저장값이 있으면(예전 user_metadata 값은 여기서 옮겨진다) 바꾸지 않는다.
    const state = await resolveLegalState(user)
    if (state === 'under14') {
      await supabase.auth.signOut()
      return NextResponse.json({ error: '만 14세 미만은 가입할 수 없어요.', reason: 'under14' }, { status: 403 })
    }
    if (state === 'ok') {
      return NextResponse.json({ error: '이미 확인된 계정이에요.' }, { status: 409 })
    }

    const { birthDate, termsAgreed, marketingOptIn } = await request.json()
    const legal = checkLegalInput({ birthDate, termsAgreed, marketingOptIn })
    if (!legal.ok) {
      if (legal.reason === 'under14') {
        await supabase.auth.signOut()
        return NextResponse.json({ error: legal.message, reason: legal.reason }, { status: 403 })
      }
      return NextResponse.json({ error: legal.message, reason: legal.reason }, { status: 400 })
    }

    const saved = await saveServerProfile(user.id, legal.metadata)
    if (saved === 'exists') {
      return NextResponse.json({ error: '이미 확인된 계정이에요.' }, { status: 409 })
    }
    if (saved !== 'saved') {
      return NextResponse.json({ error: '저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.' }, { status: 500 })
    }
    return NextResponse.json({ success: true })
  } catch (err: any) {
    return serverError('auth/legal-profile', err, '저장 중 오류가 발생했습니다.')
  }
}
