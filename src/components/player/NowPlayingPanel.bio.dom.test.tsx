// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { NowPlayingPanel } from './NowPlayingPanel'
import { usePlayerStore } from '@/stores/playerStore'

vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({ auth: { getUser: async () => ({ data: { user: null } }) } }) }))
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: any) => <a href={href} {...r}>{children}</a> }))
vi.mock('./PanelLyrics', () => ({ PanelLyrics: () => null }))
afterEach(cleanup)

const open = (bio: string) => usePlayerStore.setState({
  isNowPlayingOpen: true,
  currentTrack: { id: 't', title: '곡', album: { id: 'a', title: '앨범', artist: { name: '가수', slug: 's', bio } } } as any,
})

describe('지금 재생 중 — 가수 소개', () => {
  it('채널 소개가 있으면 보여 준다', () => {
    open('우리 채널 소개')
    render(<NowPlayingPanel />)
    expect(screen.getByText('우리 채널 소개')).toBeTruthy()
  })
  it('소개가 없으면 고정 문구를 넣지 않는다', () => {
    open('')
    const { container } = render(<NowPlayingPanel />)
    expect(screen.getAllByText('가수').length).toBeGreaterThan(0)
    expect(container.textContent).not.toMatch(/선도적인 AI 아티스트|leading AI Artist/)
  })
})
