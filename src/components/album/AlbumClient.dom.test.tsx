// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { Album, Track } from '@/types/music'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({ auth: { getSession: async () => ({ data: { session: null } }) } }),
}))

import { AlbumClient } from './AlbumClient'
import { usePlayerStore } from '@/stores/playerStore'

const COVER = 'https://cdn.test/cover.jpg'
const album = {
  id: 'al1', slug: 'al1', artist_id: 'u1', title: '듀스X 리얼 K-힙합 시리즈 Vol.4', release_type: 'lp', cover_url: COVER,
  release_date: '2026-12-25T05:44:38Z', genres: ['힙합'], moods: [], description: '[album]{"text":"","channel_id":"c1"}',
  status: 'published', generation_tool: null, total_plays: 0, total_likes: 0, created_at: '', updated_at: '',
  artist: { id: 'u1', slug: 'deux-x', name: '듀스X', avatar_url: null },
} as unknown as Album
const tracks = (n: number, extra: Partial<Track> = {}) =>
  Array.from({ length: n }, (_, i) => ({
    id: `t${i}`, album_id: 'al1', track_number: i + 1, title: `곡 ${i + 1}`, duration_sec: 185 + i, file_url: `https://cdn.test/${i}.mp3`,
    play_count: i * 10, like_count: i, lyrics: null, created_at: '2026-12-25T05:44:38Z', image_url: COVER, album, ...extra,
  })) as unknown as Track[]

const show = (props: Partial<React.ComponentProps<typeof AlbumClient>> = {}) =>
  render(<AlbumClient album={album} initialTracks={tracks(22)} initialUserLikes={[]} {...props} />)

beforeEach(() => {
  localStorage.clear()
  usePlayerStore.setState({ currentTrack: null, queue: [], isPlaying: false, isShuffle: false })
})
afterEach(cleanup)

