import { describe, it, expect, vi, beforeEach } from 'vitest'

const signUp = vi.fn(async () => ({ data: { session: null }, error: null }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { signUp } }) }))
import { POST } from './route'

const year = new Date().getFullYear()
const post = (body: Record<string, unknown>) =>
  POST(new Request('https://cookieplay.app/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ email: 'a@b.co', password: 'Abcdefghij12!', next: '/', ...body }),
  }))

beforeEach(() => signUp.mockClear())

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

  it('통과하면 user_metadata 로 넘긴다(선택 동의는 기본 false)', async () => {
    const res = await post({ birthDate: `${year - 20}-01-01`, termsAgreed: true })
    expect(res.status).toBe(200)
    const arg = signUp.mock.calls[0][0] as any
    expect(arg.options.data).toMatchObject({
      birth_date: `${year - 20}-01-01`,
      terms_version: '2026-12-04',
      marketing_opt_in: false,
    })
    expect(typeof arg.options.data.terms_agreed_at).toBe('string')
  })
})
