import { createHash, createHmac, timingSafeEqual } from 'crypto'

/**
 * 서버 서명 재생 세션 — 재생이 시작될 때 서버가 {곡, 청취자, 기기, 시작 시각}에 서명한 표를 주고,
 * 유효 재생 확인 호출은 그 표가 있어야 하며 경과 시간은 서버 시계로 잰다(저장하지 않는 HMAC, DB 쓰기 없음).
 * 기기 id 는 서버가 내려 준 1st-party 쿠키(`cm_did`)이고, 로그에는 되돌릴 수 없는 해시만 남긴다.
 */
export const DEVICE_COOKIE = 'cm_did'
/** 세션 표가 유효한 최대 시간(곡 최대 2시간 + 여유) */
export const SESSION_MAX_AGE_SEC = 3 * 3600
/** 서버 경과 시간이 필요한 초에서 이만큼까지 모자라도 허용(네트워크·재생 시작 지연) */
export const SESSION_SLACK_SEC = 3

const secret = () => {
  const k = process.env.SUPABASE_SERVICE_ROLE_KEY
  return k ? `cm-play-session:${k}` : null
}
const salt = () => process.env.IP_SALT || 'suno-music-salt'

export const hashDevice = (deviceId: string) => createHash('sha256').update(`dev:${deviceId}${salt()}`).digest('hex').slice(0, 16)

export function readCookie(header: string | null, name: string): string | null {
  if (!header) return null
  for (const part of header.split(';')) {
    const i = part.indexOf('=')
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim())
  }
  return null
}

const mac = (s: string, track: string, listener: string, device: string, start: number) =>
  createHmac('sha256', s).update(`${track}\n${listener}\n${device}\n${start}`).digest('hex')

export function signSession(track: string, listener: string, deviceHash: string, startMs = Date.now()): string | null {
  const s = secret()
  return s ? `${startMs}.${mac(s, track, listener, deviceHash, startMs)}` : null
}

export type SessionCheck = { ok: true; startMs: number } | { ok: false; reason: 'missing' | 'bad' | 'expired' | 'future' }

export function verifySession(token: unknown, track: string, listener: string, deviceHash: string | null, now = Date.now()): SessionCheck {
  const s = secret()
  if (typeof token !== 'string' || !token) return { ok: false, reason: 'missing' }
  const m = /^(\d{12,14})\.([0-9a-f]{64})$/.exec(token)
  if (!s || !m || !deviceHash) return { ok: false, reason: 'bad' }
  const start = Number(m[1])
  const want = Buffer.from(mac(s, track, listener, deviceHash, start))
  const got = Buffer.from(m[2])
  if (want.length !== got.length || !timingSafeEqual(want, got)) return { ok: false, reason: 'bad' }
  if (start > now + 5000) return { ok: false, reason: 'future' }
  if (now - start > SESSION_MAX_AGE_SEC * 1000) return { ok: false, reason: 'expired' }
  return { ok: true, startMs: start }
}

/** 서버 경과 시간(초)이 이 곡에서 필요한 시간(−허용 오차)에 못 미치면 true */
export const elapsedTooShort = (elapsedSec: number, needSec: number) => elapsedSec < needSec - SESSION_SLACK_SEC
