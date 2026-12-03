import { MONETIZATION } from './config'

export type ValidPlayInput = {
  playedSec: number // 실제로 들은 시간(클라이언트가 건너뛴 구간·음소거 구간을 빼고 센 값)
  durationSec: number | null // 곡 길이(모르면 null)
  listenerId: string // 로그인 사용자 id 또는 ip 해시
  ownerId: string | null // 곡 주인
  isPublished: boolean
  playsToday: number // 오늘(KST) 같은 사람·같은 곡의 유효 재생 수
  validWithinHour: boolean // 같은 사람이 같은 곡을 1시간 안에 이미 유효 재생했는가(바로 반복)
  otherAccountsSameDevice: number // 오늘 같은 기기(IP 해시)에서 이 곡을 들은 다른 로그인 계정 수
}

export type Suspect = 'owner' | 'repeat' | 'same-device' | 'impossible'
export type ValidPlayResult = {
  valid: boolean
  reason: 'ok' | 'short' | 'unpublished' | 'daily-cap' | Suspect
  /** 의심 재생 사유 — 값이 있으면 원장에 표시하고 정산·차트에서 뺀다 */
  suspect: Suspect | null
}

/** 같은 기기에서 서로 다른 계정이 이 수 이상이면 다계정 의심 */
export const SAME_DEVICE_ACCOUNT_LIMIT = 2

/** 유효 재생 판정(정산 기준용). 서버가 곡 길이·주인을 직접 조회한 값으로만 판단한다. */
export function judgeValidPlay(i: ValidPlayInput): ValidPlayResult {
  const { minSeconds, minRatio, dailyCapPerListener } = MONETIZATION.validPlay
  const bad = (s: Suspect): ValidPlayResult => ({ valid: false, reason: s, suspect: s })
  if (!i.isPublished) return { valid: false, reason: 'unpublished', suspect: null }
  if (i.ownerId && i.listenerId === i.ownerId) return bad('owner')
  // 곡 길이보다 훨씬 길게 들었다는 값은 만들어낸 값이다(봇·반복 호출)
  if (i.durationSec && i.playedSec > i.durationSec + 5) return bad('impossible')
  const need = Math.max(minSeconds, i.durationSec ? Math.ceil(i.durationSec * minRatio) : 0)
  if (i.playedSec < need) return { valid: false, reason: 'short', suspect: null }
  if (i.validWithinHour) return bad('repeat')
  if (i.otherAccountsSameDevice >= SAME_DEVICE_ACCOUNT_LIMIT) return bad('same-device')
  if (i.playsToday >= dailyCapPerListener) return { valid: false, reason: 'daily-cap', suspect: null }
  return { valid: true, reason: 'ok', suspect: null }
}

/** 한국 시각 기준 오늘 0시(UTC ISO) */
export function kstDayStartIso(now = new Date()): string {
  const kst = new Date(now.getTime() + 9 * 3600_000)
  kst.setUTCHours(0, 0, 0, 0)
  return new Date(kst.getTime() - 9 * 3600_000).toISOString()
}
