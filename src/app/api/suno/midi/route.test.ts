import { describe, it, expect, vi, beforeEach } from 'vitest'

let rows: Record<string, any> = {}
let spendResult: any
let taskResult: any
let statusResult: any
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
  return { ...actual, createApipassOpTask: async (model: string, input: any) => { taskCalls.push({ model, input }); return taskResult }, getSunoStatus: async () => statusResult }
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
import { GET, POST } from './route'

const stemmed = (o: any = {}) => ({ id: 'h1', user_id: 'u1', status: 'completed', audio_url: 'audio/a.mp3', form: { stems: { status: 'done', taskRef: 'apipass:stem1' }, ...o } })
const post = async () => (await POST(new Request('http://x/api/suno/midi', { method: 'POST', body: JSON.stringify({ historyId: 'h1' }) })))!
const get = async () => (await GET(new Request('http://x/api/suno/midi?historyId=h1')))!

beforeEach(() => {
  rows = { h1: stemmed() }
  spendCalls.length = 0; taskCalls.length = 0; refundCalls.length = 0
  spendResult = { ok: true, ledgerId: 'L1', balance: 9000 }
  taskResult = { ok: true, taskRef: 'apipass:midi1', channel: 'apipass' }
})

describe('MIDI 받기 — /api/suno/midi', () => {
  it('스템 분리가 끝나지 않은 곡은 차감 없이 409', async () => {
    rows = { h1: stemmed({ stems: { status: 'processing' } }) }
    expect((await post()).status).toBe(409)
    expect(spendCalls).toHaveLength(0)
  })
  it('선차감(music.midi) 뒤 분리 작업 id 로 접수', async () => {
    const r = await post()
    expect(r.status).toBe(200)
    expect(spendCalls[0]).toMatchObject({ action: 'music.midi' })
    expect(taskCalls[0]).toEqual({ model: 'suno/midi', input: { taskId: 'stem1' } })
    expect(rows.h1.form.midi).toMatchObject({ status: 'processing', taskRef: 'apipass:midi1', ledgerId: 'L1' })
  })
  it('접수 실패면 환불하고 실패로 남긴다', async () => {
    taskResult = { ok: false, message: '실패', attempts: [], failure: 'provider' }
    const r = await post()
    expect(r.status).toBe(502)
    expect(refundCalls[0]).toMatchObject({ ledgerId: 'L1', action: 'music.midi' })
    expect(rows.h1.form.midi).toMatchObject({ status: 'failed', refunded: true })
  })
  it('공급사 실패는 확인할 때 한 번만 환불, 노트가 비면 계속 기다린다', async () => {
    rows = { h1: stemmed({ midi: { status: 'processing', taskRef: 'apipass:midi1', ledgerId: 'L1' } }) }
    statusResult = { ok: true, channel: 'apipass', state: 'succeeded', results: [], raw: { data: { instruments: [] } } }
    expect(await (await get()).json()).toEqual({ status: 'processing' })
    statusResult = { ok: true, channel: 'apipass', state: 'failed', results: [], message: 'boom' }
    expect(await (await get()).json()).toMatchObject({ status: 'failed', refunded: true })
    await get()
    expect(refundCalls).toHaveLength(1)
  })
})
