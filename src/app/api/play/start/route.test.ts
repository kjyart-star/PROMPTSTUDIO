import { describe, it, expect, vi, beforeEach } from 'vitest'
let USER: { id: string } | null = null
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: USER } }) } }) }))
import { POST } from './route'
import { resetBuckets } from '@/lib/rateLimit'
import { verifySession, DEVICE_COOKIE, hashDevice } from '@/lib/monetization/playSession'

const T = '33333333-3333-4333-8333-333333333333'
const req = (b: any, cookie?: string) => new Request('https://x.test/api/play/start', { method: 'POST', body: JSON.stringify(b), headers: { 'x-forwarded-for': '9.9.9.9', ...(cookie ? { cookie } : {}) } })
beforeEach(() => { USER = null; resetBuckets(); process.env.SUPABASE_SERVICE_ROLE_KEY = 'svc' })

describe('POST /api/play/start', () => {
  it('곡 id 가 틀리면 400', async () => { expect((await POST(req({ track_id: 'x' }))).status).toBe(400) })
  it('기기 쿠키가 없으면 새로 내려 주고, 표는 그 기기·청취자·곡에 묶인다', async () => {
    USER = { id: 'u1' }
    const r = await POST(req({ track_id: T }))
    const set = r.headers.get('set-cookie') ?? ''
    const did = new RegExp(`${DEVICE_COOKIE}=([0-9a-f-]{36})`).exec(set)?.[1]
    expect(did).toBeTruthy()
    expect(set).toMatch(/HttpOnly/i)
    const { session } = await r.json()
    expect(verifySession(session, T, 'u1', hashDevice(did!)).ok).toBe(true)
    expect(verifySession(session, T, 'u2', hashDevice(did!)).ok).toBe(false)
    expect(verifySession(session, T, 'u1', hashDevice('other-device')).ok).toBe(false)
  })
  it('기기 쿠키가 이미 있으면 다시 내리지 않는다', async () => {
    const r = await POST(req({ track_id: T }, `${DEVICE_COOKIE}=44444444-4444-4444-8444-444444444444`))
    expect(r.headers.get('set-cookie')).toBeNull()
    expect((await r.json()).session).toBeTruthy()
  })
})
