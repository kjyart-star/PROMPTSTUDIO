import { describe, it, expect, vi, beforeEach } from 'vitest'

let user: any = null
const getUser = vi.fn(async () => ({ data: { user } }))
const updateUser = vi.fn(async () => ({ error: null }))
const signOut = vi.fn(async () => ({ error: null }))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser, updateUser, signOut } }),
}))
import { POST } from './route'

const year = new Date().getFullYear()
const post = (body: Record<string, unknown>) =>
  POST(new Request('https://cookieplay.app/api/auth/legal-profile', { method: 'POST', body: JSON.stringify(body) }))

beforeEach(() => {
  user = { id: 'u1', user_metadata: {} }
  updateUser.mockClear(); signOut.mockClear()
})

describe('legal-profile', () => {
  it('세션이 없으면 401', async () => {
    user = null
    expect((await post({ birthDate: `${year - 20}-01-01`, termsAgreed: true })).status).toBe(401)
  })
  it('만 14세 미만이면 403, 로그아웃, 저장 안 함', async () => {
    const res = await post({ birthDate: `${year - 10}-01-01`, termsAgreed: true })
    expect(res.status).toBe(403)
    expect((await res.json()).error).toBe('만 14세 미만은 가입할 수 없어요.')
    expect(signOut).toHaveBeenCalled()
    expect(updateUser).not.toHaveBeenCalled()
  })
  it('이미 생년월일이 있으면 덮어쓰지 않고 거부', async () => {
    user = { id: 'u1', user_metadata: { birth_date: '1990-01-01' } }
    expect((await post({ birthDate: `${year - 20}-01-01`, termsAgreed: true })).status).toBe(409)
    expect(updateUser).not.toHaveBeenCalled()
  })
  it('정상 값이면 updateUser 로 저장', async () => {
    const res = await post({ birthDate: `${year - 20}-01-01`, termsAgreed: true, marketingOptIn: true })
    expect(res.status).toBe(200)
    expect((updateUser.mock.calls[0][0] as any).data).toMatchObject({ birth_date: `${year - 20}-01-01`, marketing_opt_in: true })
  })
})
