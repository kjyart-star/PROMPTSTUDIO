// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams('playlistId=pl') }))
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    from: (table: string) => {
      const data = table === 'artists'
        ? [{ id: 'c1', name: '듀스X', slug: 'deux-x', avatar_url: null }]
        : table === 'public_profiles' ? [{ id: 'u', display_name: 'neo', handle: 'neo' }] : []
      const q: any = { select: () => q, in: async () => ({ data, error: null }) }
      return q
    },
  }),
}))

import { LibraryClient } from './LibraryClient'

const song = (id: string, created_at: string, extra: any = {}) => ({
  id, playlist_id: 'pl', user_id: 'u', channel_id: 'c1', title: id, audio_url: `uploads/${id}.mp3`, created_at,
  form: { duration_sec: '201', play_count: 5, like_count: 1 }, ...extra,
})
const calls: string[] = []

beforeEach(() => {
  localStorage.clear()
  calls.length = 0
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push(`${init?.method || 'GET'} ${url}`)
    const body = url.startsWith('/api/playlists')
      ? [{ id: 'pl', title: '밤 목록', cover_url: 'https://cdn.test/c.jpg', description: '[playlist]{"text":"설명","channel_id":"c1"}', is_published: true, genre: '힙합' }, { id: 'p2', title: '다른 목록', description: '[playlist]' }]
      : url.startsWith('/api/song-history') ? [song('둘째', '2026-12-21T03:00:00Z'), song('첫째', '2026-12-20T03:00:00Z')]
      : { liked: true, like_count: 2 }
    return new Response(JSON.stringify(body))
  }))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('보관함 목록 상세', () => {
  it('가수는 채널 이름, 길이·날짜는 실제 값, 순서는 공개 화면과 같다', async () => {
    const { container } = render(<LibraryClient initialLikedTracks={[]} isLoggedIn />)
    await waitFor(() => expect(screen.getAllByText('듀스X').length).toBe(3))
    const rows = screen.getAllByTestId('album-track-row')
    expect(rows.map((r) => within(r).getByTitle(/째$/).textContent)).toEqual(['첫째', '둘째'])
    expect(within(rows[0]).getByTestId('album-track-duration').textContent).toBe('3:21')
    expect(rows[0].textContent).toContain('2026. 12. 20.')
    expect(within(rows[0]).getByText('밤 목록')).toBeTruthy()
    expect(rows[0].querySelector('img')?.getAttribute('src')).toBe('https://cdn.test/c.jpg')
    for (const name of ['앨범', '추가한 날']) expect(screen.getByText(name)).toBeTruthy()
    expect(container.textContent).not.toMatch(/최근 추가됨|보관함 폴더|PLAY ALL|channel_id/)
  })

  it('관리 기능(공개 해제·편집·삭제·빼기·썸네일 편집·이동·공유)이 그대로 있다', async () => {
    render(<LibraryClient initialLikedTracks={[]} isLoggedIn />)
    const row = (await screen.findAllByTestId('album-track-row'))[0]
    for (const name of ['공개 해제', '편집', '삭제']) expect(screen.getByText(name)).toBeTruthy()
    expect(within(row).getByLabelText('공유')).toBeTruthy()
    fireEvent.click(within(row).getByLabelText('더 보기'))
    for (const name of ['이 플레이리스트에서 빼기', '썸네일 및 동영상 편집', '다른 목록']) expect(within(row).getByText(name)).toBeTruthy()
    fireEvent.click(within(row).getByText('다른 목록'))
    await waitFor(() => expect(calls).toContain('PUT /api/song-history/첫째'))
  })

  it('좋아요하지 않은 곡은 빈 하트로 보이고, 누르면 서버 값으로 바뀐다', async () => {
    render(<LibraryClient initialLikedTracks={[]} isLoggedIn />)
    const row = () => screen.getAllByTestId('album-track-row')[0]
    await screen.findAllByTestId('album-track-row')
    const heart = within(row()).getByLabelText('좋아요')
    expect(heart.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(heart)
    await waitFor(() => expect(within(row()).getByLabelText('좋아요 취소').textContent).toBe('2'))
  })
})
