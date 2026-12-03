/**
 * 기간별 차트 순위 계산(순수 함수). 청취자 수 = 그 기간에 곡을 30초 이상 들은 서로 다른 사람 수.
 * - daily/weekly/monthly: 최근 1일·7일·30일의 청취자 수 순. 직전 같은 길이 기간의 순위와 비교해 등락을 낸다.
 * - rising: 직전 기간 대비 청취자 수가 늘어난 곡만, 늘어난 수 순.
 * 기록이 아직 없는 곡은 누적 재생수 순으로 뒤에 붙인다(차트가 비지 않게).
 */
export type PeriodType = 'daily' | 'weekly' | 'monthly' | 'rising'

export const WINDOW_DAYS: Record<PeriodType, number> = { daily: 1, weekly: 7, monthly: 30, rising: 1 }

export interface RankSong { id: string; total: number; createdAt?: string }
export interface RankedRow { id: string; rank: number; listeners: number; change: number | null }

export function rankPeriod(
  songs: RankSong[],
  cur: Record<string, number>,
  prev: Record<string, number>,
  type: PeriodType,
): RankedRow[] {
  const byTotal = (a: RankSong, b: RankSong) => b.total - a.total || (b.createdAt ?? '').localeCompare(a.createdAt ?? '') || a.id.localeCompare(b.id)

  if (type === 'rising') {
    const rows = songs
      .map((s) => ({ s, gain: (cur[s.id] ?? 0) - (prev[s.id] ?? 0), now: cur[s.id] ?? 0 }))
      .filter((r) => r.now > 0 && r.gain > 0)
      .sort((a, b) => b.gain - a.gain || b.now - a.now || byTotal(a.s, b.s))
    return rows.map((r, i) => ({ id: r.s.id, rank: i + 1, listeners: r.now, change: null }))
  }

  const order = (counts: Record<string, number>) =>
    [...songs].sort((a, b) => (counts[b.id] ?? 0) - (counts[a.id] ?? 0) || byTotal(a, b))
  const now = order(cur)
  const hasPrev = Object.keys(prev).length > 0
  const prevRank = new Map<string, number>()
  if (hasPrev) order(prev).forEach((s, i) => { if ((prev[s.id] ?? 0) > 0) prevRank.set(s.id, i + 1) })

  return now.map((s, i) => {
    const before = prevRank.get(s.id)
    return { id: s.id, rank: i + 1, listeners: cur[s.id] ?? 0, change: before ? before - (i + 1) : null }
  })
}

/**
 * 실시간 차트(1시간 단위): 점수 = 최근 24시간 청취자 수 + 최근 1시간 청취자 수 × 3(지금 반응에 가중).
 * 직전 정각 기준 순위와 비교해 등락을 낸다. 점수가 0 인 곡은 차트에 넣지 않는다(기록이 쌓이기 전엔 빈 차트).
 */
export const REALTIME_RECENT_WEIGHT = 3
export function rankRealtime(
  songs: RankSong[],
  now: { h24: Record<string, number>; h1: Record<string, number> },
  before: { h24: Record<string, number>; h1: Record<string, number> },
): (RankedRow & { score: number })[] {
  const score = (c: typeof now, id: string) => (c.h24[id] ?? 0) + REALTIME_RECENT_WEIGHT * (c.h1[id] ?? 0)
  const order = (c: typeof now) => songs
    .filter((s) => score(c, s.id) > 0)
    .sort((a, b) => score(c, b.id) - score(c, a.id) || b.total - a.total || a.id.localeCompare(b.id))
  const prevRank = new Map(order(before).map((s, i) => [s.id, i + 1]))
  return order(now).map((s, i) => {
    const was = prevRank.get(s.id)
    return { id: s.id, rank: i + 1, listeners: now.h24[s.id] ?? 0, change: was ? was - (i + 1) : null, score: score(now, s.id) }
  })
}
