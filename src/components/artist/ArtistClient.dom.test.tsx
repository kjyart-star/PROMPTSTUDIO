// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup, fireEvent, screen, act, within } from '@testing-library/react'
import { ArtistClient } from './ArtistClient'
import { Artist, Track } from '@/types/music'

// Next 라우터처럼 history 가 바뀌면 useSearchParams 가 다시 읽힌다
vi.mock('next/navigation', async () => {
  const { useSyncExternalStore } = await import('react')
  const subscribe = (notify: () => void) => {
    window.addEventListener('popstate', notify)
    window.addEventListener('test-urlchange', notify)
    return () => {
      window.removeEventListener('popstate', notify)
      window.removeEventListener('test-urlchange', notify)
    }
  }
  return {
    useRouter: () => ({ push: vi.fn() }),
    useSearchParams: () => new URLSearchParams(useSyncExternalStore(subscribe, () => window.location.search)),
  }
})
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({ auth: { getSession: async () => ({ data: { session: null } }) } }),
}))
vi.mock('@/components/common/TrackDropdown', () => ({ TrackDropdown: () => null }))

const tracks = Array.from({ length: 162 }, (_, i) => ({
  id: `t${i}`,
  title: `곡 ${i}`,
  file_url: 'https://example.com/a.mp3',
  duration_sec: null,
  like_count: 0,
  play_count: i,
  album_id: `album-${i % 6}`,
  created_at: new Date(Date.UTC(2026, 0, 1) + i * 60000).toISOString(),
  status: 'published',
  album: { id: `album-${i % 6}`, slug: `album-${i % 6}`, title: `앨범 ${i % 6}`, cover_url: '/c.png' },
})) as unknown as Track[]

const artist = { id: 'ch1', slug: 'ch', name: '채널', bio: null, tags: ['시티팝'], owner_user_id: 'owner' } as unknown as Artist

const renderChannel = (props: Partial<Artist> = {}) =>
  render(<ArtistClient artist={{ ...artist, ...props }} albums={[]} initialTracks={tracks} initialUserLikes={[]} />)

const original = { push: window.history.pushState, replace: window.history.replaceState }

beforeEach(() => {
  localStorage.setItem('language', 'KO')
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({}) })))
  for (const [name, fn] of [['pushState', original.push], ['replaceState', original.replace]] as const) {
    window.history[name] = function (this: History, ...args: Parameters<History['pushState']>) {
      fn.apply(this, args)
      window.dispatchEvent(new Event('test-urlchange'))
    }
  }
  window.history.replaceState(null, '', '/artists/ch')
})
afterEach(() => {
  cleanup()
  window.history.pushState = original.push
  window.history.replaceState = original.replace
  vi.unstubAllGlobals()
})

describe('ArtistClient 채널 화면', () => {
  it('첫 화면에는 추천 2곡과 인기 9곡만, 서로 겹치지 않는다', () => {
    renderChannel()
    const featured = screen.getAllByTestId('featured-card')
    const popular = screen.getAllByTestId('popular-card')
    expect(featured.map((c) => c.querySelector('h3')!.textContent)).toEqual(['곡 161', '곡 160'])
    expect(popular).toHaveLength(9)
    expect(within(screen.getByTestId('popular-tracks')).queryByText('곡 161')).toBeNull()
    expect(screen.queryAllByTestId('track-row')).toHaveLength(0)
    expect(screen.queryByText('3:00')).toBeNull()
  })

  it('전체 보기는 30곡씩 늘어나고, 정렬을 바꿀 수 있고, 뒤로 돌아온다', async () => {
    renderChannel()
    fireEvent.click(screen.getByText('전체 음원 162곡'))
    expect(window.location.search).toBe('?view=tracks')
    expect(screen.getAllByTestId('track-row')).toHaveLength(30)
    expect(screen.queryAllByTestId('featured-card')).toHaveLength(0)
    expect(screen.queryByText('앨범')).toBeNull()

    fireEvent.click(screen.getByText('더 보기'))
    expect(screen.getAllByTestId('track-row')).toHaveLength(60)

    fireEvent.click(screen.getByText('인기순'))
    expect(screen.getAllByTestId('track-row')).toHaveLength(30)

    await act(async () => {
      const popped = new Promise((r) => window.addEventListener('popstate', r, { once: true }))
      fireEvent.click(screen.getByText('채널로 돌아가기'))
      await popped
    })
    expect(window.location.search).toBe('')
    expect(screen.getAllByTestId('popular-card')).toHaveLength(9)
  })

  it('주소로 바로 들어온 전체 보기에서도 채널로 돌아간다', () => {
    window.history.replaceState(null, '', '/artists/ch?view=tracks')
    renderChannel()
    fireEvent.click(screen.getByText('채널로 돌아가기'))
    expect(window.location.search).toBe('')
    expect(screen.getAllByTestId('popular-card')).toHaveLength(9)
  })

  it('태그는 채널의 태그만 보여 준다', () => {
    renderChannel()
    expect(screen.getByText('#시티팝')).toBeTruthy()
    expect(screen.queryByText('#Dubstep')).toBeNull()
  })

  it('태그가 없으면 아무 태그도 없다', () => {
    renderChannel({ tags: null })
    expect(screen.queryByText(/^#/)).toBeNull()
  })
})
