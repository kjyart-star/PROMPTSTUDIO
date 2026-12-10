import { describe, it, expect } from 'vitest'
import { ART_GENRES, ART_TEMPLATES } from './albumArtTemplates'
import { applyFilter, applyGrain, coverSource, fitFontPx, fitJpeg, hitText, defaultCover, FILTERS, TEXT_POSITIONS } from './albumArtCanvas'

describe('앨범아트 템플릿', () => {
  it('장르 12개·템플릿 40개 이상, id·이름 중복 없음', () => {
    expect(ART_GENRES).toHaveLength(12)
    expect(ART_TEMPLATES.length).toBeGreaterThanOrEqual(40)
    expect(new Set(ART_TEMPLATES.map((t) => t.id)).size).toBe(ART_TEMPLATES.length)
    expect(new Set(ART_TEMPLATES.map((t) => t.name)).size).toBe(ART_TEMPLATES.length)
  })
  it('모든 프롬프트는 영어 조각이고 글자·로고 금지 꼬리를 가진다', () => {
    for (const t of ART_TEMPLATES) {
      expect(/[가-힣]/.test(t.prompt), t.id).toBe(false)
      expect(t.prompt).toContain('No text')
      expect(t.prompt.length).toBeLessThan(600)
    }
  })
  it('장르 칩에 필요한 한국어 이름이 12개 모두 있다', () => {
    expect(ART_GENRES.map((g) => g.label)).toEqual(expect.arrayContaining(['케이팝', 'OST', '라틴', '힙합', 'R&B', '메탈', '록', '일렉트로닉', '재즈', '인디', '포크', '팝']))
  })
})

describe('앨범아트 캔버스 계산', () => {
  it('정사각 자르기: 가로 사진은 가운데 정사각, zoom·offset 반영', () => {
    expect(coverSource(400, 200, 1, 0, 0)).toEqual({ sx: 100, sy: 0, sw: 200, sh: 200 })
    expect(coverSource(400, 200, 1, -1, 0).sx).toBe(0)
    expect(coverSource(400, 200, 1, 1, 0).sx).toBe(200)
    expect(coverSource(400, 200, 2, 0, 0)).toEqual({ sx: 150, sy: 50, sw: 100, sh: 100 })
    // 범위를 넘는 값은 잘린다
    expect(coverSource(400, 200, 99, 9, 9).sw).toBe(50)
  })
  it('긴 글줄은 폭에 맞게 줄고, 짧으면 그대로', () => {
    const measure = (px: number) => px * 10
    expect(fitFontPx(measure, 100, 500)).toBe(50)
    expect(fitFontPx(measure, 40, 500)).toBe(40)
  })
  it('필터: 흑백은 R=G=B, 원본은 변화 없음, 값은 0~255 안', () => {
    const px = () => new Uint8ClampedArray([200, 100, 50, 255, 10, 240, 90, 255])
    const mono = px(); applyFilter(mono, 'mono')
    expect(mono[0]).toBe(mono[1]); expect(mono[1]).toBe(mono[2])
    const none = px(); applyFilter(none, 'none')
    expect(Array.from(none)).toEqual(Array.from(px()))
    for (const f of FILTERS) {
      const d = px(); applyFilter(d, f.key)
      expect(d[3]).toBe(255)
      expect(Array.from(d).every((v) => v >= 0 && v <= 255)).toBe(true)
    }
    const duo = px(); applyFilter(duo, 'duotone')
    expect(duo[2]).toBeGreaterThan(duo[0] * 0.2)
  })
  it('그레인은 같은 seed 에서 같은 결과, 0 이면 변화 없음', () => {
    const base = () => new Uint8ClampedArray(Array.from({ length: 64 }, (_, i) => (i % 4 === 3 ? 255 : 128)))
    const a = base(), b = base(), z = base()
    applyGrain(a, 0.5, 3); applyGrain(b, 0.5, 3); applyGrain(z, 0, 3)
    expect(Array.from(a)).toEqual(Array.from(b))
    expect(Array.from(z)).toEqual(Array.from(base()))
    expect(Array.from(a)).not.toEqual(Array.from(base()))
    expect(a[3]).toBe(255)
  })
  it('글자 상자 판정: 회전을 되돌려 확인, 위에 그려진 것이 먼저', () => {
    const bounds = [
      { id: 'title' as const, cx: 100, cy: 100, w: 100, h: 20, rotation: 0 },
      { id: 'artist' as const, cx: 100, cy: 100, w: 60, h: 20, rotation: 0 },
    ]
    expect(hitText(bounds, 100, 100)).toBe('artist')
    expect(hitText(bounds, 150, 100)).toBe('title')
    expect(hitText(bounds, 300, 300)).toBeNull()
    const rot = [{ id: 'title' as const, cx: 100, cy: 100, w: 100, h: 10, rotation: 90 }]
    expect(hitText(rot, 100, 140)).toBe('title') // 90도 돌면 세로로 선다
    expect(hitText(rot, 140, 100)).toBeNull()
  })
  it('JPEG 품질을 낮춰 한도 안에 맞춘다', async () => {
    const sizes: Record<number, number> = { 0.92: 9, 0.85: 7, 0.78: 4, 0.7: 3, 0.6: 2, 0.5: 1 }
    const out = await fitJpeg(async (q) => ({ size: sizes[q] } as Blob), 5)
    expect(out?.size).toBe(4)
    expect(await fitJpeg(async () => ({ size: 99 } as Blob), 5)).toBeNull()
  })
  it('기본 표지와 글자 위치 프리셋', () => {
    const c = defaultCover('제목', '아티스트')
    expect(c.texts.map((t) => t.text)).toEqual(['제목', '아티스트'])
    expect(TEXT_POSITIONS.every((p) => p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1)).toBe(true)
  })
})
