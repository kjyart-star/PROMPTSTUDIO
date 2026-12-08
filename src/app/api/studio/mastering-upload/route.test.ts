import { describe, it, expect, vi, beforeEach } from 'vitest'

let user: any = { id: 'u1' }
let listed: any[] = []
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user } }) } }) }))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ storage: { from: () => ({
    list: async () => ({ data: listed, error: null }),
    createSignedUploadUrl: async (p: string) => ({ data: { token: 't:' + p }, error: null }),
  }) } }),
}))

import { POST } from './route'
import { resetBuckets } from '@/lib/rateLimit'

const post = (body: any) => POST(new Request('http://x/api/studio/mastering-upload', { method: 'POST', body: JSON.stringify(body) }))

beforeEach(() => {
  user = { id: 'u1' }; listed = []; resetBuckets()
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://sb.test'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'svc'
})

describe('마스터링 업로드 주소 발급', () => {
  it('정상 요청은 서버가 정한 경로를 준다', async () => {
    const r = await post({ ext: 'mp3', size: 5_000_000 })
    expect(r.status).toBe(200)
    expect((await r.json()).path).toMatch(/^audio\/u1\/mastered-.+\.mp3$/)
  })
  it('로그인 필요 401, 서비스 키 없으면 503(anon 으로 대체하지 않음)', async () => {
    user = null
    expect((await post({ ext: 'mp3', size: 1 })).status).toBe(401)
    user = { id: 'u1' }; delete process.env.SUPABASE_SERVICE_ROLE_KEY
    expect((await post({ ext: 'mp3', size: 1 })).status).toBe(503)
  })
  it('크기 없음 400, 상한 초과 413', async () => {
    expect((await post({ ext: 'wav' })).status).toBe(400)
    expect((await post({ ext: 'wav', size: 201 * 1024 * 1024 })).status).toBe(413)
  })
  it('이미 올라온 오늘 분량이 한도면 429', async () => {
    listed = Array.from({ length: 20 }, (_, i) => ({ name: `mastered-${i}.mp3`, created_at: new Date().toISOString() }))
    expect((await post({ ext: 'mp3', size: 10 })).status).toBe(429)
  })
  it('분당 연타는 429', async () => {
    for (let i = 0; i < 5; i++) expect((await post({ ext: 'mp3', size: 10 })).status).toBe(200)
    expect((await post({ ext: 'mp3', size: 10 })).status).toBe(429)
  })
})
