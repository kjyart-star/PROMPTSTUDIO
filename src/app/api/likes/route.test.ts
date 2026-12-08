import { beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()
let user: { id: string } | null = { id: 'u1' }
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user } }) }, rpc }),
}))

import { POST } from './route'

const ID = '11111111-2222-3333-4444-555555555555'
const req = (body: unknown) => new Request('http://x/api/likes', { method: 'POST', body: JSON.stringify(body) })

describe('POST /api/likes', () => {
  beforeEach(() => { rpc.mockReset(); user = { id: 'u1' } })

  it('토글은 RPC 한 번으로 처리하고 결과를 돌려준다', async () => {
    rpc.mockResolvedValue({ data: { liked: true, like_count: 5 }, error: null })
    const res = await POST(req({ track_id: ID }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ liked: true, like_count: 5 })
    expect(rpc).toHaveBeenCalledWith('toggle_like', { p_id: ID })
  })

  it('로그인이 없으면 401, RPC 를 부르지 않는다', async () => {
    user = null
    expect((await POST(req({ track_id: ID }))).status).toBe(401)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('uuid 가 아니면 400', async () => {
    expect((await POST(req({ track_id: "x' or 1=1" }))).status).toBe(400)
    expect((await POST(req({}))).status).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('없는 곡은 404', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'P0002', message: 'not_found' } })
    expect((await POST(req({ track_id: ID }))).status).toBe(404)
  })
})
