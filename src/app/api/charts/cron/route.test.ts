import { describe, it, expect, vi, beforeEach } from 'vitest'

let user: any = null
let isAdmin = false
let second = false
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user } }) },
    from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: { is_admin: isAdmin } }) }) }) }),
  }),
}))
vi.mock('@/lib/auth/adminSecond', async () => {
  const actual = await vi.importActual<any>('@/lib/auth/adminSecond')
  return { ...actual, hasAdminSecondFactor: async () => second }
})
vi.mock('@/lib/charts/aggregate', () => ({ aggregateCharts: async () => ({ method: 'test' }) }))

import { GET } from './route'

const call = (headers: Record<string, string> = {}) => GET(new Request('http://x/api/charts/cron?period_type=daily', { headers }))

beforeEach(() => { user = null; isAdmin = false; second = false; process.env.CRON_SECRET = 'sec-123' })

describe('차트 크론 인증', () => {
  it('로그인 안 했고 비밀도 없으면 401', async () => { expect((await call()).status).toBe(401) })
  it('올바른 크론 비밀이면 통과, 틀리면 401', async () => {
    expect((await call({ 'x-cron-auth': 'sec-123' })).status).toBe(200)
    expect((await call({ 'x-cron-auth': 'sec-124' })).status).toBe(401)
    delete process.env.CRON_SECRET
    expect((await call({ 'x-cron-auth': 'undefined' })).status).toBe(401)
  })
  it('관리자라도 2차 인증이 없으면 401, 있으면 통과', async () => {
    user = { id: 'a' }; isAdmin = true
    expect((await call()).status).toBe(401)
    second = true
    expect((await call()).status).toBe(200)
  })
})
