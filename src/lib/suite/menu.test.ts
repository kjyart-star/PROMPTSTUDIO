import { describe, expect, it } from 'vitest'
import menuDefault from './suite-menu.default.json'
import { buildSuiteMenu, type MenuJson } from './menu'

const label = (e: { kind: string; name?: string }) => (e.kind === 'sep' ? '|' : e.name)

describe('상단 메뉴 nav (「하려는 일」 구조)', () => {
  const m = buildSuiteMenu(menuDefault as MenuJson)

  it('순서·이름·구분선 위치가 COOKIELAB 정본과 같다', () => {
    expect(m.nav.map(label)).toEqual(['AI로 만들기', '무료 편집 도구', '보기·듣기', 'MCP 연결', '|', '쿠키엔터', '쿠키챗'])
  })

  it('접힌 메뉴의 서비스 구성', () => {
    const ids = (n: string) => {
      const g = m.nav.find((e) => e.kind === 'group' && e.name === n)
      return g && g.kind === 'group' ? g.items.map((i) => i.id) : []
    }
    expect(ids('AI로 만들기')).toEqual(['cookiedream', 'cookiemusicstudio', 'cookiephotostudio'])
    expect(ids('무료 편집 도구')).toEqual(['cookiecut', 'cookieeffect', 'cookiepix', 'cookieillust'])
    expect(ids('보기·듣기')).toEqual(['cookiemovie', 'cookiemusic'])
    expect(ids('쿠키엔터')).toEqual(['cookiedebut'])
    expect(ids('쿠키챗')).toEqual(['cookiechat'])
  })

  it('MCP 연결은 /connect, 쿠키엔터·이펙트 주소는 JSON 대로', () => {
    const l = m.nav.find((e) => e.kind === 'link')
    expect(l && l.kind === 'link' && l.href.endsWith('/connect')).toBe(true)
    expect(m.hrefOf('cookiedebut').endsWith('/debut')).toBe(true)
    expect(m.hrefOf('cookieeffect').endsWith('/cookieeffect/app')).toBe(true)
  })

  it('층 번호는 nav 에 실리지 않는다', () => {
    expect(m.nav.every((e) => e.kind !== 'group' || !e.short)).toBe(true)
  })

  it('nav 없는 옛 JSON 은 층 + MCP 연결로 옛 모양 그대로', () => {
    const old = { ...(menuDefault as MenuJson), nav: undefined }
    const o = buildSuiteMenu(old as MenuJson)
    expect(o.nav.some((e) => e.kind === 'sep')).toBe(false)
    expect(o.nav.map(label)).toEqual(['쿠키엔터', '쿠키시네마', 'AI작업실', '작업실', '쿠키뮤직', '쿠키챗', '포토 스튜디오', 'MCP 연결'])
    const g = o.nav.find((e) => e.kind === 'group' && e.name === 'AI작업실')
    expect(g && g.kind === 'group' && g.short).toBe('4F')
  })
})
