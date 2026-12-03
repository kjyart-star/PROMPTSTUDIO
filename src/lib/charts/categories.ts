/** 상황별 카테고리 — 곡을 공개할 때 최대 2개까지 고르고, 차트에서 칩으로 걸러 본다. 값은 song_history.form.categories 에 저장한다(DB 변경 없음). */
export const CHART_CATEGORIES = [
  { id: 'christmas', ko: '겨울·크리스마스' },
  { id: 'love', ko: '사랑·설렘' },
  { id: 'breakup', ko: '이별' },
  { id: 'drive', ko: '드라이브' },
  { id: 'cafe', ko: '카페·휴식' },
  { id: 'workout', ko: '운동' },
  { id: 'night', ko: '새벽 감성' },
  { id: 'rain', ko: '비 오는 날' },
  { id: 'commute', ko: '출퇴근길' },
  { id: 'sleep', ko: '잠들기 전' },
  { id: 'trip', ko: '여행' },
  { id: 'comfort', ko: '위로' },
  { id: 'party', ko: '파티' },
  { id: 'focus', ko: '집중·공부' },
] as const

export type ChartCategoryId = (typeof CHART_CATEGORIES)[number]['id']
export const MAX_CATEGORIES = 2

const IDS = new Set<string>(CHART_CATEGORIES.map((c) => c.id))

/** 알 수 없는 값은 버리고, 중복을 없애고, 최대 2개로 자른다. */
export function sanitizeCategories(input: unknown): ChartCategoryId[] {
  if (!Array.isArray(input)) return []
  const out: ChartCategoryId[] = []
  for (const v of input) {
    if (typeof v === 'string' && IDS.has(v) && !out.includes(v as ChartCategoryId)) out.push(v as ChartCategoryId)
    if (out.length >= MAX_CATEGORIES) break
  }
  return out
}

export function categoryLabel(id: string): string {
  return CHART_CATEGORIES.find((c) => c.id === id)?.ko ?? id
}
