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
