// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams('tab=private'),
}))
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({}) }))
vi.mock('@/components/studio/LrcPrecompute', () => ({ default: () => null }))
vi.mock('@/components/studio/usePublishLyricSync', () => ({ usePublishLyricSync: () => ({ start: vi.fn(), modal: null }) }))

import { ProfileClient } from './ProfileClient'
import { usePlayerStore } from '@/stores/playerStore'

const song = (id: string, created_at: string, extra: any = {}) => ({
  id, playlist_id: 'pl', user_id: 'u', channel_id: 'c1', title: id, audio_url: `uploads/${id}.mp3`, created_at, status: 'completed',
  lyrics: '첫 줄\n둘째 줄', form: { duration_sec: '201', play_count: 5, like_count: 1 }, ...extra,
})
const calls: string[] = []

beforeEach(() => {
  localStorage.clear()
  calls.length = 0
  usePlayerStore.setState({ currentTrack: null, queue: [], isPlaying: false, isShuffle: false })
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push(`${init?.method || 'GET'} ${url}`)
    const body = url.startsWith('/api/playlists')
      ? [
          { id: 'pl', title: '듀스X Vol.11', cover_url: 'https://cdn.test/c.jpg', description: '[album]{"text":"","channel_id":"c1"}', is_published: true, genre: '힙합', created_at: '2026-12-25T00:00:00Z' },
          { id: 'p2', title: '다른 목록', description: '[playlist]' },
        ]
      : url.startsWith('/api/song-history')
        ? [song('둘째', '2026-12-21T03:00:00Z'), song('첫째', '2026-12-20T03:00:00Z')]
        : url.startsWith('/api/channels') ? { channels: [{ id: 'c1', name: '듀스X', slug: 'deux-x', avatar_url: null }] } : {}
    return new Response(JSON.stringify(body))
  }))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.history.replaceState({}, '', '/') })

async function openAlbum() {
  window.history.replaceState({}, '', '/?tab=private&playlistId=pl')
  render(<ProfileClient user={{ id: 'u', email: 'neo@test.dev' }} initialProfile={{ id: 'u', display_name: 'neo', handle: 'neo' }} />)
  await waitFor(() => {
    act(() => { window.dispatchEvent(new PopStateEvent('popstate')) })
    expect(screen.getAllByTestId('album-track-row')).toHaveLength(2)
  })
  return screen.getAllByTestId('album-track-row')
}

describe('내 음원 관리의 앨범 상세', () => {
  it('가수는 채널 이름, 길이·날짜는 실제 값', async () => {
    const rows = await openAlbum()
    await waitFor(() => expect(within(rows[0]).getByText('듀스X')).toBeTruthy())
    expect(rows[0].textContent).toContain('첫째')
    expect(within(rows[0]).getByTestId('album-track-duration').textContent).toBe('3:21')
    expect(rows[0].textContent).toContain('2026. 12. 20.')
    expect(within(rows[0]).getByText('듀스X Vol.11')).toBeTruthy()
    expect(rows[0].querySelector('img')?.getAttribute('src')).toBe('https://cdn.test/c.jpg')
    expect(screen.getByText('추가한 날')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/최근 추가됨|보관함 폴더|PLAY ALL|0:30/)
  })

  it('기존 기능이 모두 남아 있다', async () => {
    const [row] = await openAlbum()
    for (const name of ['목록으로', '전체 재생', '채널 공개', '편집', '삭제']) expect(screen.getByText(name)).toBeTruthy()
    const scope = screen.getByLabelText('공개 범위') as HTMLSelectElement
    await waitFor(() => expect(Array.from(scope.options).map((o) => o.value)).toEqual(['private', 'public', 'c1']))
    expect(scope.value).toBe('c1')
    fireEvent.change(scope, { target: { value: 'private' } })
    expect(screen.getByText('앨범 비공개 전환')).toBeTruthy()

    expect(within(row).getByLabelText('좋아요')).toBeTruthy()
    expect(within(row).getByLabelText('공유')).toBeTruthy()
    expect(within(row).getByLabelText('다운로드')).toBeTruthy()
    fireEvent.click(within(row).getByLabelText('더 보기'))
    expect(within(row).getByText('이 앨범에서 빼기')).toBeTruthy()
    fireEvent.click(within(row).getByText('다른 목록'))
    await waitFor(() => expect(calls).toContain('PUT /api/song-history/첫째'))
  })

  it('재생하면 가사와 함께 앨범 전체가 대기열에 들어간다', async () => {
    await openAlbum()
    fireEvent.click(screen.getByText('전체 재생'))
    const s = usePlayerStore.getState()
    expect(s.currentTrack).toMatchObject({ id: '첫째', lyrics: '첫 줄\n둘째 줄', duration_sec: 201 })
    expect(s.queue).toHaveLength(2)
  })
})
