import { describe, it, expect, vi, beforeEach } from 'vitest'

const signUp = vi.fn(async () => ({ data: { session: null, user: { id: 'u9', identities: [{}] } }, error: null }))
const getUserById = vi.fn(async () => ({ data: { user: { id: 'u9', app_metadata: {} } }, error: null }))
const updateUserById = vi.fn(async () => ({ error: null }))
const lockRows = new Set<string>()
const lockFrom = () => ({
  insert: async (r: { user_id: string }) => {
    if (lockRows.has(r.user_id)) return { error: { code: '23505' } }
    lockRows.add(r.user_id); return { error: null }
  },
  select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { created_at: new Date().toISOString() } }) }) }),
  delete: () => ({ eq: async (_c: string, id: string) => { lockRows.delete(id); return { error: null } } }),
})
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ auth: { admin: { getUserById, updateUserById } }, from: lockFrom }),
}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { signUp } }) }))
import { POST } from './route'
import { resetBuckets } from '@/lib/rateLimit'

const year = new Date().getFullYear()
const post = (body: Record<string, unknown>) =>
  POST(new Request('https://cookieplay.app/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ email: 'a@b.co', password: 'Abcdefghij12!', next: '/', ...body }),
  }))

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://x.supabase.co'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key'
  process.env.NEXT_PUBLIC_LEGAL_BIRTHDATE_REQUIRED = 'true'
  signUp.mockClear(); updateUserById.mockClear(); lockRows.clear(); resetBuckets()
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
    const arg = (signUp.mock.calls[0] as any)[0]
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

describe('스위치 꺼짐(기본)', () => {
  it('생년월일·약관 없이도 가입되고 서버 저장은 하지 않는다', async () => {
    process.env.NEXT_PUBLIC_LEGAL_BIRTHDATE_REQUIRED = 'false'
    const res = await post({})
    expect(res.status).toBe(200)
    expect(signUp).toHaveBeenCalledTimes(1)
    expect(updateUserById).not.toHaveBeenCalled()
  })
})

describe('가입 도배 방지', () => {
  it('같은 IP 로 1시간에 10번이 넘으면 429', async () => {
    for (let i = 0; i < 10; i++) expect((await post({ birthDate: `${year - 20}-01-01`, termsAgreed: true })).status).not.toBe(429)
    expect((await post({ birthDate: `${year - 20}-01-01`, termsAgreed: true })).status).toBe(429)
  })
})
