import { describe, it, expect } from 'vitest'
import { buildHomeStrips } from './homeStrips'
const songs = [
  { id: 'a', title: 'A', total: 5, categories: ['rain', 'bogus'] },
  { id: 'b', title: 'B', total: 3, categories: ['rain'] },
  { id: 'c', title: 'C', total: 1 },
]
describe('buildHomeStrips', () => {
  it('늘어난 곡만 급상승, 곡이 있는 카테고리만 상황별', () => {
    const r = buildHomeStrips(songs, { a: 3, b: 1 }, { a: 1, b: 1 })
    expect(r.rising.map((x) => x.id)).toEqual(['a'])
    expect(r.rising[0].gain).toBe(2)
    expect(r.categories).toEqual([{ id: 'rain', ko: '비 오는 날', count: 2 }])
  })
  it('데이터가 없으면 둘 다 빈 배열', () => {
    const r = buildHomeStrips([{ id: 'x', title: 'X', total: 0 }], {}, {})
    expect(r.rising).toEqual([])
    expect(r.categories).toEqual([])
  })
})
