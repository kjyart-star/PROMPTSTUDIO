import { createClient as createServiceClient } from '@supabase/supabase-js'
import { checkBirth } from './age'
import { TERMS_VERSION, type LegalMetadata } from './consent'

/**
 * 생년월일·약관 동의 기록은 **서버만 쓰는 곳(Supabase app_metadata.legal_profile)** 에 둔다.
 * user_metadata 는 로그인한 사람이 브라우저에서 직접 고칠 수 있어서 연령 판정에 쓰지 않는다.
 * 한 번 저장된 값은 바꾸지 않는다.
 */
export type LegalState = 'ok' | 'needs' | 'under14'

type UserLike = {
  id: string
  app_metadata?: Record<string, any> | null
  user_metadata?: Record<string, any> | null
}

export function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createServiceClient(url, key, { auth: { persistSession: false } })
}

export const serverBirth = (u: UserLike): string | null => {
  const v = u.app_metadata?.legal_profile?.birth_date
  return typeof v === 'string' && v ? v : null
}

/** 서버 저장값을 쓴다. 이미 있으면 거부(`exists`). */
export async function saveServerProfile(
  userId: string,
  meta: LegalMetadata
): Promise<'saved' | 'exists' | 'unavailable'> {
  const admin = adminClient()
  if (!admin) return 'unavailable'
  const { data, error: readErr } = await admin.auth.admin.getUserById(userId)
  if (readErr || !data?.user) return 'unavailable'
  if (serverBirth(data.user as UserLike)) return 'exists'
  const { error } = await admin.auth.admin.updateUserById(userId, {
    app_metadata: { legal_profile: meta },
  })
  return error ? 'unavailable' : 'saved'
}

/**
 * 연령 판정은 서버 저장값으로만 한다.
 * 서버 저장값이 없고 예전 user_metadata 값이 있으면 그 값을 검사한 뒤 서버로 옮긴다(한 번).
 */
export async function resolveLegalState(user: UserLike, now: Date = new Date()): Promise<LegalState> {
  const stored = serverBirth(user)
  if (stored) {
    return checkBirth(stored, now).status === 'under14' ? 'under14' : 'ok'
  }
  const legacy = user.user_metadata?.birth_date
  if (typeof legacy !== 'string' || !legacy) return 'needs'
  const chk = checkBirth(legacy, now)
  if (chk.status === 'under14') return 'under14'
  if (chk.status !== 'ok') return 'needs'
  const moved = await saveServerProfile(user.id, {
    birth_date: legacy,
    terms_version: String(user.user_metadata?.terms_version || TERMS_VERSION),
    terms_agreed_at: String(user.user_metadata?.terms_agreed_at || now.toISOString()),
    marketing_opt_in: user.user_metadata?.marketing_opt_in === true,
  })
  return moved === 'unavailable' ? 'needs' : 'ok'
}