describe('공개 앨범 화면', () => {
  it('곡 번호는 1..N, 길이·재생수는 곡마다의 실제 값', () => {
    show()
    expect(screen.getAllByTestId('album-track-number').map((e) => e.textContent)).toEqual(tracks(22).map((_, i) => String(i + 1)))
    expect(screen.getAllByTestId('album-track-duration').slice(0, 2).map((e) => e.textContent)).toEqual(['3:05', '3:06'])
    expect(screen.getAllByTestId('album-track-plays')[3].textContent).toBe('30')
  })

  it('번호·제목·재생수·좋아요·길이·더보기가 줄바꿈 없는 한 줄의 자식이다', () => {
    show()
    const row = screen.getAllByTestId('album-track-row')[0]
    expect(row.className).toMatch(/(^|\s)flex(\s|$)/)
    expect(row.className).not.toMatch(/grid|flex-wrap|flex-col/)
    const more = within(row).getByTitle('더 보기')
    expect(Array.from(row.children).some((c) => c.contains(more))).toBe(true)
    expect(row.children).toHaveLength(8)
  })

  it('머리에는 실제 종류·합계만 적고 지어낸 숫자는 없다', () => {
    const { container } = show()
    const hero = within(container.querySelector('section')!)
    expect(hero.getByText('앨범')).toBeTruthy()
    expect(hero.getByText('2026년')).toBeTruthy()
    expect(hero.getByText('22곡')).toBeTruthy()
    expect(hero.getByText('1시간 12분')).toBeTruthy()
    expect(hero.getByText('재생 2,310회')).toBeTruthy()
    expect(container.textContent).not.toMatch(/12K|450|PLAYLIST|channel_id/)
  })

  it('재생수가 없고 길이를 모르면 머리에서 숨기고, 곡 길이는 3:00 으로 꾸미지 않는다', () => {
    const { container } = show({ initialTracks: tracks(2, { duration_sec: null, play_count: 0, file_url: 'uploads/a.mp3' }) })
    expect(container.textContent).not.toMatch(/재생 \d+회|3:00/)
    expect(screen.getAllByTestId('album-track-duration')[0].textContent).toBe('–')
  })

  it('플레이리스트는 플레이리스트로 적는다', () => {
    show({ album: { ...album, release_type: 'playlist' } })
    expect(screen.getByText('플레이리스트')).toBeTruthy()
  })

  it('표지는 모두 같아도 줄마다 보이고, 곡 표지가 없으면 앨범 표지', () => {
    show()
    const srcs = () => screen.getAllByTestId('album-track-row').map((r) => r.querySelector('img')?.getAttribute('src'))
    expect(srcs()).toEqual(Array(22).fill(COVER))
    cleanup()
    show({ initialTracks: tracks(2, { image_url: 'https://cdn.test/other.jpg' }) })
    expect(srcs()).toEqual(Array(2).fill('https://cdn.test/other.jpg'))
    cleanup()
    show({ initialTracks: tracks(2, { image_url: '' }) })
    expect(srcs()).toEqual(Array(2).fill(COVER))
  })

  it('앨범·공개한 날 칸이 있고 줄마다 곡 공유와 더 보기가 있다', () => {
    const { container } = show()
    expect(screen.getByText('공개한 날')).toBeTruthy()
    const row = screen.getAllByTestId('album-track-row')[0]
    expect(within(row).getByText(album.title)).toBeTruthy()
    expect(row.textContent).toContain('2026. 12. 25.')
    expect(within(row).getByLabelText('공유')).toBeTruthy()
    expect(within(row).getByTitle('더 보기')).toBeTruthy()
    expect(container.querySelectorAll('[data-testid="album-track-row"] img')).toHaveLength(22)
  })

  it('다른 앨범·크레딧은 있을 때만 나온다', () => {
    show()
    expect(screen.queryByText('듀스X의 다른 앨범')).toBeNull()
    expect(screen.queryByText('크레딧')).toBeNull()
    cleanup()
    show({
      otherAlbums: [{ id: 'al2', slug: 'al2', title: 'Vol.5', coverUrl: null, year: 2026 }],
      credits: { tools: ['Suno', 'ChatGPT'], madeHere: false, lyricist: '홍길동', composer: '', arranger: '' },
    })
    expect(screen.getByText('듀스X의 다른 앨범')).toBeTruthy()
    expect(screen.getByText('Vol.5').closest('a')?.getAttribute('href')).toBe('/albums/al2')
    expect(screen.getByText('Suno, ChatGPT')).toBeTruthy()
    expect(screen.getByText('작사')).toBeTruthy()
    expect(screen.queryByText('작곡')).toBeNull()
  })

  it('전체 재생은 첫 곡부터, 재생 중이면 일시정지가 되고 그 곡 줄이 강조된다', async () => {
    show()
    await act(async () => { fireEvent.click(screen.getByText('전체 재생')) })
    expect(usePlayerStore.getState().currentTrack?.id).toBe('t0')
    expect(usePlayerStore.getState().queue).toHaveLength(22)
    expect(screen.getAllByTestId('album-track-row')[0].getAttribute('aria-current')).toBe('true')
    fireEvent.click(screen.getByText('일시정지'))
    expect(usePlayerStore.getState().isPlaying).toBe(false)
  })

  it('섞어 재생은 셔플을 켜고 이 앨범을 대기열에 넣는다', async () => {
    show()
    await act(async () => { fireEvent.click(screen.getByText('섞어 재생')) })
    const s = usePlayerStore.getState()
    expect(s.isShuffle).toBe(true)
    expect(s.isPlaying).toBe(true)
    expect(s.queue).toHaveLength(22)
  })

  it('공유는 공개된 앨범에만 있고 로그인 없이 듣는 주소를 복사한다', async () => {
    const first = show()
    // 머리(첫 section)의 앨범 공유 — 줄의 곡 공유 버튼과는 따로
    const hero = (c: HTMLElement) => within(c.querySelector('section')!)
    expect(hero(first.container).queryByTitle('공유')).toBeNull()
    cleanup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const second = show({ sharePath: '/m/a/al1' })
    fireEvent.click(hero(second.container).getByTitle('공유'))
    expect(await screen.findByText('링크를 복사했어요')).toBeTruthy()
    expect(writeText.mock.calls[0][0]).toMatch(/\/music\/m\/a\/al1$/)
    vi.unstubAllGlobals()
  })
})
