import { beforeEach, describe, expect, it, vi } from 'vitest'

let user: { id: string } | null = { id: 'u1' }
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user } }) } }) }))
vi.mock('@/lib/auth/aiGate', () => ({ requireAiAccess: async () => ({ ok: true }) }))
vi.mock('@/lib/credits/suite', () => ({ SETUP_UNAVAILABLE_MESSAGE: 'x', refundConfigured: () => true }))
const settleRefund = vi.fn(async () => ({ refunded: true, pending: false }))
vi.mock('@/lib/credits/refund', () => ({ settleRefund: (...a: any[]) => (settleRefund as any)(...a), refundNote: () => '돌려드렸어요.' }))
const gen = vi.fn()
vi.mock('@/lib/ai/suiteText', () => ({
  generateSuiteText: (...a: any[]) => gen(...a),
  suiteTextErrorResponse: (r: any) => new Response(JSON.stringify({ error: r.message }), { status: r.status }),
}))

import { POST } from './route'

const good = JSON.stringify({ reply: '만들었어요', title: 't', stylePrompt: 's', lyrics: '[Verse 1]\nl' })
const req = (b: unknown) => new Request('http://x/api/studio/compose-chat', { method: 'POST', body: JSON.stringify(b) })
const msgs = [{ role: 'user', content: '이별 노래' }]

describe('POST /api/studio/compose-chat', () => {
  beforeEach(() => { gen.mockReset(); settleRefund.mockClear(); user = { id: 'u1' } })

  it('로그인이 없으면 401, 텍스트를 부르지 않는다', async () => {
    user = null
    expect((await POST(req({ messages: msgs }))).status).toBe(401)
    expect(gen).not.toHaveBeenCalled()
  })
  it('마지막이 사용자 말이 아니면 400', async () => {
    expect((await POST(req({ messages: [{ role: 'assistant', content: 'a' }] }))).status).toBe(400)
    expect(gen).not.toHaveBeenCalled()
  })
  it('정상 응답은 한 번만 부르고 새 과금 키 없이 같은 등급을 쓴다', async () => {
    gen.mockResolvedValue({ ok: true, text: good, ledgerId: 'L1', balance: 5 })
    const res = await POST(req({ messages: msgs }))
    const j = await res.json()
    expect(j.reply).toBe('만들었어요')
    expect(j.draft.title).toBe('t')
    expect(gen).toHaveBeenCalledTimes(1)
    expect(gen.mock.calls[0][0].choice).toBe('gpt-4o-mini')
    expect(gen.mock.calls[0][0].idempotencyKey).toMatch(/^compose:u1:/)
  })
  it('첫 판이 깨지면 한 번 다시 시키고 첫 차감을 돌려준다', async () => {
    gen.mockResolvedValueOnce({ ok: true, text: 'garbage', ledgerId: 'L1', balance: 1 })
    gen.mockResolvedValueOnce({ ok: true, text: good, ledgerId: 'L2', balance: 1 })
    const res = await POST(req({ messages: msgs }))
    expect(res.status).toBe(200)
    expect(gen).toHaveBeenCalledTimes(2)
    expect(gen.mock.calls[1][0].idempotencyKey).toMatch(/:retry$/)
    expect(settleRefund).toHaveBeenCalledTimes(1)
  })
  it('두 번 다 깨지면 502 + 두 차감 모두 환불', async () => {
    gen.mockResolvedValue({ ok: true, text: 'garbage', ledgerId: 'L', balance: 1 })
    const res = await POST(req({ messages: msgs }))
    expect(res.status).toBe(502)
    expect(settleRefund).toHaveBeenCalledTimes(2)
  })
})
