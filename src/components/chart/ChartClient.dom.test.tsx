// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup, fireEvent } from '@testing-library/react'

const replace = vi.fn()
const push = vi.fn()
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push, replace, refresh: vi.fn() }),
}))
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: null } }) },
    storage: { from: () => ({ createSignedUrl: async () => ({ data: { signedUrl: 'x' }, error: null }) }) },
  }),
}))
vi.mock('@/components/player/AudioDuration', () => ({ AudioDuration: () => <span>3:00</span> }))
vi.mock('@/components/player/LpDisc', () => ({ LpDisc: () => null }))
vi.mock('@/components/common/TrackDropdown', () => ({ TrackDropdown: () => null }))

import { ChartClient } from './ChartClient'
import { usePlayerStore } from '@/stores/playerStore'

const mk = (id: string, title: string, categories: string[], rank: number, extra: any = {}) => ({
  id, period_type: 'daily', period_date: '2026-12-04', track_id: id, rank, play_count: 10 - rank, rank_change: null,
  ...extra,
  track: {
    id, title, file_url: `https://cdn.test/${id}.mp3`, duration_sec: 180, like_count: 0, play_count: 10 - rank, categories,
    created_at: '2026-01-01', album: { id: 'al' + id, title: 'A', cover_url: '', artist: { id: 'ar', name: '가수', slug: 's' } },
  },
})

const items = [mk('a', '비 노래', ['rain'], 1, { period_listeners: 3 }), mk('b', '드라이브 노래', ['drive'], 2), mk('c', '아무 노래', [], 3)]

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  replace.mockClear(); push.mockClear()
  usePlayerStore.setState({ currentTrack: null, isPlaying: false, queue: [], queueIndex: -1, isShuffle: false })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const base = { periodDate: '2026-12-04', initialUserLikes: [], isAdmin: false }

describe('ChartClient 상황별 카테고리·급상승·랜덤 듣기', () => {
  it('카테고리 칩을 누르면 그 상황 곡만 보이고, 다시 누르면 전체로 돌아간다(주소에도 반영)', () => {
    const { getByText, queryByText, getByRole } = render(<ChartClient initialChartItems={items as any} periodType="daily" {...base} />)
    expect(queryByText('비 노래')).toBeTruthy()
    fireEvent.click(getByRole('button', { name: '드라이브' }))
    expect(queryByText('드라이브 노래')).toBeTruthy()
    expect(queryByText('비 노래')).toBeNull()
    expect(queryByText('아무 노래')).toBeNull()
    expect(replace.mock.calls.at(-1)![0]).toContain('category=drive')
    fireEvent.click(getByRole('button', { name: '드라이브' }))
    expect(queryByText('비 노래')).toBeTruthy()
    expect(queryByText('아무 노래')).toBeTruthy()
    void getByText
  })

  it('곡이 없는 카테고리는 안내 문구를 보여 준다', () => {
    const { getByRole, getByText } = render(<ChartClient initialChartItems={items as any} periodType="daily" {...base} />)
    fireEvent.click(getByRole('button', { name: '여행' }))
    expect(getByText('이 상황에 맞는 곡이 아직 없어요.')).toBeTruthy()
  })

  it('급상승 탭이 있고 누르면 type=rising 으로 이동', () => {
    const { getByRole } = render(<ChartClient initialChartItems={items as any} periodType="daily" {...base} />)
    fireEvent.click(getByRole('button', { name: '급상승' }))
    expect(push.mock.calls.at(-1)![0]).toContain('type=rising')
  })

  it('급상승이 비면 사용자 말투 안내', () => {
    const { getByText } = render(<ChartClient initialChartItems={[]} periodType="rising" {...base} />)
    expect(getByText(/아직 급상승한 곡이 없어요/)).toBeTruthy()
  })

  it('기간 청취자 수를 곡 옆에 보여 준다', () => {
    const { getByText } = render(<ChartClient initialChartItems={items as any} periodType="weekly" {...base} />)
    expect(getByText('3명')).toBeTruthy()
  })

  it('랜덤 듣기는 셔플을 켜고 보이는 목록의 곡 하나를 재생한다', () => {
    const { getByRole } = render(<ChartClient initialChartItems={items as any} periodType="daily" {...base} />)
    fireEvent.click(getByRole('button', { name: /랜덤 듣기/ }))
    const st = usePlayerStore.getState()
    expect(st.isShuffle).toBe(true)
    expect(['a', 'b', 'c']).toContain(st.currentTrack?.id)
    expect(st.queue.length).toBe(3)
  })

  it('곡마다 상세 페이지 링크가 있고, 점수가 있는 곡엔 레벨 표시가 붙는다', () => {
    const { getByRole, queryAllByTestId } = render(<ChartClient initialChartItems={items as any} periodType="daily" {...base} />)
    expect(getByRole('link', { name: '비 노래 상세 보기' }).getAttribute('href')).toBe('/tracks/a')
    expect(queryAllByTestId('track-level-badge').length).toBeGreaterThan(0)
  })

  it('실시간 탭이 있고, 누르면 주소에 type=realtime 이 실린다. 비어 있으면 안내 문구', () => {
    const { getByRole, getByText } = render(<ChartClient initialChartItems={[]} periodType="realtime" {...base} />)
    expect(getByText(/아직 실시간 차트에 오른 곡이 없어요/)).toBeTruthy()
    fireEvent.click(getByRole('button', { name: '실시간' }))
    expect(push.mock.calls.at(-1)![0]).toContain('type=realtime')
  })
})
