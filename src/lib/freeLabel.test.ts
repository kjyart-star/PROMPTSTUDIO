import { describe, it, expect } from 'vitest'
import { isFreeNav, isFreeStudioTab, isFreeProduct } from './freeLabel'

describe('freeLabel', () => {
  it('사이드 메뉴 전부 무료', () => {
    for (const id of ['home', 'charts', 'latest', 'search', 'profile', 'audio-management', 'library']) {
      expect(isFreeNav(id)).toBe(true)
    }
    expect(isFreeNav('studio')).toBe(false)
  })
  it('스튜디오는 크레딧 쓰는 탭에 배지 없음', () => {
    expect(isFreeStudioTab('mastering')).toBe(true)
    expect(isFreeStudioTab('cinema')).toBe(true)
    expect(isFreeStudioTab('library')).toBe(true)
    for (const id of ['studio', 'suno', 'cover']) expect(isFreeStudioTab(id)).toBe(false)
  })
  it('서비스 메뉴: 쿠키뮤직 무료, 스튜디오·드림은 유료', () => {
    expect(isFreeProduct('cookiemusic')).toBe(true)
    expect(isFreeProduct('cookiemusicstudio')).toBe(false)
    expect(isFreeProduct('cookiedream')).toBe(false)
  })
})
