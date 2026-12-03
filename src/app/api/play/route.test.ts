import { describe, it, expect, vi, beforeEach } from 'vitest'
const inserts: any[] = []
const logInserts: any[] = []
let songRow: any = null
let counts = { today: 0, hour: 0 }
let deviceRows: any[] = []
// select 체인(.eq/.gte/.neq/.limit …)을 끝까지 받아 주는 목: 곡 조회는 maybeSingle, 개수 조회는 count, 기기 조회는 data
const chain = (t: string, head: boolean): any => {
  const state: any = { gteVals: [] }
  const c: any = new Proxy({}, { get: (_o, k: string) => {
    if (k === 'maybeSingle') return async () => ({ data: songRow })
    if (k === 'then') {
      return (res: any) => {
        if (head) return res({ count: state.gteVals.length && state.lastGte === 'hour' ? counts.hour : counts.today, data: null })
        return res({ data: deviceRows })
      }
    }
    return (...a: any[]) => { if (k === 'gte') state.lastGte = Date.now() - new Date(a[1]).getTime() < 7_200_000 ? 'hour' : 'day'; if (k === 'gte') state.gteVals.push(a[1]); return c }
  } })
  return c
}
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ from: (t: string) => ({
    insert: async (v: any) => { logInserts.push({ t, v }); return { error: null } },
    select: (_c: string, o?: any) => chain(t, !!o?.head),
  }) }),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: null } }) },
    from: (t: string) => ({
      insert: async (v: any) => { inserts.push(v); return { error: null } },
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }),
    }),
  }),
}))
import { POST } from './route'
import { resetBuckets } from '@/lib/rateLimit'
const T = '33333333-3333-4333-8333-333333333333'
const req = (b: any, ip = '9.9.9.9') => new Request('https://x.test/api/play', { method: 'POST', body: JSON.stringify(b), headers: { 'x-forwarded-for': ip } })
beforeEach(() => { songRow = { user_id: 'owner-1', is_published: true, form: { duration_sec: 100 } }; counts = { today: 0, hour: 0 }; deviceRows = []; inserts.length = 0; logInserts.length = 0; resetBuckets(); process.env.SUPABASE_SERVICE_ROLE_KEY = 'svc'; process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://x.supabase.co' })

describe('POST /api/play', () => {
  it('잘못된 곡 id·시간은 400', async () => {
    expect((await POST(req({ track_id: 'x', duration_played: 5 }))).status).toBe(400)
    expect((await POST(req({ track_id: T, duration_played: -1 }))).status).toBe(400)
    expect((await POST(req({ track_id: T, duration_played: 999999 }))).status).toBe(400)
  })
  it('같은 IP·같은 곡은 1분에 3번까지만 기록', async () => {
    for (let i = 0; i < 6; i++) expect((await POST(req({ track_id: T, duration_played: 30 }))).status).toBe(200)
    expect(inserts.length).toBe(3)
  })
  it('다른 IP 는 따로 센다', async () => {
    await POST(req({ track_id: T, duration_played: 30 }, '1.1.1.1'))
    await POST(req({ track_id: T, duration_played: 30 }, '2.2.2.2'))
    expect(inserts.length).toBe(2)
  })
  it('30초 이상 재생은 기간별 차트 기록(song_play_log)에 비로그인은 IP 해시로 남긴다', async () => {
    await POST(req({ track_id: T, duration_played: 45 }))
    expect(logInserts.length).toBe(1)
    expect(logInserts[0].t).toBe('song_play_log')
    expect(logInserts[0].v.song_id).toBe(T)
    expect(logInserts[0].v.listener).toMatch(/^ip:[0-9a-f]{16}$/)
  })
  it('30초 미만이면 차트 기록을 남기지 않는다', async () => {
    await POST(req({ track_id: T, duration_played: 10 }))
    expect(logInserts.length).toBe(0)
  })
  it('곡 길이의 절반을 들은 확인 호출은 유효 재생으로 기록하고 재생 수는 올리지 않는다', async () => {
    const r = await POST(req({ track_id: T, duration_played: 55, qualify: true }))
    expect(r.status).toBe(200)
    expect(inserts.length).toBe(0)
    expect(logInserts[0].v.valid).toBe(true)
    expect(logInserts[0].v.suspect).toBeNull()
  })
  it('절반보다 적게 들은 곡은 30초 기록은 남지만 유효 재생이 아니다', async () => {
    await POST(req({ track_id: T, duration_played: 35 }))
    expect(logInserts[0].v.valid).toBe(false)
  })
  it('유효 확인이 안 되면 기록을 남기지 않는다', async () => {
    await POST(req({ track_id: T, duration_played: 35, qualify: true }))
    expect(logInserts.length).toBe(0)
  })
  it('비공개 곡은 유효 재생이 아니다', async () => {
    songRow = { user_id: 'owner-1', is_published: false, form: { duration_sec: 100 } }
    await POST(req({ track_id: T, duration_played: 60, qualify: true }))
    expect(logInserts.length).toBe(0)
  })
  it('1시간 안에 같은 곡을 또 유효 재생하면 의심 표시를 남기고 유효로 세지 않는다', async () => {
    counts = { today: 1, hour: 1 }
    await POST(req({ track_id: T, duration_played: 60, qualify: true }))
    expect(logInserts[0].v.valid).toBe(false)
    expect(logInserts[0].v.suspect).toBe('repeat')
  })
})
