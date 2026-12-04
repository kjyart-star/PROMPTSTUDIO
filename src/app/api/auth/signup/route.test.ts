import { describe, it, expect, vi, beforeEach } from 'vitest'

const signUp = vi.fn(async () => ({ data: { session: null, user: { id: 'u9', identities: [{}] } }, error: null }))
const getUserById = vi.fn(async () => ({ data: { user: { id: 'u9', app_metadata: {} } }, error: null }))
const updateUserById = vi.fn(async () => ({ error: null }))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ auth: { admin: { getUserById, updateUserById } } }),
}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { signUp } }) }))
import { POST } from './route'

const year = new Date().getFullYear()
const post = (body: Record<string, unknown>) =>
  POST(new Request('https://cookieplay.app/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ email: 'a@b.co', password: 'Abcdefghij12!', next: '/', ...body }),
  }))

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://x.supabase.co'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key'
  signUp.mockClear(); updateUserById.mockClear()
})

describe('가입 서버 검사', () => {
  it('만 13세 값을 직접 보내면 400 이고 계정을 만들지 않는다', async () => {
    const res = await post({ birthDate: `${year - 13}-01-01`, termsAgreed: true })
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe('만 14세 미만은 가입할 수 없어요.')
    expect(signUp).not.toHaveBeenCalled()
  })

  it('생년월일 누락·미래 날짜·약관 미동의도 400', async () => {
    expect((await post({ termsAgreed: true })).status).toBe(400)
    expect((await post({ birthDate: `${year + 1}-01-01`, termsAgreed: true })).status).toBe(400)
    expect((await post({ birthDate: `${year - 20}-01-01`, termsAgreed: false })).status).toBe(400)
    expect(signUp).not.toHaveBeenCalled()
  })

  it('통과하면 서버 전용 저장소(app_metadata)에 쓰고 user_metadata 로는 보내지 않는다', async () => {
    const res = await post({ birthDate: `${year - 20}-01-01`, termsAgreed: true })
    expect(res.status).toBe(200)
    const arg = signUp.mock.calls[0][0] as any
    expect(arg.options.data).toBeUndefined()
    const saved = (updateUserById.mock.calls[0] as any)[1].app_metadata.legal_profile
    expect(saved).toMatchObject({ birth_date: `${year - 20}-01-01`, terms_version: '2026-12-04', marketing_opt_in: false })
    expect(typeof saved.terms_agreed_at).toBe('string')
  })

  it('이미 있는 이메일(identities 비어 있음)이면 남의 계정에 쓰지 않는다', async () => {
    signUp.mockResolvedValueOnce({ data: { session: null, user: { id: 'u9', identities: [] } }, error: null } as any)
    await post({ birthDate: `${year - 20}-01-01`, termsAgreed: true })
    expect(updateUserById).not.toHaveBeenCalled()
  })
})
