import { serverError } from '@/lib/apiError'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { hit } from '@/lib/rateLimit'
import { withBase } from '@/lib/basePath'
import { passwordProblem, siteOrigin } from '@/lib/auth/siteOrigin'
import { checkLegalInput } from '@/lib/legal/consent'
import { adminClient, saveServerProfile } from '@/lib/legal/serverProfile'
import { birthdateRequired } from '@/lib/legal/flags'

/**
 * 회원가입 — 로그인(`/api/auth/login`)과 같은 모양으로 맞춘다.
 *
 * 이 프로젝트는 이메일 확인이 켜져 있다(`mailer_autoconfirm: false`). 그래서 가입 직후에는
 * 세션이 생기지 않고, 사용자는 메일함의 링크를 눌러야 한다. 그 사실을 `needsConfirmation`
 * 으로 그대로 돌려준다 — 화면이 "가입됐다"고만 말하면 사용자가 왜 못 들어가는지 모른다.
 *
 * 생년월일(만 14세 미만 차단)과 약관 동의는 화면 검사를 믿지 않고 여기서 다시 검사한다.
 * 계정을 만들기 전에 거르고, 통과한 값은 서버 전용 저장소(app_metadata)에 쓴다(스키마 변경 없음).
 */
export async function POST(request: Request) {
  try {
    // 도배 가입 방지: IP 당 1시간 10회(최선 노력 — 인스턴스 메모리)
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    if (!hit(`signup:ip:${ip}`, 10, 3600_000)) {
      return NextResponse.json({ error: '시도가 너무 많아요. 잠시 뒤 다시 시도해 주세요.' }, { status: 429, headers: { 'Retry-After': '3600' } })
    }
    const { email, password, next, birthDate, termsAgreed, marketingOptIn } = await request.json()

    if (!email || !password) {
      return NextResponse.json(
        { error: '이메일과 비밀번호를 입력해주세요.' },
        { status: 400 }
      )
    }
    const problem = passwordProblem(String(password), String(email))
    if (problem) {
      return NextResponse.json({ error: problem }, { status: 400 })
    }

    // 스위치가 꺼져 있으면 생년월일·약관 체크를 받지 않는다(안내 문구만 화면에 둔다).
    const required = birthdateRequired()
    const legal = required ? checkLegalInput({ birthDate, termsAgreed, marketingOptIn }) : null
    if (legal && !legal.ok) {
      return NextResponse.json({ error: legal.message, reason: legal.reason }, { status: 400 })
    }

    // 확인 메일의 링크가 돌아올 곳. 구글 로그인 콜백과 같은 라우트를 쓴다.
    const origin = siteOrigin(request)
    const redirectTo = `${origin}${withBase('/api/auth/callback')}?next=${encodeURIComponent(next || '/')}`

    // 생년월일은 서버만 쓸 수 있는 곳(app_metadata)에 둔다. 저장소를 못 쓰면 계정부터 만들지 않는다.
    if (required && !adminClient()) {
      return NextResponse.json({ error: '지금은 가입을 처리할 수 없어요. 잠시 뒤 다시 시도해 주세요.' }, { status: 500 })
    }

    const supabase = await createClient()
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: redirectTo },
    })

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    // 이미 있는 이메일이면 identities 가 비어 돌아온다 — 남의 계정에 값을 쓰지 않는다.
    // 저장에 실패해도 가입은 유지하고, 첫 로그인 때 한 번 더 묻는다.
    if (legal && legal.ok && data.user?.id && (data.user.identities?.length ?? 1) > 0) {
      await saveServerProfile(data.user.id, legal.metadata)
    }

    // 세션이 없으면 확인 메일을 기다리는 상태다.
    return NextResponse.json({
      success: true,
      needsConfirmation: !data.session,
    })
  } catch (err: any) {
    return serverError('auth/signup', err, '가입 처리 중 오류가 발생했습니다.')
  }
}
