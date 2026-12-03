// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'

let q = ''
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(q ? `q=${q}` : ''),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({ auth: { getSession: async () => ({ data: { session: null } }) } }) }))
vi.mock('@/components/common/TrackDropdown', () => ({ TrackDropdown: () => null }))
vi.mock('@/components/common/AlbumCard', () => ({ AlbumCard: () => null }))
vi.mock('@/components/common/GenreCard', () => ({ GenreCard: () => null }))
import { SearchClient } from './SearchClient'

const base = { initialQuery: '', initialTracks: [], initialArtists: [], initialAlbums: [], initialUserLikes: [] }
const fetchMock = vi.fn(async () => ({ ok: true }))
beforeEach(() => { q = ''; fetchMock.mockClear(); vi.stubGlobal('fetch', fetchMock); vi.stubGlobal('localStorage', { getItem: () => null, setItem() {}, removeItem() {} }) })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('SearchClient 인기 검색어', () => {
  it('검색어가 없을 때 인기 검색어를 링크로 보여 준다', () => {
    const { getByLabelText } = render(<SearchClient {...base} popularQueries={['재즈', '시티팝']} />)
    const links = getByLabelText('인기 검색어').querySelectorAll('a')
    expect(links.length).toBe(2)
    expect(links[0].getAttribute('href')).toBe('/search?q=%EC%9E%AC%EC%A6%88')
  })
  it('데이터가 없으면 구역 자체를 숨긴다', () => {
    const { queryByLabelText } = render(<SearchClient {...base} popularQueries={[]} />)
    expect(queryByLabelText('인기 검색어')).toBeNull()
  })
  it('검색하면 검색어를 기록 경로로 보내고, 검색어가 없으면 보내지 않는다', () => {
    render(<SearchClient {...base} />)
    expect(fetchMock).not.toHaveBeenCalled()
    cleanup(); q = '재즈'
    render(<SearchClient {...base} />)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect((fetchMock.mock.calls[0] as any[])[0]).toBe('/api/search/log')
  })
})
