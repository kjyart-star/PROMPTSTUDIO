import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }), getSession: async () => ({ data: { session: { access_token: 't' } } }) },
  }),
}))
import { spendCredits, SETUP_UNAVAILABLE_MESSAGE } from './suite'

describe('선차감 전 환불 설정 확인', () => {
  const fetchMock = vi.fn()
  const saved = process.env.COOKIEPLAY_SERVICE_TOKEN
  beforeEach(() => { fetchMock.mockReset(); globalThis.fetch = fetchMock as any })
  afterEach(() => { if (saved === undefined) delete process.env.COOKIEPLAY_SERVICE_TOKEN; else process.env.COOKIEPLAY_SERVICE_TOKEN = saved })

  it('서비스 토큰이 없으면 워커를 부르지 않고 막는다(돈이 빠지지 않는다)', async () => {
    delete process.env.COOKIEPLAY_SERVICE_TOKEN
    const r = await spendCredits({ action: 'music.generate', idempotencyKey: 'k' })
    expect(r).toEqual({ ok: false, kind: 'unavailable', message: SETUP_UNAVAILABLE_MESSAGE })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('토큰이 있으면 차감을 요청한다', async () => {
    process.env.COOKIEPLAY_SERVICE_TOKEN = 'x'
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ ledger: { id: 'L1' }, balanceMilli: 5000 }), { status: 200 }))
    const r = await spendCredits({ action: 'music.generate', idempotencyKey: 'k' })
    expect(r).toMatchObject({ ok: true, ledgerId: 'L1' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
