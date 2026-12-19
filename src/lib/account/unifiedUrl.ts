/**
 * 계정 편집은 쿠키플레이 「내 계정 › 프로필」 한 곳으로 통합됐다. 쿠키뮤직의 옛 계정 페이지(/music/account)는
 * 그곳으로 보내기만 한다 — 페이지·API 는 지우지 않는다(통합 폼이 같은 API 를 쓴다).
 *
 * 허브 경로라 basePath(/music)가 붙으면 안 된다. redirect() 에 상대 경로를 주면 basePath 가 붙을 수 있어
 * 오리진을 붙인 절대 주소로 보낸다: 로컬은 NEXT_PUBLIC_SUITE_ORIGIN, 운영은 요청이 들어온 호스트(허브와 같은 오리진).
 */
export const UNIFIED_ACCOUNT_PATH = '/account'

export function unifiedAccountUrl(
  get: (name: string) => string | null,
  suiteOrigin: string = process.env.NEXT_PUBLIC_SUITE_ORIGIN ?? '',
): string {
  const fixed = suiteOrigin.replace(/\/+$/, '')
  if (fixed) return `${fixed}${UNIFIED_ACCOUNT_PATH}`
  // 본체가 /music 을 이 앱의 자체 도메인(music.<본체 도메인>)으로 중계하므로, 요청 호스트가 그 도메인으로
  // 들어온다. 그대로 쓰면 이 앱의 /account(자기 자신)로 돌아가므로 본체 도메인으로 바꾼다.
  const host = (get('x-forwarded-host') ?? get('host'))?.replace(/^music\./, '')
  const proto = get('x-forwarded-proto') ?? 'https'
  return host ? `${proto}://${host}${UNIFIED_ACCOUNT_PATH}` : UNIFIED_ACCOUNT_PATH
}
