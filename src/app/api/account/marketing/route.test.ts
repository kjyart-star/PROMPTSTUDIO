import { describe, it, expect, vi, beforeEach } from 'vitest'

let user: any = null
let meta: Record<string, any> = {}
const updateUserById = vi.fn(async (_id: string, a: any) => { meta = { ...meta, ...a.app_metadata }; return { error: null } })
const getUserById = vi.fn(async () => ({ data: { user: { id: 'u1', app_metadata: meta } }, error: null }))
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ auth: { admin: { getUserById, updateUserById } } }) }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user } }) } }) }))
import { GET, POST } from './route'

const post = (b: unknown) => POST(new Request('https://x/api/account/marketing', { method: 'POST', body: JSON.stringify(b) }))

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://x.supabase.co'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'k'
  meta = { legal_profile: { birth_date: '1990-01-01' } }
  user = { id: 'u1', app_metadata: meta }
  updateUserById.mockClear()
})

describe('마케팅 수신 동의 토글', () => {
  it('비로그인은 401', async () => {
    user = null
    expect((await GET()).status).toBe(401)
    expect((await post({ optIn: true })).status).toBe(401)
  })
  it('기본은 꺼짐', async () => {
    expect(await (await GET()).json()).toEqual({ optIn: false })
  })
  it('켜면 저장되고 기존 생년월일 값은 그대로', async () => {
    const res = await post({ optIn: true })
    expect(res.status).toBe(200)
    const lp = (updateUserById.mock.calls[0] as any)[1].app_metadata.legal_profile
    expect(lp).toMatchObject({ birth_date: '1990-01-01', marketing_opt_in: true })
    expect(typeof lp.marketing_opt_in_at).toBe('string')
  })
  it('불리언이 아니면 400', async () => {
    expect((await post({ optIn: 'yes' })).status).toBe(400)
  })
})
