import { rankPeriod } from './periodRanking'
import { CHART_CATEGORIES, sanitizeCategories, type ChartCategoryId } from './categories'

/** 첫 화면 띠 데이터 — 급상승(최근 1일 청취자가 직전 1일보다 늘어난 곡)과 곡이 있는 상황 카테고리. 데이터가 없으면 빈 배열(띠를 그리지 않는다). */
export interface StripSong { id: string; title: string; total: number; createdAt?: string; coverUrl?: string | null; artistName?: string; categories?: unknown }
export interface RisingItem { id: string; title: string; coverUrl: string | null; artistName: string; gain: number }
export interface CategoryItem { id: ChartCategoryId; ko: string; count: number }

export const RISING_LIMIT = 6

export function buildHomeStrips(songs: StripSong[], cur: Record<string, number>, prev: Record<string, number>) {
  const byId = new Map(songs.map((s) => [s.id, s]))
  const rising: RisingItem[] = rankPeriod(songs, cur, prev, 'rising')
    .slice(0, RISING_LIMIT)
    .map((r) => {
      const s = byId.get(r.id)!
      return { id: r.id, title: s.title, coverUrl: s.coverUrl ?? null, artistName: s.artistName ?? '', gain: r.listeners - (prev[r.id] ?? 0) }
    })

  const counts = new Map<string, number>()
  for (const s of songs) for (const c of sanitizeCategories(s.categories)) counts.set(c, (counts.get(c) ?? 0) + 1)
  const categories: CategoryItem[] = CHART_CATEGORIES
    .filter((c) => (counts.get(c.id) ?? 0) > 0)
    .map((c) => ({ id: c.id, ko: c.ko, count: counts.get(c.id)! }))
  return { rising, categories }
}
