/** HOT / NEW 배지 기준 — 한 곳에서만 정한다. 화면은 모두 이 함수를 쓴다. */
export const NEW_WITHIN_DAYS = 15
/** 차트(재생+좋아요 합계) 상위 몇 곡까지 HOT 인지 */
export const HOT_TOP_N = 2
/** HOT 이 되려면 재생+좋아요 합계가 최소 이만큼은 있어야 한다(0점 곡은 HOT 아님) */
export const HOT_MIN_SCORE = 1

const DAY = 24 * 60 * 60 * 1000

export function isNewTrack(createdAt?: string | null, now: number = Date.now()): boolean {
  if (!createdAt) return false
  const t = new Date(createdAt).getTime()
  return Number.isFinite(t) && now - t >= 0 && now - t < NEW_WITHIN_DAYS * DAY
}

export function newCutoffIso(now: number = Date.now()): string {
  return new Date(now - NEW_WITHIN_DAYS * DAY).toISOString()
}

type Scored = { id: string; play_count?: number | null; like_count?: number | null }
const score = (t: Scored) => (t.play_count || 0) + (t.like_count || 0)

/** 목록 안에서 재생+좋아요 합계 상위 HOT_TOP_N 곡의 id (점수 HOT_MIN_SCORE 미만 제외) */
export function hotIds(list: Scored[]): Set<string> {
  return new Set(
    [...list].filter(t => score(t) >= HOT_MIN_SCORE).sort((a, b) => score(b) - score(a)).slice(0, HOT_TOP_N).map(t => t.id),
  )
}
