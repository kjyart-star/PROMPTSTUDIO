import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { unifiedAccountUrl } from '@/lib/account/unifiedUrl'

export const revalidate = 0

/**
 * 옛 계정 페이지 — 계정 편집은 쿠키플레이 「내 계정 › 프로필」 한 곳으로 통합됐다(2026-12-19).
 * 로그인한 사람은 그리로 보내고, 비로그인은 기존처럼 로그인 뒤 이 주소로 돌아온다(next=/account).
 * AccountClient 와 API 라우트는 남긴다 — 통합 폼이 같은 API 를 쓴다.
 *
 * 이전 설명: 쿠키플레이 「내 설정」 — 계정 관리의 정본.
 *
 * 로그인·프로필은 쿠키플레이가 전체 관리한다(대표 확정 원칙, 2026-08-28).
 * 사진·표시 이름·이메일·비밀번호·로그아웃은 전부 여기서 다루고,
 * 각 서비스(뮤직 포함)는 이 페이지로 링크만 건다. 저장되는 곳은
 * profiles 테이블 하나라 어디서 봐도 같은 값이 보인다.
 *
 * basePath 포함 최종 주소는 cookieplay.app/music/account — 허브가 나중에
 * /account 를 여기로 rewrite 해 붙인다.
 */
export default async function AccountPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login?next=/account')
  }

  const h = await headers()
  redirect(unifiedAccountUrl((n) => h.get(n)))
}
