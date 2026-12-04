import { createClient as createServiceClient } from '@supabase/supabase-js'
import { checkBirth } from './age'
import { TERMS_VERSION, type LegalMetadata } from './consent'
import { birthdateRequired } from './flags'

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

const LOCK_STALE_MS = 30_000

/**
 * 서버 저장값을 쓴다. 이미 있으면 거부(`exists`).
 *
 * 동시 요청 경쟁을 막으려고 먼저 `user_legal_lock`(계정당 한 행, 기본키)에 자리를 잡는다.
 * 자리를 못 잡으면(= 다른 요청이 처리 중이거나 이미 끝남) 바꾸지 않는다. 쓰기에 실패하면
 * 자기가 잡은 자리만 되돌려 다시 시도할 수 있게 한다. 30초 넘은 자리는 중간에 멈춘 것으로 본다.
 */
export async function saveServerProfile(
  userId: string,
  meta: LegalMetadata
): Promise<'saved' | 'exists' | 'unavailable'> {
  const admin = adminClient()
  if (!admin) return 'unavailable'
  const { data, error: readErr } = await admin.auth.admin.getUserById(userId)
  if (readErr || !data?.user) return 'unavailable'
  if (serverBirth(data.user as UserLike)) return 'exists'

  const ins = await admin.from('user_legal_lock').insert({ user_id: userId })
  if (ins.error) {
    if ((ins.error as { code?: string }).code !== '23505') return 'unavailable'
    const { data: row } = await admin.from('user_legal_lock').select('created_at').eq('user_id', userId).maybeSingle()
    const age = row?.created_at ? Date.now() - new Date(row.created_at as string).getTime() : 0
    if (age < LOCK_STALE_MS) return 'exists'
  }

  const { error } = await admin.auth.admin.updateUserById(userId, {
    app_metadata: { legal_profile: meta },
  })
  if (error) {
    await admin.from('user_legal_lock').delete().eq('user_id', userId)
    return 'unavailable'
  }
  return 'saved'
}

/**
 * 연령 판정은 서버 저장값으로만 한다.
 * 서버 저장값이 없고 예전 user_metadata 값이 있으면 그 값을 검사한 뒤 서버로 옮긴다(한 번).
 */
export async function resolveLegalState(user: UserLike, now: Date = new Date()): Promise<LegalState> {
  // 스위치가 꺼져 있으면 묻지도 막지도 않는다(저장된 값은 그대로 둔다).
  if (!birthdateRequired()) return 'ok'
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
