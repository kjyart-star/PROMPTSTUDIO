import { describe, it, expect } from 'vitest'
import { safeSearchQuery } from './queryFilter'
describe('safeSearchQuery', () => {
  it('정상 검색어는 정규화해 통과', () => { expect(safeSearchQuery('  City   Pop ')).toBe('city pop'); expect(safeSearchQuery('비 오는 날')).toBe('비 오는 날') })
  it('개인정보 꼴·주소·욕설·도배·예약어·길이는 거른다', () => {
    for (const q of ['010-1234-5678', '901231 1234567', 'a@b.com', 'https://x.y', 'www.abc', '씨발', 'F u c k'.replace(/ /g, ''), 'aaaaaa', 'popular-albums', 'a', 'x'.repeat(31), 12345 as any, null as any])
      expect(safeSearchQuery(q)).toBeNull()
  })
})
