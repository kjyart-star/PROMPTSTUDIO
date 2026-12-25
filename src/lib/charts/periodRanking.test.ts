import { describe, it, expect } from 'vitest'
import { rankPeriod } from './periodRanking'

const songs = [
  { id: 'a', total: 50 }, { id: 'b', total: 10 }, { id: 'c', total: 5 }, { id: 'd', total: 1 },
]

describe('rankPeriod', () => {
  it('청취자 수가 많은 순, 같으면 누적 재생수 순, 기록 없는 곡은 뒤', () => {
    const r = rankPeriod(songs, { b: 3, c: 3 }, {}, 'daily')
    expect(r.map((x) => x.id)).toEqual(['b', 'c', 'a', 'd'])
    expect(r.map((x) => x.rank)).toEqual([1, 2, 3, 4])
  })
  it('직전 기간 순위와 비교해 등락을 낸다(없으면 null)', () => {
    const r = rankPeriod(songs, { b: 5, a: 2 }, { a: 4, b: 1 }, 'weekly')
    expect(r.find((x) => x.id === 'b')).toMatchObject({ rank: 1, change: 1 })
    expect(r.find((x) => x.id === 'a')).toMatchObject({ rank: 2, change: -1 })
    expect(r.find((x) => x.id === 'c')?.change).toBeNull()
  })
  it('직전 기록이 전혀 없으면 등락은 모두 null', () => {
    const r = rankPeriod(songs, { b: 5 }, {}, 'daily')
    expect(r.every((x) => x.change === null)).toBe(true)
  })
  it('급상승은 늘어난 곡만, 늘어난 수 순', () => {
    const r = rankPeriod(songs, { a: 5, b: 4, c: 1 }, { a: 5, b: 1, c: 2 }, 'rising')
    expect(r.map((x) => x.id)).toEqual(['b'])
    const r2 = rankPeriod(songs, { a: 6, b: 4 }, { a: 5, b: 1 }, 'rising')
    expect(r2.map((x) => x.id)).toEqual(['b', 'a'])
  })
  it('급상승은 기록이 없으면 빈 목록', () => {
    expect(rankPeriod(songs, {}, {}, 'rising')).toEqual([])
  })
})

import { rankRealtime } from './periodRanking'
describe('rankRealtime', () => {
  const songs = [{ id: 'a', total: 1 }, { id: 'b', total: 9 }, { id: 'c', total: 5 }]
  it('24시간 청취자 + 최근 1시간 청취자×3 점수 순, 점수 0 은 제외, 직전 정각 대비 등락', () => {
    const r = rankRealtime(songs, { h24: { a: 2, b: 4 }, h1: { a: 2 } }, { h24: { a: 1, b: 4 }, h1: {} })
    expect(r.map((x) => [x.id, x.rank, x.score])).toEqual([['a', 1, 8], ['b', 2, 4]])
    expect(r[0].change).toBe(1) // 직전 2위 → 1위
    expect(r[1].change).toBe(-1)
  })
  it('기록이 없으면 빈 차트', () => {
    expect(rankRealtime(songs, { h24: {}, h1: {} }, { h24: {}, h1: {} })).toEqual([])
  })
  it('1시간 청취자 1명은 가중하지 않고, 30일 바탕점수를 현재·직전에 더한다', () => {
    const r = rankRealtime(
      songs,
      { h24: { a: 1 }, h1: { a: 1 } },
      { h24: {}, h1: {} },
      { now: { a: 1, b: 5, c: 3 }, before: { b: 5, c: 3 } },
    )
    expect(r.map((x) => [x.id, x.score, x.listeners, x.change])).toEqual([['b', 5, 0, 0], ['c', 3, 0, 0], ['a', 3, 1, null]]) // 동점 3점은 누적 재생수 순
  })
})

describe('이용자가 적을 때의 바탕점수', () => {
  // 운영 재현: 새 곡 x 를 한 사람이 한 번 들었다
  const songs = [
    { id: 'x', total: 1 }, { id: 'a', total: 47 }, { id: 'b', total: 40 },
    { id: 'c', total: 29 }, { id: 'd', total: 30 }, { id: 'e', total: 100 },
  ]
  const month = { x: 1, a: 5, b: 5, c: 4, d: 2 }

  it('일간: 한 번 재생된 새 곡이 1위에 서지 않고, 화면의 청취자 수는 실제 값', () => {
    const r = rankPeriod(songs, { x: 1 }, {}, 'daily', { cur: month })
    expect(r.map((x) => x.id)).toEqual(['a', 'b', 'c', 'd', 'x', 'e'])
    expect(r.find((x) => x.id === 'x')?.listeners).toBe(1)
    expect(r.find((x) => x.id === 'a')?.listeners).toBe(0)
  })
  it('이용자가 많으면 상한 때문에 그 기간 청취자 수가 순위를 정한다', () => {
    const r = rankPeriod(songs.slice(0, 2), { x: 300, a: 50 }, {}, 'daily', { cur: { x: 300, a: 2000 } })
    expect(r.map((x) => x.id)).toEqual(['x', 'a'])
  })
  it('주간도 바탕점수를 더하고, 월간은 30일 청취자 수 그대로', () => {
    expect(rankPeriod(songs, { x: 3 }, {}, 'weekly', { cur: month })[0].id).toBe('a')
    expect(rankPeriod(songs, month, {}, 'monthly').map((x) => x.id)).toEqual(['a', 'b', 'c', 'd', 'x', 'e'])
  })
  it('급상승은 이번 기간 청취자가 2명 이상인 곡만', () => {
    expect(rankPeriod(songs, { x: 1, a: 2 }, {}, 'rising').map((x) => x.id)).toEqual(['a'])
  })
  it('등락은 직전 시점도 같은 공식으로 비교하고, 직전 점수가 0 인 곡은 null', () => {
    const r = rankPeriod(songs, { x: 1 }, {}, 'daily', { cur: month, prev: { a: 5, b: 5, c: 4, d: 2 } })
    expect(r.find((x) => x.id === 'a')?.change).toBe(0)
    expect(r.find((x) => x.id === 'd')?.change).toBe(0)
    expect(r.find((x) => x.id === 'x')?.change).toBeNull()
    expect(r.find((x) => x.id === 'e')?.change).toBeNull()
  })
})
