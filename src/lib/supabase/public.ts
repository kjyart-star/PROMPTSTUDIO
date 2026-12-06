import 'server-only'
import { createClient } from '@supabase/supabase-js'

/**
 * 로그인 쿠키를 읽지 않는 공개 읽기 전용 클라이언트 — 라이트(/m) 공개 페이지(홈·차트·소개·곡·앨범·공지)용.
 * 쿠키·헤더를 건드리면 페이지가 요청마다 서버에서 다시 그려지는(동적) 페이지가 되므로,
 * 로그인과 무관한 공개 데이터만 이 클라이언트로 읽어 ISR(revalidate)로 캐시한다.
 * 로그아웃 상태의 일반 요청(anon)과 같은 권한이다.
 */
export function createPublicClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  )
}
