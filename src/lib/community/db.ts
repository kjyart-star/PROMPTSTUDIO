import { createClient as createAdminClient } from '@supabase/supabase-js'

export type Db = { from: (t: string) => any; rpc: (fn: string, args?: any) => any }

/** 서비스 키 클라이언트(서버 전용). 키가 없으면 null — 호출한 쪽이 503 으로 답한다. */
export function serviceDb(): Db | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createAdminClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) as unknown as Db
}
