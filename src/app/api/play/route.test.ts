import { describe, it, expect, vi, beforeEach } from 'vitest'
const inserts: any[] = []
const logInserts: any[] = []
let songRow: any = null
let counts = { today: 0, hour: 0 }
let deviceRows: any[] = []
let overlapCount = 0
let sessionDup = 0
// select 체인(.eq/.gte/.neq/.limit …)을 끝까지 받아 주는 목: 곡 조회는 maybeSingle, 개수 조회는 count, 기기 조회는 data
const chain = (t: string, head: boolean): any => {
  const state: any = { gteVals: [] }
  const c: any = new Proxy({}, { get: (_o, k: string) => {
    if (k === 'maybeSingle') return async () => ({ data: songRow })
    if (k === 'then') {
      return (res: any) => {
        if (head) {
          if (state.sess) return res({ count: sessionDup, data: null })
          if (state.overlap) return res({ count: overlapCount, data: null })
          return res({ count: state.gteVals.length && state.lastGte === 'hour' ? counts.hour : counts.today, data: null })
        }
        return res({ data: deviceRows })
      }
    }
    return (...a: any[]) => { if (k === 'gt') state.overlap = true; if (k === 'eq' && a[0] === 'session_start') state.sess = true; if (k === 'gte') state.lastGte = Date.now() - new Date(a[1]).getTime() < 7_200_000 ? 'hour' : 'day'; if (k === 'gte') state.gteVals.push(a[1]); return c }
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
import { DEVICE_COOKIE, hashDevice, signSession } from '@/lib/monetization/playSession'
import crypto from 'crypto'
const T = '33333333-3333-4333-8333-333333333333'
const DID = '44444444-4444-4444-8444-444444444444'
const req = (b: any, ip = '9.9.9.9', cookie = `${DEVICE_COOKIE}=${DID}`) => new Request('https://x.test/api/play', { method: 'POST', body: JSON.stringify(b), headers: { 'x-forwarded-for': ip, cookie } })
const ipHash = (ip: string) => crypto.createHash('sha256').update(ip + 'suno-music-salt').digest('hex').substring(0, 16)
/** 서버가 발급한 세션 표(시작 시각은 몇 초 전으로) */
const sess = (secAgo = 60, ip = '9.9.9.9', device = DID) => signSession(T, `ip:${ipHash(ip)}`, hashDevice(device), Date.now() - secAgo * 1000)!
beforeEach(() => { songRow = { user_id: 'owner-1', is_published: true, form: { duration_sec: 100 } }; counts = { today: 0, hour: 0 }; deviceRows = []; overlapCount = 0; sessionDup = 0; inserts.length = 0; logInserts.length = 0; resetBuckets(); process.env.SUPABASE_SERVICE_ROLE_KEY = 'svc'; process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://x.supabase.co' })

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
    const r = await POST(req({ track_id: T, duration_played: 55, qualify: true, session: sess(55) }))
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
    await POST(req({ track_id: T, duration_played: 35, qualify: true, session: sess(35) }))
    expect(logInserts.length).toBe(0)
  })
  it('비공개 곡은 유효 재생이 아니다', async () => {
    songRow = { user_id: 'owner-1', is_published: false, form: { duration_sec: 100 } }
    await POST(req({ track_id: T, duration_played: 60, qualify: true, session: sess(60) }))
    expect(logInserts.length).toBe(0)
  })
  it('1시간 안에 같은 곡을 또 유효 재생하면 의심 표시를 남기고 유효로 세지 않는다', async () => {
    counts = { today: 1, hour: 1 }
    await POST(req({ track_id: T, duration_played: 60, qualify: true, session: sess(60) }))
    expect(logInserts[0].v.valid).toBe(false)
    expect(logInserts[0].v.suspect).toBe('repeat')
  })
  it('세션 표가 없으면 유효 재생이 아니다(기록 없음)', async () => {
    await POST(req({ track_id: T, duration_played: 60, qualify: true }))
    expect(logInserts.length).toBe(0)
  })
  it('위조·남의 곡 세션 표는 거절', async () => {
    await POST(req({ track_id: T, duration_played: 60, qualify: true, session: sess(60).replace(/.$/, (c) => (c === '0' ? '1' : '0')) }))
    expect(logInserts.length).toBe(0)
    const other = signSession('55555555-5555-4555-8555-555555555555', `ip:${ipHash('9.9.9.9')}`, hashDevice(DID))!
    await POST(req({ track_id: T, duration_played: 60, qualify: true, session: other }, '9.9.9.8'))
    expect(logInserts.length).toBe(0)
  })
  it('서버 시계로 필요한 시간이 안 지났으면(숫자만 보낸 봇) 의심 표시 fast', async () => {
    await POST(req({ track_id: T, duration_played: 60, qualify: true, session: sess(5) }))
    expect(logInserts[0].v).toMatchObject({ valid: false, suspect: 'fast' })
  })
  it('같은 세션 표를 다시 쓰면 무효(overlap)', async () => {
    sessionDup = 1
    await POST(req({ track_id: T, duration_played: 60, qualify: true, session: sess(60) }))
    expect(logInserts[0].v).toMatchObject({ valid: false, suspect: 'overlap' })
  })
  it('다른 곡을 동시에 듣는 구간이 겹치면 무효(overlap)', async () => {
    overlapCount = 1
    await POST(req({ track_id: T, duration_played: 60, qualify: true, session: sess(60) }))
    expect(logInserts[0].v).toMatchObject({ valid: false, suspect: 'overlap' })
  })
  it('유효 재생 기록에 기기 해시와 세션 시작이 담긴다', async () => {
    await POST(req({ track_id: T, duration_played: 60, qualify: true, session: sess(60) }))
    expect(logInserts[0].v.device_hash).toBe(hashDevice(DID))
    expect(logInserts[0].v.session_start).toMatch(/^\d{4}-/)
  })
  it('같은 곡 30초 일반 기록은 짧은 곡이어도 유효가 아니다', async () => {
    songRow = { user_id: 'owner-1', is_published: true, form: { duration_sec: 40 } }
    await POST(req({ track_id: T, duration_played: 31 }))
    expect(logInserts[0].v.valid).toBe(false)
  })
})
