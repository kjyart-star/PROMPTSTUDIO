import { describe, it, expect, vi, beforeEach } from 'vitest'

const REQ = '11111111-1111-4111-8111-111111111111'
let rows: Record<string, any> = {}
let spendResult: any
let taskResult: any
const spendCalls: any[] = []
const taskCalls: any[] = []
const refundCalls: any[] = []

vi.mock('@/lib/studio/usageLimit', () => ({ takeQuota: async () => null }))
vi.mock('@/lib/auth/aiGate', () => ({ requireAiAccess: async () => ({ ok: true }) }))
vi.mock('@/lib/supabase/serviceKey', () => ({ hasServiceKey: () => true, serviceCreds: () => ({ url: 'https://sb.test', key: 'svc' }), SERVICE_KEY_MISSING: {} }))
vi.mock('@/lib/suite/provider', () => ({ SUNO_COST_USD_PER_SONG: { apipass: 0.06, kie: 0.06 }, reportProviderUsage: async () => {} }))
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ storage: { from: () => ({ createSignedUrl: async (p: string) => ({ data: { signedUrl: `https://signed/${p}?t=1` } }) }) } }) }))
vi.mock('@/lib/credits/suite', async () => {
  const actual = await vi.importActual<any>('@/lib/credits/suite')
  return { ...actual, spendCredits: async (p: any) => { spendCalls.push(p); return spendResult } }
})
vi.mock('@/lib/credits/refund', () => ({
  refundNote: (r: any) => (r.refunded ? '크레딧은 돌려드렸어요.' : '환불 대기'),
  settleRefund: async (p: any) => { refundCalls.push(p); return { refunded: true, pending: false } },
}))
vi.mock('@/lib/suno/channel', async () => {
  const actual = await vi.importActual<any>('@/lib/suno/channel')
  return { ...actual, createApipassOpTask: async (model: string, input: any) => { taskCalls.push({ model, input }); return taskResult } }
})
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) },
    from: () => {
      const q: any = { _op: 'select', _patch: null, _id: null }
      q.select = () => q
      q.insert = (row: any) => { rows[row.id] = { ...row }; return Promise.resolve({ error: null }) }
      q.update = (patch: any) => { q._op = 'update'; q._patch = patch; return q }
      q.delete = () => { q._op = 'delete'; return q }
      q.eq = (col: string, v: any) => { if (col === 'id') q._id = v; return q }
      const done = () => {
        if (q._op === 'delete') { delete rows[q._id]; return { error: null } }
        if (q._op === 'update') { rows[q._id] = { ...rows[q._id], ...q._patch }; return { data: { id: q._id }, error: null } }
        return { data: rows[q._id] ?? null, error: null }
      }
      q.maybeSingle = async () => done()
      q.then = (res: any) => res(done())
      return q
    },
  }),
}))
import { POST } from './route'

const source = (o: any = {}) => ({ id: 'src', user_id: 'u1', title: '원곡', prompt: 'k-pop', lyrics: '[Verse] 가사', status: 'completed', audio_url: 'audio/src.mp3', suno_task_id: 'apipass:task_a', form: { suno_audio_id: 'AID' }, ...o })
const post = async (body: any) => POST(new Request('http://x/api/suno/ops', { method: 'POST', body: JSON.stringify({ requestId: REQ, historyId: 'src', durationSec: 120, ...body }) }))

beforeEach(() => {
  rows = { src: source() }
  spendCalls.length = 0; taskCalls.length = 0; refundCalls.length = 0
  spendResult = { ok: true, ledgerId: 'L1', balance: 9000 }
  taskResult = { ok: true, taskRef: 'apipass:task_new', channel: 'apipass' }
})

