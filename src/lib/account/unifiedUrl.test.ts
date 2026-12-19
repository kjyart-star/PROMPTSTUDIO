import { describe, expect, it } from 'vitest'
import { unifiedAccountUrl } from './unifiedUrl'

const h = (m: Record<string, string>) => (n: string) => m[n] ?? null

describe('unifiedAccountUrl', () => {
  it('운영: 요청 호스트의 허브 설정 탭으로 보낸다(basePath 없이)', () => {
    expect(unifiedAccountUrl(h({ 'x-forwarded-host': 'cookieplay.app', 'x-forwarded-proto': 'https' }), '')).toBe(
      'https://cookieplay.app/account',
    )
  })
  it('운영: 이 앱의 자체 도메인(music.)으로 들어온 요청은 본체 도메인으로 보낸다', () => {
    expect(unifiedAccountUrl(h({ 'x-forwarded-host': 'music.cookieplay.app', 'x-forwarded-proto': 'https' }), '')).toBe(
      'https://cookieplay.app/account',
    )
    expect(unifiedAccountUrl(h({ host: 'music.cookieplay.app' }), '')).toBe('https://cookieplay.app/account')
  })
  it('로컬: 허브 오리진 환경값을 쓴다', () => {
    expect(unifiedAccountUrl(h({ host: 'localhost:3000' }), 'http://localhost:5177/')).toBe('http://localhost:5177/account')
  })
})
