/**
 * 기간별 차트 순위 계산(순수 함수). 청취자 수 = 그 기간에 곡을 30초 이상 들은 서로 다른 사람 수.
 * - daily/weekly: 최근 1일·7일 청취자 수 + 바탕점수(최근 30일 청취자 수, 상한 BASE_CAP) 순.
 * - monthly: 최근 30일 청취자 수 순. 세 차트 모두 직전 시점의 같은 공식 순위와 비교해 등락을 낸다.
 * - rising: 이번 기간 청취자가 2명 이상이고 직전 기간보다 늘어난 곡만, 늘어난 수 순.
 * 기록이 아직 없는 곡은 누적 재생수 순으로 뒤에 붙인다(차트가 비지 않게).
 */
export type PeriodType = 'daily' | 'weekly' | 'monthly' | 'rising'

export const WINDOW_DAYS: Record<PeriodType, number> = { daily: 1, weekly: 7, monthly: 30, rising: 1 }

export interface RankSong { id: string; total: number; createdAt?: string }
export interface RankedRow { id: string; rank: number; listeners: number; change: number | null }

type Counts = Record<string, number>

// 이용자가 적을 때 한 번 재생이 1위가 되지 않게 30일 기록에 기댄다. 상한이 있어 이용자가 늘면 영향이 저절로 사라진다.
export const BASE_CAP = 10

/** 순위 점수 = 그 기간 청취자 수 + min(30일 청취자 수, BASE_CAP). recent30 을 생략하면 청취자 수 그대로. */
export function periodScores(counts: Counts, recent30: Counts = {}): Counts {
  return Object.fromEntries(Object.keys({ ...recent30, ...counts }).map(
    (id) => [id, (counts[id] ?? 0) + Math.min(recent30[id] ?? 0, BASE_CAP)]))
}

export function rankPeriod(
  songs: RankSong[],
  cur: Counts,
  prev: Counts,
  type: PeriodType,
  recent30: { cur?: Counts; prev?: Counts } = {},
): RankedRow[] {
  const byTotal = (a: RankSong, b: RankSong) => b.total - a.total || (b.createdAt ?? '').localeCompare(a.createdAt ?? '') || a.id.localeCompare(b.id)

  if (type === 'rising') {
    const rows = songs
      .map((s) => ({ s, gain: (cur[s.id] ?? 0) - (prev[s.id] ?? 0), now: cur[s.id] ?? 0 }))
      .filter((r) => r.now >= 2 && r.gain > 0) // 혼자 들은 곡은 상승으로 보지 않는다
      .sort((a, b) => b.gain - a.gain || b.now - a.now || byTotal(a.s, b.s))
    return rows.map((r, i) => ({ id: r.s.id, rank: i + 1, listeners: r.now, change: null }))
  }

  const order = (scores: Counts) =>
    [...songs].sort((a, b) => (scores[b.id] ?? 0) - (scores[a.id] ?? 0) || byTotal(a, b))
  const prevScores = periodScores(prev, recent30.prev)
  const now = order(periodScores(cur, recent30.cur))
  const prevRank = new Map<string, number>()
  order(prevScores).forEach((s, i) => { if ((prevScores[s.id] ?? 0) > 0) prevRank.set(s.id, i + 1) })

  return now.map((s, i) => {
    const before = prevRank.get(s.id)
    return { id: s.id, rank: i + 1, listeners: cur[s.id] ?? 0, change: before ? before - (i + 1) : null }
  })
}

/**
 * 실시간 차트(1시간 단위): 점수 = 최근 24시간 청취자 수 + 최근 1시간 청취자 수 × 3(지금 반응에 가중) + 30일 바탕점수.
 * 1시간 가중은 1시간 청취자가 2명 이상일 때만 준다(한 사람이 방금 들은 것으로 순위가 튀지 않게).
 * 직전 정각 기준 순위와 비교해 등락을 낸다. 점수가 0 인 곡은 차트에 넣지 않는다(기록이 쌓이기 전엔 빈 차트).
 */
export const REALTIME_RECENT_WEIGHT = 3
export function realtimeScores(h24: Counts, h1: Counts, recent30: Counts = {}): Counts {
  return periodScores(Object.fromEntries(Object.keys({ ...h24, ...h1 }).map((id) => {
    const last = h1[id] ?? 0
    return [id, (h24[id] ?? 0) + (last >= 2 ? REALTIME_RECENT_WEIGHT : 1) * last]
  })), recent30)
}

export function rankRealtime(
  songs: RankSong[],
  now: { h24: Counts; h1: Counts },
  before: { h24: Counts; h1: Counts },
  recent30: { now?: Counts; before?: Counts } = {},
): (RankedRow & { score: number })[] {
  const order = (score: Counts) => songs
    .filter((s) => (score[s.id] ?? 0) > 0)
    .sort((a, b) => score[b.id] - score[a.id] || b.total - a.total || a.id.localeCompare(b.id))
  const nowScores = realtimeScores(now.h24, now.h1, recent30.now)
  const prevRank = new Map(order(realtimeScores(before.h24, before.h1, recent30.before)).map((s, i) => [s.id, i + 1]))
  return order(nowScores).map((s, i) => {
    const was = prevRank.get(s.id)
    return { id: s.id, rank: i + 1, listeners: now.h24[s.id] ?? 0, change: was ? was - (i + 1) : null, score: nowScores[s.id] }
  })
}
