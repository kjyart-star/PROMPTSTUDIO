import { beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()
let user: { id: string } | null = { id: 'u1' }
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user } }) }, rpc }),
}))

import { GET, POST } from './route'

const ID = '11111111-2222-3333-4444-555555555555'
const post = (body: unknown) => new Request('http://x/api/follow', { method: 'POST', body: JSON.stringify(body) })
const get = (q: string) => new Request(`http://x/api/follow${q}`)

describe('POST /api/follow', () => {
  beforeEach(() => { rpc.mockReset(); user = { id: 'u1' } })

  it('토글 결과를 돌려준다', async () => {
    rpc.mockResolvedValue({ data: { following: true, follower_count: 7 }, error: null })
    const res = await POST(post({ artistId: ID }))
    expect(await res.json()).toEqual({ following: true, followerCount: 7 })
    expect(rpc).toHaveBeenCalledWith('toggle_follow', { p_artist: ID })
  })
  it('로그인이 없으면 401, RPC 를 부르지 않는다', async () => {
    user = null
    expect((await POST(post({ artistId: ID }))).status).toBe(401)
    expect(rpc).not.toHaveBeenCalled()
  })
  it('uuid 가 아니면 400', async () => {
    expect((await POST(post({ artistId: 'x' }))).status).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
  })
  it('없는 아티스트 404 · 자기 자신 400', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: 'P0002' } })
    expect((await POST(post({ artistId: ID }))).status).toBe(404)
    rpc.mockResolvedValueOnce({ data: null, error: { code: '22023' } })
    expect((await POST(post({ artistId: ID }))).status).toBe(400)
  })
})

describe('GET /api/follow', () => {
  beforeEach(() => { rpc.mockReset() })

  it('집계값만 돌려준다', async () => {
    rpc.mockImplementation(async (fn: string) =>
      fn === 'follow_state' ? { data: { follower_count: 3, following: false }, error: null } : { data: 12, error: null })
    const res = await GET(get(`?artistId=${ID}`))
    expect(await res.json()).toEqual({ followerCount: 3, following: false, monthlyListeners: 12 })
  })
  it('월 청취자 집계가 실패하면 0(표시 안 함)', async () => {
    rpc.mockImplementation(async (fn: string) =>
      fn === 'follow_state' ? { data: { follower_count: 0, following: false }, error: null } : { data: null, error: { code: 'x' } })
    expect((await (await GET(get(`?artistId=${ID}`))).json()).monthlyListeners).toBe(0)
  })
  it('uuid 가 아니면 400', async () => {
    expect((await GET(get('?artistId=zz'))).status).toBe(400)
  })
})
