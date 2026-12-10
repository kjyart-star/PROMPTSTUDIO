import { describe, expect, it } from 'vitest'
import { COMMON_FAQS, MAKE_PAGES, MAKE_SLUGS, STUDIO_TARGETS, faqJsonLd, faqsOf, getMakePage, makeUrl, studioHref } from './makePages'
import { STUDIO_TABS } from '@/components/studio/studioTabs'
import sitemap from '@/app/sitemap'

const BANNED = [/suno/i, /수노/, /저작권 걱정/, /1\s?CR\s?=/i, /원\b.*크레딧/, /\d+\s?원/]

describe('용도별 소개 페이지 데이터', () => {
  it('slug 가 15개이고 서로 다르다', () => {
    expect(MAKE_SLUGS).toHaveLength(15)
    expect(new Set(MAKE_SLUGS).size).toBe(15)
    for (const s of MAKE_SLUGS) expect(s).toMatch(/^[a-z0-9-]+$/)
  })
  it('FAQ 는 페이지마다 6~9개', () => {
    for (const p of MAKE_PAGES) {
      const n = faqsOf(p).length
      expect(n, p.slug).toBeGreaterThanOrEqual(6)
      expect(n, p.slug).toBeLessThanOrEqual(9)
    }
    expect(COMMON_FAQS.length).toBeGreaterThan(0)
  })
  it('단계 3~4개, 스튜디오 대상이 실제 탭이다', () => {
    for (const p of MAKE_PAGES) {
      expect(p.steps.length, p.slug).toBeGreaterThanOrEqual(3)
      expect(p.steps.length, p.slug).toBeLessThanOrEqual(4)
      const t = STUDIO_TARGETS[p.slug]
      expect(t, p.slug).toBeTruthy()
      expect((STUDIO_TABS as readonly string[]).includes(t.tab), p.slug).toBe(true)
    }
  })
  it('금지 표현(공급자명·원화 환산·단정)이 없다', () => {
    const all = JSON.stringify(MAKE_PAGES)
    for (const re of BANNED) expect(all).not.toMatch(re)
  })
  it('studioHref 는 탭과 입력 글을 쿼리로 넘긴다', () => {
    expect(studioHref('make-song', '잔잔한 팝')).toBe('/studio?tab=studio&style=%EC%9E%94%EC%9E%94%ED%95%9C+%ED%8C%9D')
    expect(studioHref('remix-style', '무시됨')).toBe('/studio?tab=cover')
    expect(studioHref('lyric-video')).toBe('/studio?tab=cinema')
  })
  it('FAQPage JSON-LD 가 파싱되고 질문 수가 같다', () => {
    const p = getMakePage('lofi')!
    const ld = JSON.parse(JSON.stringify(faqJsonLd(p)))
    expect(ld['@type']).toBe('FAQPage')
    expect(ld.mainEntity).toHaveLength(faqsOf(p).length)
    expect(ld.mainEntity[0].acceptedAnswer.text).toBeTruthy()
  })
  it('사이트맵에 15개 주소가 들어 있다', async () => {
    const urls = (await sitemap()).map((e) => e.url)
    for (const s of MAKE_SLUGS) expect(urls).toContain(makeUrl(s))
  })
})
