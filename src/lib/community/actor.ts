import { NextResponse } from 'next/server'
import crypto from 'crypto'
import { createClient } from '@/lib/supabase/server'
import { hasAdminSecondFactor } from '@/lib/auth/adminSecond'
import { serviceDb, type Db } from './db'

export interface Actor { id: string; isAdmin: boolean; adminVerified: boolean }

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status })
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** 요청한 사람이 누구인지(로그인 필수 경로용). 비로그인 401, 정지 계정 403, 서비스 키 없음 503. */
export async function requireActor(opts: { allowBanned?: boolean } = {}): Promise<{ actor: Actor; db: Db } | { res: NextResponse }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { res: json({ error: '로그인이 필요해요.' }, 401) }
  const db = serviceDb()
  if (!db) return { res: json({ error: '지금은 이용할 수 없어요. 잠시 뒤에 다시 해 주세요.' }, 503) }
  const { data: prof } = await db.from('profiles').select('is_admin, is_banned').eq('id', user.id).maybeSingle()
  if (prof?.is_banned && !opts.allowBanned) return { res: json({ error: '이용이 제한된 계정이에요.' }, 403) }
  const isAdmin = !!prof?.is_admin
  const adminVerified = isAdmin ? await hasAdminSecondFactor(user.id).catch(() => false) : false
  return { actor: { id: user.id, isAdmin, adminVerified }, db }
}

/** 조회 중복 제거용 사람 식별(로그인 id 또는 IP 해시) */
export function viewerKey(req: Request, userId?: string | null): string {
  if (userId) return `u:${userId}`
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  return 'ip:' + crypto.createHash('sha256').update(ip + (process.env.IP_SALT || 'suno-music-salt')).digest('hex').slice(0, 16)
}
