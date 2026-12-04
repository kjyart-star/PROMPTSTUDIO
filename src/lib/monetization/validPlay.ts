import { MONETIZATION } from './config'
import { elapsedTooShort } from './playSession'

export type ValidPlayInput = {
  playedSec: number // 실제로 들은 시간(클라이언트가 건너뛴 구간·음소거 구간을 빼고 센 값)
  durationSec: number | null // 곡 길이(모르면 null)
  listenerId: string // 로그인 사용자 id 또는 ip 해시
  ownerId: string | null // 곡 주인
  isPublished: boolean
  playsToday: number // 오늘(KST) 같은 사람·같은 곡의 유효 재생 수
  validWithinHour: boolean // 같은 사람이 같은 곡을 1시간 안에 이미 유효 재생했는가(바로 반복)
  /** 최근 30일 같은 기기 id 에서 유효 재생을 한 다른 로그인 계정 수(기기 id 가 있을 때만 센다) */
  otherAccountsSameDevice: number
  /** 같은 IP 에서 오늘 이 곡을 들은 다른 로그인 계정 수 — 통신망·회사·학교 공유 IP 가 있어 점수로만 쓴다(기기 id 가 같지 않으면 높은 문턱) */
  otherAccountsSameIp?: number
  /** 서버 서명 재생 세션 확인 결과. 생략하면 확인하지 않는다(옛 호출·테스트) */
  session?: 'ok' | 'missing' | 'bad'
  /** 세션 시작부터 지금까지 서버 시계로 잰 경과(초) */
  serverElapsedSec?: number
  /** 같은 청취자의 다른 유효 재생 구간과 겹치는가 */
  overlapping?: boolean
}

export type Suspect = 'owner' | 'repeat' | 'same-device' | 'impossible' | 'fast' | 'overlap'
export type ValidPlayResult = {
  valid: boolean
  reason: 'ok' | 'short' | 'unpublished' | 'daily-cap' | 'no-session' | Suspect
  /** 의심 재생 사유 — 값이 있으면 원장에 표시하고 정산·차트에서 뺀다 */
  suspect: Suspect | null
}

/** 같은 기기에서 서로 다른 계정이 이 수 이상이면 다계정 의심 */
export const SAME_DEVICE_ACCOUNT_LIMIT = 2
/** 기기 id 는 다른데 IP 만 같은 다른 계정이 이 수 이상이면 점수로 의심(공유 IP 정상 청취는 이보다 훨씬 적다고 본다 — 설정값) */
export const SAME_IP_ACCOUNT_LIMIT = 5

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
  if (i.session && i.session !== 'ok') return { valid: false, reason: 'no-session', suspect: null }
  if (i.session === 'ok' && i.serverElapsedSec !== undefined && elapsedTooShort(i.serverElapsedSec, need)) return bad('fast')
  if (i.overlapping) return bad('overlap')
  if (i.validWithinHour) return bad('repeat')
  if (i.otherAccountsSameDevice >= SAME_DEVICE_ACCOUNT_LIMIT) return bad('same-device')
  if ((i.otherAccountsSameIp ?? 0) >= SAME_IP_ACCOUNT_LIMIT) return bad('same-device')
  if (i.playsToday >= dailyCapPerListener) return { valid: false, reason: 'daily-cap', suspect: null }
  return { valid: true, reason: 'ok', suspect: null }
}

/** 한국 시각 기준 오늘 0시(UTC ISO) */
export function kstDayStartIso(now = new Date()): string {
  const kst = new Date(now.getTime() + 9 * 3600_000)
  kst.setUTCHours(0, 0, 0, 0)
  return new Date(kst.getTime() - 9 * 3600_000).toISOString()
}
