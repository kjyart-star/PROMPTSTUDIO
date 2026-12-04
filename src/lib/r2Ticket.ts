import { createHmac, timingSafeEqual } from 'crypto'

/**
 * 음원 저장소(R2) 접근 표 — 워커와 앱이 비밀을 나눠 갖지 않도록, 워커는 표를 앱에 물어 확인한다(ticket-check).
 * 표 = `만료초.HMAC(작업|키|옮길곳|만료)`. 서버(앱)만 만들고 확인한다. 키는 서버 전용 환경값에서 파생한다.
 */
export type TicketOp = 'put' | 'get' | 'move' | 'delete'

const secret = (): string | null => {
  const k = process.env.SUPABASE_SERVICE_ROLE_KEY
  return k ? `cm-r2-ticket:${k}` : null
}
const mac = (s: string, op: string, key: string, to: string, exp: number) =>
  createHmac('sha256', s).update(`${op}\n${key}\n${to}\n${exp}`).digest('hex')

export function signTicket(op: TicketOp, key: string, ttlSec: number, to = '', now = Date.now()): string | null {
  const s = secret()
  if (!s) return null
  const exp = Math.floor(now / 1000) + ttlSec
  return `${exp}.${mac(s, op, key, to, exp)}`
}

export function verifyTicket(op: TicketOp, key: string, ticket: unknown, to = '', now = Date.now()): boolean {
  const s = secret()
  if (!s || typeof ticket !== 'string') return false
  const m = /^(\d{9,12})\.([0-9a-f]{64})$/.exec(ticket)
  if (!m) return false
  const exp = Number(m[1])
  if (exp < Math.floor(now / 1000)) return false
  const want = Buffer.from(mac(s, op, key, to, exp))
  const got = Buffer.from(m[2].padEnd(64, '0'))
  return want.length === got.length && timingSafeEqual(want, got)
}

/** 올리기 임시 위치(공개 아님) — 통과한 곡도 이 키를 audio_url 로 쓴다. 공개 여부는 곡의 is_published 가 정한다. */
export const UPLOAD_KEY_RE = /^uploads\/[0-9a-f-]{36}\/upload-[0-9a-f-]{36}\.(mp3|wav)$/
/** 반려 파일 격리 위치 */
export const QUARANTINE_KEY_RE = /^quarantine\/[0-9a-f-]{36}\/upload-[0-9a-f-]{36}\.(mp3|wav)$/
export const toQuarantineKey = (uploadKey: string) => uploadKey.replace(/^uploads\//, 'quarantine/')
export const isStagedKey = (key: string) => UPLOAD_KEY_RE.test(key) || QUARANTINE_KEY_RE.test(key)

/** 음원 워커 주소(읽기·올리기 공용) */
export const R2_WORKER_ORIGIN = 'https://cookiemusic-cdn.kjyart.workers.dev'
