// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, cleanup, fireEvent, waitFor } from '@testing-library/react'
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({ storage: { from: () => ({ createSignedUrl: async () => ({ data: { signedUrl: 'https://x/s.mp3' }, error: null }) }) } }) }))
import { TrackDetailClient } from './TrackDetailClient'
import { trackLevel } from '@/lib/tracks/level'

const detail: any = {
  id: 'abc', title: '비 오는 밤', coverUrl: null, fileUrl: 'audio/a.mp3', durationSec: 100, lyrics: '첫 줄', style: 'lofi',
  tags: ['lofi'], categories: ['rain'], plays: 120, likes: 3, createdAt: '2026-12-01T00:00:00Z',
  artist: { name: '가수', slug: 'singer', avatarUrl: null }, level: trackLevel(120, 3),
  credits: { tools: [], madeHere: false, lyricist: '', composer: '', arranger: '' }, weekRank: null, others: [],
}
afterEach(cleanup)

describe('TrackDetailClient', () => {
  it('태그는 태그 목록으로, 상황 카테고리는 차트로 링크한다', () => {
    const { getByText } = render(<TrackDetailClient detail={detail} />)
    expect(getByText('#lofi').closest('a')!.getAttribute('href')).toBe('/tags/lofi')
    expect(getByText('비 오는 날').closest('a')!.getAttribute('href')).toBe('/charts?category=rain')
  })
  it('크레딧·순위·다른 곡이 비어 있으면 그 구역을 그리지 않는다', () => {
    const { queryByLabelText, queryByText } = render(<TrackDetailClient detail={detail} />)
    expect(queryByLabelText('크레딧')).toBeNull()
    expect(queryByText(/차트 \d+위/)).toBeNull()
    expect(queryByLabelText('같은 아티스트의 다른 곡')).toBeNull()
  })
  it('도구 크레딧과 순위가 있으면 표시한다', () => {
    const d = { ...detail, credits: { tools: ['Suno'], madeHere: true, lyricist: '', composer: '', arranger: '' }, weekRank: { rank: 3, listeners: 7 } }
    const { getByLabelText, getByText } = render(<TrackDetailClient detail={d} />)
    expect(getByLabelText('크레딧').textContent).toContain('Suno')
    expect(getByText(/이번 주 차트 3위/)).toBeTruthy()
  })
  it('공유 버튼은 곡 주소를 복사한다', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const { getByText } = render(<TrackDetailClient detail={detail} />)
    fireEvent.click(getByText('공유 링크 복사'))
    await waitFor(() => expect(writeText).toHaveBeenCalled())
    expect(writeText.mock.calls[0][0]).toMatch(/\/music\/tracks\/abc$/)
    vi.unstubAllGlobals()
  })
})
