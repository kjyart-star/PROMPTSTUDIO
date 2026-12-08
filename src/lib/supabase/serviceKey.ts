/**
 * 서비스 키가 있어야만 하는 서버 경로용. 키가 없으면 공개(anon) 키로 대신 쓰지 않고 실패시킨다 —
 * anon 키로 스토리지를 쓰려다 정책 우회·오동작이 생기지 않게.
 */
export const hasServiceKey = () => !!process.env.SUPABASE_SERVICE_ROLE_KEY && !!process.env.NEXT_PUBLIC_SUPABASE_URL

export const SERVICE_KEY_MISSING = { error: '지금은 처리할 수 없어요. 잠시 뒤 다시 시도해 주세요.' }

/** 서비스 키로만 만든 클라이언트용 값. 없으면 던진다(호출 전에 hasServiceKey 로 503 을 먼저 돌려줄 것). */
export function serviceCreds(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('service key missing')
  return { url, key }
}