describe('곡 도구 API — /api/suno/ops', () => {
  it('연장: 선차감(music.extend) 뒤 suno/extend 로 접수하고 새 곡 기록을 처리 중으로 남긴다', async () => {
    const r = await post({ op: 'extend', continueAt: 60, style: 'pop', prompt: '이어질 가사' })
    expect(r.status).toBe(200)
    expect(await r.json()).toMatchObject({ taskId: 'apipass:task_new', historyId: REQ })
    expect(spendCalls[0]).toMatchObject({ action: 'music.extend', idempotencyKey: `music.extend:u1:${REQ}` })
    expect(taskCalls[0].model).toBe('suno/extend')
    expect(taskCalls[0].input).toMatchObject({ audioId: 'AID', continueAt: 60, style: 'pop' })
    expect(rows[REQ]).toMatchObject({ status: 'processing', suno_task_id: 'apipass:task_new' })
    expect(rows[REQ].form).toMatchObject({ kind: 'extend', source_history_id: 'src', ledger_id: 'L1' })
    expect(rows.src.suno_task_id).toBe('apipass:task_a') // 원곡은 그대로
  })

  it('구간 다시 만들기: 10초 미만·절반 초과는 돈 받기 전에 거절', async () => {
    const short = await post({ op: 'replace', start: 10, end: 15, prompt: 'p', style: 's', lyrics: 'l' })
    expect(short.status).toBe(400)
    const wide = await post({ op: 'replace', start: 0, end: 70, prompt: 'p', style: 's', lyrics: 'l' })
    expect(wide.status).toBe(400)
    expect(spendCalls).toHaveLength(0)
    expect(taskCalls).toHaveLength(0)
    const ok = await post({ op: 'replace', start: 10, end: 30, prompt: 'p', style: 's', lyrics: '바뀐 전체 가사' })
    expect(ok.status).toBe(200)
    expect(taskCalls[0].input).toMatchObject({ taskId: 'task_a', audioId: 'AID', infillStartS: 10, infillEndS: 30, fullLyrics: '바뀐 전체 가사' })
  })

  it('미지원 곡(kie·업로드·id 없는 옛 곡)은 차감 없이 409', async () => {
    for (const patch of [{ suno_task_id: 'kie:x' }, { form: { source: 'upload' } }, { form: {} }]) {
      rows = { src: source(patch) }
      const r = await post({ op: 'remix', style: 'jazz' })
      expect(r.status).toBe(409)
      expect((await r.json()).error).toContain('지원하지 않아요')
    }
    expect(spendCalls).toHaveLength(0)
  })

  it('접수가 실패하면 환불하고 새 곡 기록을 실패로 남긴다', async () => {
    taskResult = { ok: false, message: '지금은 음악을 만들 수 없습니다.', attempts: [{ channel: 'apipass', reason: '502' }], failure: 'provider' }
    const r = await post({ op: 'remix', style: 'jazz', title: '재즈판' })
    expect(r.status).toBe(502)
    expect(refundCalls[0]).toMatchObject({ ledgerId: 'L1', action: 'music.remix' })
    expect(rows[REQ].status).toBe('failed')
    expect((await r.json()).refunded).toBe(true)
  })

  it('잔액 부족이면 접수하지 않고 임시 기록을 지운다', async () => {
    spendResult = { ok: false, kind: 'insufficient', balance: 0, required: 3000 }
    const r = await post({ op: 'extend', continueAt: 30, style: 's', prompt: 'p' })
    expect(r.status).toBe(402)
    expect(taskCalls).toHaveLength(0)
    expect(rows[REQ]).toBeUndefined()
  })

  it('보컬 추가는 경음악에만, 반주 추가는 보컬 곡에만 — 서명 주소(1시간 이상)를 넘긴다', async () => {
    const wrong = await post({ op: 'add_vocals', style: 's', prompt: 'p' })
    expect(wrong.status).toBe(409)
    rows = { src: source({ form: { instrumentalOnly: true } }) }
    const v = await post({ op: 'add_vocals', style: 'pop', prompt: '노래해줘' })
    expect(v.status).toBe(200)
    expect(taskCalls[0].model).toBe('suno/add-vocals')
    expect(taskCalls[0].input.uploadUrl).toBe('https://signed/audio/src.mp3?t=1')
    expect(taskCalls[0].input.negativeTags).toBe('none')
    rows = { src: source() }
    const i = await post({ op: 'add_instrumental', style: 'lofi drums', requestId: '22222222-2222-4222-8222-222222222222' })
    expect(i.status).toBe(200)
    expect(taskCalls[1]).toMatchObject({ model: 'suno/add-instrumental' })
    expect(taskCalls[1].input).toMatchObject({ tags: 'lofi drums', negativeTags: 'none' })
  })

  it('같은 requestId 로 다시 오면 같은 작업을 돌려주고 다시 차감하지 않는다', async () => {
    await post({ op: 'extend', continueAt: 30, style: 's', prompt: 'p' })
    const again = await post({ op: 'extend', continueAt: 30, style: 's', prompt: 'p' })
    expect(await again.json()).toMatchObject({ taskId: 'apipass:task_new' })
    expect(spendCalls).toHaveLength(1)
  })
})
