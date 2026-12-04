import { describe, it, expect, vi, beforeEach } from 'vitest'

let creds: Record<string, { key: string; enabled: boolean }> = {}
vi.mock('@/lib/suite/provider', () => ({ providerCredential: async (id: string) => creds[id] ?? { key: '', enabled: false } }))
import { classifyFailure, createSunoTask, getSunoStatus, sanitizeRaw } from './channel'

const input: any = { modelVersion: 'V5_5', prompt: 'lyrics', style: 'pop', title: 'T', customMode: true, instrumental: false, vocalGender: 'f', styleWeight: 0.5, weirdnessConstraint: 0.3, audioWeight: 0.5 }
const json = (b: any, status = 200) => new Response(JSON.stringify(b), { status })
const fetchMock = vi.fn()

describe('suno 채널', () => {
  beforeEach(() => { fetchMock.mockReset(); globalThis.fetch = fetchMock as any; creds = { apipass: { key: '', enabled: false }, kie: { key: 'KIEKEY', enabled: true } } })

  it('kie 는 V6 문서 형식(jobs/createTask · input snake_case)으로 접수한다', async () => {
    fetchMock.mockResolvedValue(json({ code: 200, data: { taskId: 'abc' } }))
    const out = await createSunoTask('generate', input)
    expect(out).toMatchObject({ ok: true, taskRef: 'kie:abc' })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://api.kie.ai/api/v1/jobs/createTask')
    const body = JSON.parse(init.body)
    expect(body.model).toBe('ai-music-api/generate')
    expect(body.input).toMatchObject({ custom_mode: true, model: 'V5_5', vocal_gender: 'f', style_weight: 0.5, weirdness_constraint: 0.3, audio_weight: 0.5, instrumental: false })
    expect(init.headers.Authorization).toBe('Bearer KIEKEY')
  })

  it('키가 없는 채널은 건너뛰고, 전부 건너뛰면 설정 문제로 분류한다', async () => {
    creds.kie = { key: '', enabled: false }
    const out: any = await createSunoTask('generate', input)
    expect(out.ok).toBe(false)
    expect(out.failure).toBe('config')
    expect(out.attempts.every((a: any) => a.skipped)).toBe(true)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('HTTP 200 이어도 code 가 실패면 공급사 원문(상태·본문)을 남긴다', async () => {
    fetchMock.mockResolvedValue(json({ code: 402, msg: 'Insufficient credits' }))
    const out: any = await createSunoTask('generate', input)
    expect(out.failure).toBe('provider')
    expect(out.attempts[1]).toMatchObject({ channel: 'kie', status: 200 })
    expect(out.attempts[1].raw).toContain('Insufficient credits')
  })

  it('정책 거절 문구는 정책으로 분류한다', () => {
    expect(classifyFailure([{ channel: 'kie', reason: '200 SENSITIVE_WORD_ERROR' }])).toBe('policy')
  })

  it('kie 상태 조회는 state/failMsg 와 response.data 를 읽는다', async () => {
    fetchMock.mockResolvedValueOnce(json({ code: 200, data: { state: 'success', response: { data: [{ audio_url: 'a', image_url: 'i', id: 'x' }] } } }))
    const ok: any = await getSunoStatus('kie:abc')
    expect(ok).toMatchObject({ ok: true, state: 'succeeded' })
    expect(ok.results[0].audio_url).toBe('a')
    fetchMock.mockResolvedValueOnce(json({ code: 200, data: { state: 'fail', failMsg: 'boom' } }))
    expect(await getSunoStatus('kie:abc')).toMatchObject({ state: 'failed', message: 'boom' })
  })

  it('원문에서 키처럼 긴 토큰과 Bearer 값을 가린다', () => {
    const s = sanitizeRaw({ msg: 'Bearer abc123 and sk-1234567890123456789012345678901234567890' })
    expect(s).not.toContain('abc123')
    expect(s).not.toContain('sk-1234567890')
  })
})
