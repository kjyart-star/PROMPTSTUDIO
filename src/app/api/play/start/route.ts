import { NextResponse } from 'next/server'
import crypto from 'crypto'
import { createClient } from '@/lib/supabase/server'
import { hit } from '@/lib/rateLimit'
import { DEVICE_COOKIE, hashDevice, readCookie, signSession } from '@/lib/monetization/playSession'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * 재생 시작 — 서버 서명 재생 세션 발급. DB 를 읽거나 쓰지 않는다(서명만).
 * 기기 id 쿠키가 없으면 새로 만들어 내려 준다(1st-party, 1년). 로그인 여부에 따라 청취자 id 가 정해진다.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}))
  const trackId = body?.track_id
  if (typeof trackId !== 'string' || !UUID_RE.test(trackId)) return NextResponse.json({ error: 'invalid track_id' }, { status: 400 })

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0] ?? 'unknown'
  const ipHash = crypto.createHash('sha256').update(ip + (process.env.IP_SALT || 'suno-music-salt')).digest('hex').substring(0, 16)
  // 곡을 넘길 때마다 부르므로 넉넉히 허용하되 한 곳에서 무한 발급은 막는다(세 시간 안에 쓰지 않은 표는 어차피 쓸모없다)
  if (!hit(`play-start:${ipHash}`, 120, 60_000)) return NextResponse.json({ ok: true, session: null })

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const listener = user?.id ?? `ip:${ipHash}`

  let did = readCookie(req.headers.get('cookie'), DEVICE_COOKIE)
  const fresh = !did || !/^[0-9a-f-]{36}$/i.test(did)
  if (fresh) did = crypto.randomUUID()
  const session = signSession(trackId, listener, hashDevice(did!))

  const res = NextResponse.json({ ok: true, session })
  if (fresh) res.cookies.set(DEVICE_COOKIE, did!, { httpOnly: true, sameSite: 'lax', secure: true, path: '/', maxAge: 365 * 86400 })
  return res
}
