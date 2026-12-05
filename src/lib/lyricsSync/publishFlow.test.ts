import { describe, it, expect, vi, beforeEach } from 'vitest'

const autoAlign = vi.fn()
let canPublish = true
vi.mock('@/lib/player/lyricSyncClient', () => ({
  autoAlign: (...a: unknown[]) => autoAlign(...a),
  canAlignForPublish: () => canPublish,
}))
const saveOwnLrc = vi.fn(async (..._a: unknown[]): Promise<any> => ({ ok: true, json: async () => ({ is_published: true, form: { lrc_auto: lrc, lrc_auto_v: 5 } }) }))
vi.mock('@/lib/player/lrcShareClient', () => ({ saveOwnLrc: (...a: unknown[]) => (saveOwnLrc as any)(...a) }))
vi.mock('@/lib/studio/audioUrl', () => ({ resolveStudioAudioUrl: async (p: string) => `https://cdn/${p}` }))
import { prepareSyncForPublish } from './publishFlow'
import { resetAlignJobs, runAlignJob } from '@/lib/player/alignJobs'

const lrc = [{ t: 2, text: '첫째 줄' }, { t: 20, text: '둘째 줄' }]
const song = (form: any = {}, lyrics = '첫째 줄\n둘째 줄') => ({ id: 's1', audio_url: 'audio/s1.mp3', lyrics, form })

beforeEach(() => { resetAlignJobs(); autoAlign.mockReset(); saveOwnLrc.mockClear(); canPublish = true })

describe('공개 단계 가사 싱크(공개자 기기가 계산, 의무)', () => {
  it('경음악이나 시간표가 이미 있으면 정렬 없이 통과', async () => {
    expect((await prepareSyncForPublish(song({}, '[Instrumental]'), [])).status).toBe('none')
    expect((await prepareSyncForPublish(song({ lrc_by: 'user', lrc }), [])).status).toBe('none')
    expect((await prepareSyncForPublish(song({ lrc_auto: lrc, lrc_auto_v: 5 }), [])).status).toBe('none')
    expect(autoAlign).not.toHaveBeenCalled()
  })
  it('정렬 성공 + 검증 통과 + 서버가 받아 감 → ready', async () => {
    autoAlign.mockResolvedValue({ ok: true, lrc })
    expect((await prepareSyncForPublish(song(), [])).status).toBe('ready')
    expect(saveOwnLrc).toHaveBeenCalledWith('s1', lrc, false)
    expect(autoAlign.mock.calls[0][6]).toEqual({ forceWasm: false })
  })
  it('정렬 실패(WebGPU 실패 → WASM q8 재시도도 실패) → failed, 저장하지 않는다', async () => {
    autoAlign.mockRejectedValueOnce(new Error('out of memory')).mockResolvedValueOnce({ ok: false })
    expect((await prepareSyncForPublish(song(), [])).status).toBe('failed')
    expect(autoAlign.mock.calls[1][6]).toEqual({ forceWasm: true })
    expect(saveOwnLrc).not.toHaveBeenCalled()
  })
  it('처음 실패해도 WASM 재시도가 성공하면 ready', async () => {
    autoAlign.mockRejectedValueOnce(new Error('oom')).mockResolvedValueOnce({ ok: true, lrc })
    expect((await prepareSyncForPublish(song(), [])).status).toBe('ready')
  })
  it('검증에 걸리는 결과(줄 글이 다름)는 저장하지 않고 failed', async () => {
    autoAlign.mockResolvedValue({ ok: true, lrc: [{ t: 2, text: '다른 줄' }, { t: 20, text: '둘째 줄' }] })
    expect((await prepareSyncForPublish(song(), [])).status).toBe('failed')
    expect(saveOwnLrc).not.toHaveBeenCalled()
  })
  it('서버가 저장을 거부하거나 시간표를 받지 않으면 failed', async () => {
    autoAlign.mockResolvedValue({ ok: true, lrc })
    saveOwnLrc.mockResolvedValueOnce({ ok: false })
    expect((await prepareSyncForPublish(song(), [])).status).toBe('failed')
    resetAlignJobs()
    saveOwnLrc.mockResolvedValueOnce({ ok: true, json: async () => ({ form: {} }) })
    expect((await prepareSyncForPublish(song(), [])).status).toBe('failed')
  })
  it('워커가 없는 환경은 failed — 기한이 지나도 싱크 없이 통과하는 길은 없다', async () => {
    canPublish = false
    expect((await prepareSyncForPublish(song(), [])).status).toBe('failed')
  })
  it('백그라운드 계산이 돌고 있으면 새로 계산하지 않고 남은 진행률을 보여 주며 기다린다', async () => {
    let done!: (v: any) => void
    let report!: (p: number) => void
    void runAlignJob('s1', (onPct) => { report = onPct; return new Promise((r) => { done = r }) })
    await Promise.resolve()
    report(60)
    const seen: number[] = []
    const p = prepareSyncForPublish(song(), [], (x) => seen.push(x))
    await Promise.resolve()
    report(90)
    done(lrc)
    expect((await p).status).toBe('ready')
    expect(seen).toEqual([60, 90])
    expect(autoAlign).not.toHaveBeenCalled()
  })
})
