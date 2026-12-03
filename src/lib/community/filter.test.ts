import { describe, it, expect } from 'vitest'
import { checkContent, externalLinks, normalizeText } from './filter'
import { sanitizeSearch } from './read'
import { timeAgo, communityHref } from './format'

describe('checkContent', () => {
  it('평범한 글은 통과', () => {
    expect(checkContent('시티팝 느낌으로 만들어 봤어요. 피드백 부탁드려요!')).toBeNull()
    expect(checkContent('BPM 120, 2번째 시도, 1.5배속')).toBeNull()
  })
  it('욕설·개인정보·광고 링크·도배·맞스밍 차단', () => {
    expect(checkContent('이 병신아')).toMatch(/욕설/)
    expect(checkContent('전화 010 1234 5678')).toMatch(/개인정보/)
    expect(checkContent('메일 me@test.kr')).toMatch(/개인정보/)
    expect(checkContent('서울시 강남구 테헤란로 123')).toMatch(/개인정보/)
    expect(checkContent('https://bit.ly/abc')).toMatch(/링크/)
    expect(checkContent('buy now spam.shop/x')).toMatch(/링크/)
    expect(checkContent('ㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋ')).toMatch(/반복/)
    expect(checkContent('사줘 사줘 사줘 사줘 사줘 사줘 사줘')).toMatch(/반복/)
    expect(checkContent('맞스밍 구해요')).toMatch(/맞스밍/)
    expect(checkContent('스밍 품앗이 하실 분')).toMatch(/맞스밍/)
  })
  it('쿠키플레이·Suno 링크만 허용', () => {
    expect(externalLinks('https://cookieplay.app/music/tracks/1 와 https://suno.com/song/x')).toEqual([])
    expect(externalLinks('https://evil.com/x')).toEqual(['https://evil.com/x'])
  })
})
describe('도우미', () => {
  it('normalizeText: 제어문자·과한 줄바꿈 정리, 길이 제한', () => {
    expect(normalizeText('  a\u0000b\r\n\n\n\n\n\nc  ', 10)).toBe('ab\n\n\nc')
    expect(normalizeText(123, 10)).toBe('')
    expect(normalizeText('x'.repeat(20), 5)).toBe('xxxxx')
  })
  it('sanitizeSearch: 2자 미만 무시, 질의 문법 문자 제거', () => {
    expect(sanitizeSearch('a')).toBe('')
    expect(sanitizeSearch('재즈,(x)%')).toBe('재즈 x')
  })
  it('timeAgo·communityHref', () => {
    const now = Date.parse('2026-12-04T12:00:00Z')
    expect(timeAgo('2026-12-04T11:59:40Z', now)).toBe('방금')
    expect(timeAgo('2026-12-04T11:30:00Z', now)).toBe('30분 전')
    expect(timeAgo('2026-12-04T09:00:00Z', now)).toBe('3시간 전')
    expect(communityHref({})).toBe('/community')
    expect(communityHref({ category: 'promo', sort: 'hot', q: '재즈', page: 2 })).toBe('/community?category=promo&sort=hot&q=%EC%9E%AC%EC%A6%88&page=2')
  })
})
