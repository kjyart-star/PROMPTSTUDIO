import 'server-only'
import { createClient } from '@supabase/supabase-js'

/**
 * 서버 전용 관리 클라이언트 — 로그인 쿠키가 없는 백그라운드 작업(차트 자동 갱신)과
 * 본인 것만 읽히는 집계용 읽기(재생 이벤트)에 쓴다. 브라우저로 나가는 값은 만들지 않는다.
 * 서비스 키가 없으면 anon 키로 떨어진다(signed-url 라우트와 같은 방식).
 */
export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  )
}
