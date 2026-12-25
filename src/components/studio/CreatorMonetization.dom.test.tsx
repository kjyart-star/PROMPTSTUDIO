// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import { CreatorUploadClient } from './CreatorUploadClient'
import { CreatorEarningsClient } from './CreatorEarningsClient'
import * as clientAudio from '@/lib/monetization/clientAudio'

vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({ storage: { from: () => ({ uploadToSignedUrl: async () => ({ error: null }) }) } }) }))
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: any) => <a href={href} {...r}>{children}</a> }))
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const json = (v: any, status = 200) => new Response(JSON.stringify(v), { status })
const route = (m: Record<string, any>) => vi.stubGlobal('fetch', vi.fn(async (url: string) => {
  const k = Object.keys(m).find((x) => String(url).includes(x))
  return k ? json(m[k]) : json({})
}))

describe('내 곡 올리기 화면', () => {
  it('비로그인은 로그인 안내', () => {
    route({})
    render(<CreatorUploadClient user={null} />)
    expect(screen.getByText('로그인하면 내 곡을 올릴 수 있어요.')).toBeTruthy()
  })
  it('동의 2개를 체크하기 전에는 올리기 버튼이 잠겨 있고, 기준 안내·이벤트 배너가 보인다', async () => {
    route({ '/monetization/status': { eventOpen: true, eventEndsOn: null }, '/creator/uploads': { songs: [], reviews: [] }, '/song-history': [] })
    render(<CreatorUploadClient user={{ id: 'u' }} />)
    const btn = screen.getByRole('button', { name: /올리고 자동 심사 받기/ }) as HTMLButtonElement
    expect(btn.disabled).toBe(true)
    expect(screen.getByRole('link', { name: /업로드 기준 보기/ })).toBeTruthy()
    await waitFor(() => expect(screen.getByText(/오픈 기념 무료 이벤트/)).toBeTruthy())
    expect(screen.getByText(/이벤트 기간 동안/)).toBeTruthy()
  })
  it('상황 카테고리는 최대 2개까지만 눌린다', () => {
    route({ '/creator/uploads': { songs: [], reviews: [] }, '/song-history': [] })
    render(<CreatorUploadClient user={{ id: 'u' }} />)
    for (const n of ['이별', '드라이브', '운동']) fireEvent.click(screen.getByRole('button', { name: n }))
    expect(screen.getByRole('button', { name: '이별' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: '드라이브' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: '운동' }).getAttribute('aria-pressed')).toBe('false')
  })
  it('공개 요청이 성공하면 onChanged 를 부른다', async () => {
    route({ '/creator/uploads': { songs: [{ id: 's1', title: '내 곡', is_published: false, image_url: null, review: 'approved', reasons: [], created_at: '2026-12-05' }], reviews: [] }, '/song-history/s1': { is_published: false }, '/song-history': [] })
    const onChanged = vi.fn()
    render(<CreatorUploadClient user={{ id: 'u' }} onChanged={onChanged} />)
    fireEvent.click(await screen.findByRole('button', { name: '공개하기' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1))
  })
  it('올리기가 통과하면 onChanged 를 부른다', async () => {
    vi.spyOn(clientAudio, 'sha256Hex').mockResolvedValue('h')
    vi.spyOn(clientAudio, 'measureAudio').mockResolvedValue({ durationSec: 120, peak: 0.5, rms: 0.1, fp: { h: [], t: [] } })
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }))
    route({ '/upload/prepare': { uploadUrl: 'https://put.test/x', contentType: 'audio/mpeg', path: 'uploads/u/x.mp3' }, '/upload/commit': { verdict: 'pass', reasons: [], songId: 's1' }, '/creator/uploads': { songs: [], reviews: [] }, '/song-history': [] })
    const onChanged = vi.fn()
    const { container } = render(<CreatorUploadClient user={{ id: 'u' }} onChanged={onChanged} />)
    const file = new File(['x'], '내 곡.mp3', { type: 'audio/mpeg' })
    file.arrayBuffer = async () => new ArrayBuffer(1)
    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } })
    for (const g of screen.getAllByRole('button', { name: 'AI' })) fireEvent.click(g)
    for (const c of screen.getAllByRole('checkbox')) fireEvent.click(c)
    const btn = await screen.findByRole('button', { name: /올리고 자동 심사 받기/ }) as HTMLButtonElement
    await waitFor(() => expect(btn.disabled).toBe(false))
    fireEvent.click(btn)
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1))
  })
  it('반려된 기록에는 사유와 이의 제기(1회) 버튼이 보인다', async () => {
    route({ '/creator/uploads': { songs: [], reviews: [{ id: 3, song_id: null, title: '내 곡', verdict: 'reject', reasons: [{ code: 'profanity', message: '가사에 욕설이 들어 있어요.' }], appealed: false, created_at: '2026-12-05' }] }, '/song-history': [] })
    render(<CreatorUploadClient user={{ id: 'u' }} />)
    await waitFor(() => expect(screen.getByText(/욕설/)).toBeTruthy())
    expect(screen.getByRole('button', { name: /이의 제기/ })).toBeTruthy()
  })
})

describe('크리에이터 수익 화면', () => {
  const stats = { days: 30, rows: [{ day: '2026-12-04', song_id: 's1', valid_plays: 12, listeners: 5 }], songs: [{ id: 's1', title: '비 오는 날', is_published: true }], totals: { mine: 12, platform: 48, ratio: 0.25 }, event: { open: true, endsOn: null }, estimate: { poolReady: false } }
  it('유효 재생·비율을 보여 주고 금액은 만들지 않으며 정산 약속 문구가 없다', async () => {
    route({ '/creator/stats': stats, '/creator/statements': { rows: [] }, '/monetization/status': { eventOpen: true, eventEndsOn: null } })
    const { container } = render(<CreatorEarningsClient user={{ id: 'u' }} />)
    await waitFor(() => expect(screen.getByText('25.0%')).toBeTruthy())
    expect(screen.getByText(/이벤트 기간에는 현금 정산이 없어요/)).toBeTruthy()
    expect(screen.getByText(/약속은 아니에요/)).toBeTruthy()
    expect(screen.getByText(/정산은 멤버십이 열리면 시작돼요/)).toBeTruthy()
    expect(container.textContent).not.toMatch(/예상 수익\s*[0-9]|[0-9]\s*원 받/)
  })
  it('이벤트 기간 정산서는 「정산 없음 · 기록만」', async () => {
    route({ '/creator/stats': stats, '/creator/statements': { rows: [{ id: 1, run_id: 1, month: '2026-11-01', kind: 'creator', song_title: null, valid_plays: 12, ratio: 0.25, gross_krw: 0, carry_in_krw: 0, withholding_krw: 0, net_krw: 0, status: 'event_record' }] }, '/monetization/status': { eventOpen: true, eventEndsOn: null } })
    render(<CreatorEarningsClient user={{ id: 'u' }} />)
    await waitFor(() => expect(screen.getByText('정산 없음 · 기록만')).toBeTruthy())
  })
  it('비로그인은 안내', () => {
    route({})
    render(<CreatorEarningsClient user={null} />)
    expect(screen.getByText(/로그인하면 내 곡의 재생 기록/)).toBeTruthy()
  })
})
