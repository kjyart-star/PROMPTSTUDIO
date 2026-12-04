import { describe, it, expect, vi, beforeEach } from 'vitest'

let refundResults: boolean[] = []
const refundMock = vi.fn(async () => ({ ok: refundResults.length ? refundResults.shift()! : true }))
vi.mock('@/lib/credits/suite', () => ({
  spendCredits: async () => ({ ok: true, ledgerId: 'L1', balance: 5000 }),
  refundCredits: (...a: any[]) => (refundMock as any)(...a),
  creditErrorResponse: () => new Response('{}', { status: 503 }),
}))
vi.mock('@/lib/auth/aiGate', () => ({ requireAiAccess: async () => ({ ok: true }) }))
const usageMock = vi.fn()
vi.mock('@/lib/suite/provider', () => ({ SUNO_COST_USD_PER_SONG: { apipass: 0.06, kie: 0.06 }, reportProviderUsage: (...a: any[]) => usageMock(...a) }))

let outcome: any
vi.mock('@/lib/suno/channel', () => ({ createSunoTask: async () => outcome }))

let row: any
const pendingUpserts: any[] = []
const supa = {
  auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) },
  from: (table: string) => {
    if (table === 'refund_pending') return { upsert: async (v: any) => { pendingUpserts.push(v); return { error: null } } }
    return {
      select: () => ({
        eq: () => ({
          single: async () => ({ data: { is_banned: false }, error: null }),
          eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }),
        }),
      }),
      update: (patch: any) => ({ eq: () => ({ eq: () => { row = { ...row, ...patch }; return { select: () => ({ maybeSingle: async () => ({ data: { id: 'H1' }, error: null }) }), then: (r: any) => r({ error: null }) } } }) }),
    }
  },
}
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => supa }))

import { POST } from './route'
const call = () => POST(new Request('http://x/api/suno/generate', { method: 'POST', body: JSON.stringify({ historyId: 'H1', prompt: 'p', style: 's', title: 't' }) }))

const failed = (failure: string, message: string) => ({
  ok: false, message, failure,
  attempts: [{ channel: 'apipass', reason: '402 credits', status: 402, raw: '{"code":402}' }],
})

describe('suno/generate 접수 실패', () => {
  beforeEach(() => { refundResults = []; refundMock.mockClear(); usageMock.mockClear(); pendingUpserts.length = 0; row = { id: 'H1', suno_task_id: null, status: 'processing', form: { a: 1 } } })

  it('접수 실패 → 환불 호출·결과 확인·실패 기록·원인별 응답', async () => {
    outcome = failed('provider', '지금은 음악을 만들 수 없습니다. 잠시 뒤 다시 시도해 주세요.')
    const res = await call()
    const body = await res.json()
    expect(refundMock).toHaveBeenCalledTimes(1)
    expect(res.status).toBe(502)
    expect(body).toMatchObject({ code: 'provider', refunded: true, recorded: true })
    expect(body.error).toContain('크레딧은 돌려드렸어요')
    expect(row.status).toBe('failed')
    expect(row.form.fail.attempts[0]).toMatchObject({ channel: 'apipass', status: 402, raw: '{"code":402}' })
    expect(row.form.refund.ok).toBe(true)
    expect(usageMock).not.toHaveBeenCalled()
  })

  it('환불이 두 번 다 실패하면 환불 대기로 남기고 사실대로 말한다', async () => {
    refundResults = [false, false]
    outcome = failed('config', '지금은 생성할 수 없어요(설정 점검 중).')
    const res = await call()
    const body = await res.json()
    expect(refundMock).toHaveBeenCalledTimes(2)
    expect(res.status).toBe(503)
    expect(body).toMatchObject({ refunded: false, refundPending: true })
    expect(body.error).toContain('크레딧을 돌려드리지 못했어요. 자동으로 다시 시도하고 있어요')
    expect(pendingUpserts[0]).toMatchObject({ ledger_id: 'L1', action: 'music.generate', user_id: 'u1' })
    expect(row.form.refund).toBeUndefined()
    expect(row.status).toBe('failed')
  })

  it('첫 환불이 실패해도 재시도가 성공하면 대기로 남기지 않는다', async () => {
    refundResults = [false, true]
    outcome = failed('policy', '내용이 정책에 맞지 않아요.')
    const res = await call()
    expect(res.status).toBe(422)
    expect(pendingUpserts).toHaveLength(0)
  })

  it('접수 성공이면 환불하지 않고 접수 응답을 준다', async () => {
    outcome = { ok: true, taskRef: 'apipass:T1', channel: 'apipass' }
    const res = await call()
    expect(await res.json()).toMatchObject({ taskId: 'apipass:T1', status: 'processing' })
    expect(refundMock).not.toHaveBeenCalled()
    expect(usageMock).toHaveBeenCalledTimes(1)
  })
})
