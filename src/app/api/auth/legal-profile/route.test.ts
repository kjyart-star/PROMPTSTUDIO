import { describe, it, expect, vi, beforeEach } from 'vitest'

let user: any = null
// 서버 전용 저장소(Supabase app_metadata) 흉내
let stored: Record<string, any> = {}
const updateUserById = vi.fn(async (_id: string, attrs: any) => {
  stored = { ...stored, ...attrs.app_metadata }
  return { error: null }
})
const getUserById = vi.fn(async () => ({ data: { user: { id: 'u1', app_metadata: stored } }, error: null }))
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
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://x.supabase.co'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key'
  process.env.NEXT_PUBLIC_LEGAL_BIRTHDATE_REQUIRED = 'true'
  stored = {}
  user = { id: 'u1', app_metadata: {}, user_metadata: {} }
  updateUser.mockClear(); signOut.mockClear(); updateUserById.mockClear(); lockRows.clear()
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
    expect(updateUserById).not.toHaveBeenCalled()
  })
  it('서버에 이미 저장된 값은 바꾸지 않고 거부', async () => {
    user = { id: 'u1', app_metadata: { legal_profile: { birth_date: '1990-01-01' } }, user_metadata: {} }
    expect((await post({ birthDate: `${year - 20}-01-01`, termsAgreed: true })).status).toBe(409)
    expect(updateUserById).not.toHaveBeenCalled()
  })
  it('사용자가 브라우저에서 고친 user_metadata 로는 연령을 바꿀 수 없다(13세 값은 이전 시도에서 차단)', async () => {
    user = { id: 'u1', app_metadata: {}, user_metadata: { birth_date: `${year - 10}-01-01` } }
    const res = await post({ birthDate: `${year - 20}-01-01`, termsAgreed: true })
    expect(res.status).toBe(403)
    expect(updateUserById).not.toHaveBeenCalled()
  })
  it('정상 값이면 app_metadata 에만 저장하고 user_metadata 는 쓰지 않는다', async () => {
    const res = await post({ birthDate: `${year - 20}-01-01`, termsAgreed: true, marketingOptIn: true })
    expect(res.status).toBe(200)
    expect((updateUserById.mock.calls[0] as any)[1].app_metadata.legal_profile).toMatchObject({ birth_date: `${year - 20}-01-01`, marketing_opt_in: true })
    expect(updateUser).not.toHaveBeenCalled()
  })
  it('두 번째 저장은 거부(한 번 저장되면 변경 불가)', async () => {
    await post({ birthDate: `${year - 20}-01-01`, termsAgreed: true })
    user = { id: 'u1', app_metadata: stored, user_metadata: {} }
    expect((await post({ birthDate: `${year - 30}-01-01`, termsAgreed: true })).status).toBe(409)
  })
  it('예전 user_metadata 값(성인)은 서버로 옮겨지고 그 값은 그대로 유지', async () => {
    user = { id: 'u1', app_metadata: {}, user_metadata: { birth_date: `${year - 30}-05-05` } }
    const res = await post({ birthDate: `${year - 20}-01-01`, termsAgreed: true })
    expect(res.status).toBe(409)
    expect((updateUserById.mock.calls[0] as any)[1].app_metadata.legal_profile.birth_date).toBe(`${year - 30}-05-05`)
  })
})

describe('스위치 꺼짐(기본)', () => {
  it('404 — 묻지도 저장하지도 않는다', async () => {
    process.env.NEXT_PUBLIC_LEGAL_BIRTHDATE_REQUIRED = 'false'
    expect((await post({ birthDate: `${year - 20}-01-01`, termsAgreed: true })).status).toBe(404)
    expect(updateUserById).not.toHaveBeenCalled()
  })
})

describe('동시 요청 경쟁', () => {
  it('같은 계정에 두 요청이 동시에 와도 한 번만 저장된다', async () => {
    const [a, b] = await Promise.all([
      post({ birthDate: `${year - 20}-01-01`, termsAgreed: true }),
      post({ birthDate: `${year - 30}-02-02`, termsAgreed: true }),
    ])
    expect([a.status, b.status].sort()).toEqual([200, 409])
    expect(updateUserById).toHaveBeenCalledTimes(1)
  })
})
