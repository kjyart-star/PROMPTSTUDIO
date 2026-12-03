/**
 * 곡 레벨 — 이미 있는 값(누적 재생 수, 좋아요 수)으로만 계산하는 단순한 점수.
 *   점수 = 재생 1회 × 1점 + 좋아요 1개 × 10점
 * 단계(점수 기준): 새싹 0 · 브론즈 100 · 실버 500 · 골드 2,000 · 플래티넘 10,000 · 마스터 50,000.
 * 같은 사람의 반복 재생도 재생 수에는 들어가므로, 차트 순위(서로 다른 청취자 수)와는 별개의 참고 지표다.
 * 산식은 화면에도 그대로 적어 둔다(투명하게).
 */
export const LEVELS = [
  { id: 'seed', ko: '새싹', min: 0 },
  { id: 'bronze', ko: '브론즈', min: 100 },
  { id: 'silver', ko: '실버', min: 500 },
  { id: 'gold', ko: '골드', min: 2000 },
  { id: 'platinum', ko: '플래티넘', min: 10000 },
  { id: 'master', ko: '마스터', min: 50000 },
] as const

export const LIKE_WEIGHT = 10

export interface TrackLevel {
  score: number
  level: (typeof LEVELS)[number]
  next: (typeof LEVELS)[number] | null
  /** 현재 단계 안에서 다음 단계까지 채운 비율 0~1 (마스터는 1) */
  progress: number
}

const num = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

export function trackLevel(plays: unknown, likes: unknown): TrackLevel {
  const score = num(plays) + num(likes) * LIKE_WEIGHT
  let idx = 0
  LEVELS.forEach((l, i) => { if (score >= l.min) idx = i })
  const level = LEVELS[idx]
  const next = LEVELS[idx + 1] ?? null
  const progress = next ? (score - level.min) / (next.min - level.min) : 1
  return { score, level, next, progress }
}
