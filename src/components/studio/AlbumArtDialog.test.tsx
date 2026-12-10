// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'

vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({ storage: { from: () => ({ upload: async () => ({ error: null }), getPublicUrl: () => ({ data: { publicUrl: 'https://p/x.png' } }) }) } }) }))
import AlbumArtDialog from './AlbumArtDialog'
import { ART_TEMPLATES } from '@/lib/studio/albumArtTemplates'

const song = { id: 's1', title: '내 노래', prompt: 'city pop', genre: 'Pop', form: {} }
beforeEach(() => { vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ creditsMilli: 1000 })))) })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('앨범아트 템플릿·직접 만들기', () => {
  it('템플릿을 고르면 그림 설명이 그 프롬프트로 채워지고, 고르는 것만으로는 요청하지 않는다', async () => {
    render(<AlbumArtDialog song={song} userId="u1" onClose={() => {}} onApply={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: '케이팝' }))
    const t = ART_TEMPLATES.find((x) => x.genreId === 'kpop')!
    fireEvent.click(screen.getByRole('button', { name: new RegExp(t.name) }))
    expect((screen.getByLabelText(/그림 설명/) as HTMLTextAreaElement).value).toBe(t.prompt)
    const fetchMock = globalThis.fetch as unknown as ReturnType<typeof vi.fn>
    expect(fetchMock.mock.calls.every((c) => String(c[0]).includes('quote=1'))).toBe(true)
  })

  it('장르 칩은 12개 + 전체, 카드는 그 장르만 보인다', () => {
    render(<AlbumArtDialog song={song} userId="u1" onClose={() => {}} onApply={() => {}} />)
    const gallery = screen.getByLabelText('템플릿')
    expect(gallery.querySelectorAll('button[aria-pressed]').length).toBeGreaterThanOrEqual(ART_TEMPLATES.length + 13)
    fireEvent.click(screen.getByRole('button', { name: '재즈' }))
    const jazz = ART_TEMPLATES.filter((x) => x.genreId === 'jazz')
    expect(gallery.querySelectorAll('button[aria-pressed]').length).toBe(jazz.length + 13)
  })

  it('직접 만들기 탭은 무료로 표시되고 편집기(글자·필터·저장)가 열린다', () => {
    render(<AlbumArtDialog song={song} userId="u1" onClose={() => {}} onApply={() => {}} />)
    fireEvent.click(screen.getByRole('tab', { name: /직접 만들기/ }))
    expect(screen.getByLabelText('앨범아트 미리보기')).toBeTruthy()
    expect((screen.getByLabelText('제목 글자') as HTMLTextAreaElement).value).toBe('내 노래')
    expect(screen.getByRole('button', { name: /PNG 저장/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /곡 표지로 적용/ }).textContent).toContain('무료')
    fireEvent.click(screen.getByRole('button', { name: '흑백' }))
    expect(screen.getByRole('button', { name: '흑백' }).getAttribute('aria-pressed')).toBe('true')
  })
})
