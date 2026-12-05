// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent, act } from '@testing-library/react'

const prepare = vi.fn()
vi.mock('@/lib/lyricsSync/publishFlow', () => ({ prepareSyncForPublish: (...a: unknown[]) => prepare(...a) }))
vi.mock('./LyricTimingEditor', () => ({ default: () => <div>editor</div> }))
import { usePublishLyricSync, publishNeedsSyncStep } from './usePublishLyricSync'

const song = { id: 's1', audio_url: 'a.mp3', lyrics: '첫째 줄\n둘째 줄', form: {} }
let api: ReturnType<typeof usePublishLyricSync>
function Probe() { api = usePublishLyricSync('KO'); return <>{api.element}</> }

beforeEach(() => { prepare.mockReset() })
afterEach(() => cleanup())

describe('공개 버튼 흐름(가사 싱크 의무)', () => {
  it('가사가 있고 시간표가 없으면 싱크 단계가 필요하다', () => {
    expect(publishNeedsSyncStep(song, [])).toBe(true)
    expect(publishNeedsSyncStep({ ...song, lyrics: '[Instrumental]' }, [])).toBe(false)
    expect(publishNeedsSyncStep({ ...song, form: { lrc_auto: [{ t: 1, text: 'a' }, { t: 9, text: 'b' }], lrc_auto_v: 5 } }, [])).toBe(false)
  })
  it('정렬 성공 → 공개 요청 후 완료 콜백, 실패 안내 없음', async () => {
    prepare.mockResolvedValue({ status: 'ready' })
    render(<Probe />)
    const publish = vi.fn(async () => {}); const done = vi.fn()
    await act(async () => { await api.run(song, [], publish, done) })
    expect(publish).toHaveBeenCalledTimes(1)
    expect(done).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alert')).toBeNull()
  })
  it('정렬 실패 → 완료 콜백 없음, 안내와 다시 시도 버튼, 다시 시도하면 이어서 정렬해 성공', async () => {
    prepare.mockResolvedValueOnce({ status: 'failed' })
    render(<Probe />)
    const done = vi.fn()
    await act(async () => { await api.run(song, [], async () => {}, done) })
    expect(done).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toContain('아직 공개되지 않았어요')
    prepare.mockResolvedValueOnce({ status: 'ready' })
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }))
    await waitFor(() => expect(done).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('alert')).toBeNull()
  })
  it('싱크가 필요 없는 곡은 정렬하지 않고 바로 공개', async () => {
    render(<Probe />)
    const publish = vi.fn(async () => {}); const done = vi.fn()
    await act(async () => { await api.run({ ...song, lyrics: '[Instrumental]' }, [], publish, done) })
    expect(prepare).not.toHaveBeenCalled()
    expect(publish).toHaveBeenCalled(); expect(done).toHaveBeenCalled()
  })
})
