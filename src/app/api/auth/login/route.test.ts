import { describe, it, expect, vi, beforeEach } from 'vitest'

let result: any
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { signInWithPassword: async () => result, signOut: async () => ({}) } }) }))
vi.mock('@/lib/legal/serverProfile', () => ({ resolveLegalState: async () => 'ok' }))
import { POST } from './route'
import { resetBuckets } from '@/lib/rateLimit'

const post = (email = 'a@b.co', ip = '1.1.1.1') =>
  POST(new Request('https://x.test/api/auth/login', { method: 'POST', headers: { 'x-forwarded-for': ip }, body: JSON.stringify({ email, password: 'pw' }) }))

beforeEach(() => { resetBuckets(); result = { data: { user: { id: 'u1', email: 'a@b.co', app_metadata: { secret: 1 }, identities: [{}], phone: '010' } }, error: null } })

describe('로그인 응답·제한', () => {
  it('user 는 id·이메일만 내보낸다', async () => {
    const body = await (await post()).json()
    expect(body.user).toEqual({ id: 'u1', email: 'a@b.co' })
  })
  it('같은 이메일로 8번 실패하면 429(성공은 세지 않는다)', async () => {
    for (let i = 0; i < 20; i++) expect((await post('ok@b.co')).status).toBe(200)
    result = { data: { user: null }, error: { message: 'Invalid login credentials' } }
    for (let i = 0; i < 8; i++) expect((await post('x@b.co', `2.2.2.${i}`)).status).toBe(400)
    expect((await post('x@b.co', '9.9.9.9')).status).toBe(429)
  })
})
