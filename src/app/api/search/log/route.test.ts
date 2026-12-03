import { describe, it, expect, vi, beforeEach } from 'vitest'
const inserts: any[] = []
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ from: (t: string) => ({ insert: async (v: any) => { inserts.push({ t, v }); return { error: null } } }) }),
}))
import { POST } from './route'
import { resetBuckets } from '@/lib/rateLimit'
const req = (b: any, ip = '9.9.9.9') => new Request('https://x.test/api/search/log', { method: 'POST', body: typeof b === 'string' ? b : JSON.stringify(b), headers: { 'x-forwarded-for': ip } })
beforeEach(() => { inserts.length = 0; resetBuckets(); process.env.SUPABASE_SERVICE_ROLE_KEY = 'svc'; process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://x.supabase.co' })

describe('POST /api/search/log', () => {
  it('정상 검색어는 검색어만 저장(식별 값 없음)', async () => {
    const r = await POST(req({ q: ' City Pop ' }))
    expect((await r.json()).logged).toBe(true)
    expect(inserts).toEqual([{ t: 'search_log', v: { q: 'city pop' } }])
  })
  it('개인정보 꼴·욕설은 저장하지 않는다', async () => {
    for (const q of ['010-1234-5678', 'a@b.com', '씨발']) await POST(req({ q }))
    expect(inserts.length).toBe(0)
  })
  it('같은 검색어 연타는 1분에 한 번만', async () => {
    await POST(req({ q: '재즈' })); await POST(req({ q: '재즈' }))
    expect(inserts.length).toBe(1)
  })
  it('본문이 깨졌으면 400', async () => { expect((await POST(req('not json'))).status).toBe(400) })
})
