import { describe, it, expect, vi, beforeEach } from 'vitest'

// 로그인 상태·관리자 여부·DB 응답을 테스트마다 바꾼다
let USER: { id: string } | null = null
let IS_ADMIN = false
let ROWS: Record<string, any> = {}
const tableApi = (t: string) => {
  const c: any = new Proxy({}, { get: (_o, k: string) => {
    if (k === 'maybeSingle' || k === 'single') return async () => ({ data: t === 'profiles' ? { is_admin: IS_ADMIN, is_banned: false } : ROWS[t] ?? null })
    if (k === 'then') return (res: any) => res({ data: ROWS[`${t}[]`] ?? [], count: 0, error: null })
    return () => c
  } })
  return c
}
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: USER } }) }, from: tableApi, rpc: async () => ({ data: [] }) }),
}))
vi.mock('@/lib/auth/adminSecond', () => ({ hasAdminSecondFactor: async () => true }))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: tableApi,
    rpc: async () => ({ data: [] }),
    storage: { from: () => ({ createSignedUploadUrl: async () => ({ data: { token: 't' }, error: null }), download: async () => ({ error: { message: 'x' } }) }) },
  }),
}))

import { POST as prepare } from './upload/prepare/route'
import { POST as commit } from './upload/commit/route'
import { POST as appeal } from './upload/appeal/route'
import { GET as stats } from './stats/route'
import { GET as statements } from './statements/route'
import { GET as uploads } from './uploads/route'
import { POST as report } from '../songs/report/route'
import { GET as wlGet, POST as wlPost } from '../membership/waitlist/route'
import { GET as admSettingsGet, PUT as admSettingsPut } from '../admin/monetization/settings/route'
import { GET as admOverview } from '../admin/monetization/overview/route'
import { POST as rightsNotice } from '../rights/notice/route'
import { GET as holdsGet } from './holds/route'
import { POST as holdAppeal } from './holds/appeal/route'
import { POST as rightsCounter } from './rights/counter/route'
import { GET as admRightsGet, POST as admRightsPost } from '../admin/monetization/rights/route'
import { POST as admSanction } from '../admin/monetization/sanction/route'
import { GET as admCleanGet, POST as admCleanPost } from '../admin/monetization/cleanup/route'
import { POST as admReview } from '../admin/monetization/review/route'
import { GET as admRunsGet, POST as admRunPost } from '../admin/monetization/settlement/route'
import { resetBuckets } from '@/lib/rateLimit'

process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key'

const SHA = 'b'.repeat(64)
const req = (body: any = {}) => new Request('https://x.test/api', { method: 'POST', body: JSON.stringify(body) })
const get = () => new Request('https://x.test/api/x')

beforeEach(() => {
  USER = null; IS_ADMIN = false; ROWS = {}; resetBuckets()
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'svc'; process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://x.supabase.co'
})

describe('비로그인은 401', () => {
  it.each([
    ['prepare', () => prepare(req({}))], ['rights counter', () => rightsCounter(req({}))], ['holds', () => holdsGet()], ['hold appeal', () => holdAppeal(req({}))], ['commit', () => commit(req({}))], ['appeal', () => appeal(req({}))],
    ['stats', () => stats(get())], ['statements', () => statements()], ['uploads', () => uploads()],
    ['report', () => report(req({}))], ['waitlist GET', () => wlGet()], ['waitlist POST', () => wlPost(req({ kind: 'creator' }))],
  ])('%s', async (_n, call) => { expect((await call()).status).toBe(401) })
})

describe('관리자 전용은 비로그인·일반 사용자 모두 403', () => {
  const calls: [string, () => Promise<Response>][] = [
    ['settings GET', () => admSettingsGet()], ['settings PUT', () => admSettingsPut(req({ eventActive: false }))],
    ['overview', () => admOverview()], ['review', () => admReview(req({ songId: 'x', action: 'approve' }))],
    ['rights GET', () => admRightsGet()], ['rights POST', () => admRightsPost(req({ noticeId: 1, action: 'restore' }))], ['sanction', () => admSanction(req({ userId: 'x', level: 1, reason: 'zz' }))],
    ['finalize', () => admRunPost(req({ action: 'finalize', runId: 1 }))], ['resolve hold', () => admRunPost(req({ action: 'resolve_hold', holdId: 1, decision: 'release' }))],
    ['cleanup GET', () => admCleanGet()], ['cleanup POST', () => admCleanPost(req({ reviewId: 1 }))],
    ['runs GET', () => admRunsGet()], ['run POST', () => admRunPost(req({ month: '2026-12' }))],
  ]
  it.each(calls)('비로그인 %s', async (_n, call) => { expect((await call()).status).toBe(403) })
  it.each(calls)('일반 사용자 %s', async (_n, call) => { USER = { id: 'u1' }; expect((await call()).status).toBe(403) })
})

describe('업로드 입력 검증', () => {
  beforeEach(() => { USER = { id: 'u1' } })
  it('mp3·wav 가 아니면 400', async () => {
    expect((await prepare(req({ ext: 'exe', size: 1000, sha256: SHA }))).status).toBe(400)
  })
  it('용량 초과 400, 확인값 없으면 400', async () => {
    expect((await prepare(req({ ext: 'mp3', size: 80 * 1024 * 1024, sha256: SHA }))).status).toBe(400)
    expect((await prepare(req({ ext: 'mp3', size: 1000, sha256: 'x' }))).status).toBe(400)
  })
  it('같은 파일(해시)이 이미 있으면 409', async () => {
    ROWS.creator_uploads = { song_id: 's1' }
    expect((await prepare(req({ ext: 'mp3', size: 1000, sha256: SHA }))).status).toBe(409)
  })
  it('정상이면 본인 경로로 주소 발급', async () => {
    const r = await prepare(req({ ext: 'mp3', size: 1000, sha256: SHA }))
    expect(r.status).toBe(200)
    const j = await r.json()
    expect(j.path).toMatch(/^uploads\/u1\/upload-[0-9a-f-]+\.mp3$/)
    expect(j.uploadUrl).toContain('cookiemusic-cdn.kjyart.workers.dev/uploads/u1/')
    expect(j.uploadUrl).toMatch(/\?t=\d+\.[0-9a-f]{64}$/)
  })
  it('남의 경로·엉뚱한 경로로는 심사를 못 건다(400)', async () => {
    expect((await commit(req({ path: 'audio/other/upload-1.mp3' }))).status).toBe(400)
    expect((await commit(req({ path: 'audio/u1/../other/upload-1.mp3' }))).status).toBe(400)
    expect((await commit(req({ path: 'uploads/other/upload-1.mp3' }))).status).toBe(400)
  })
  it('남의 심사 기록에는 이의 제기 불가(404)', async () => {
    ROWS.upload_reviews = null
    expect((await appeal(req({ reviewId: 5 }))).status).toBe(404)
  })
  it('이미 이의 제기한 기록은 409', async () => {
    ROWS.upload_reviews = { id: 5, user_id: 'u1', verdict: 'reject', appealed: true }
    expect((await appeal(req({ reviewId: 5 }))).status).toBe(409)
  })
})

describe('신고·사전 신청 검증', () => {
  beforeEach(() => { USER = { id: 'u1' } })
  it('잘못된 사유 400', async () => {
    expect((await report(req({ songId: '11111111-1111-4111-8111-111111111111', reason: 'zzz' }))).status).toBe(400)
  })
  it('내 곡은 신고 불가', async () => {
    ROWS.song_history = { id: 's', user_id: 'u1', is_published: true, form: {} }
    expect((await report(req({ songId: '11111111-1111-4111-8111-111111111111', reason: 'abuse' }))).status).toBe(400)
  })
  it('공개되지 않은 곡은 신고 불가(404)', async () => {
    ROWS.song_history = { id: 's', user_id: 'u2', is_published: false, form: {} }
    expect((await report(req({ songId: '11111111-1111-4111-8111-111111111111', reason: 'abuse' }))).status).toBe(404)
  })
  it('사전 신청 kind 검증', async () => {
    expect((await wlPost(req({ kind: 'vip' }))).status).toBe(400)
    expect((await wlPost(req({ kind: 'creator' }))).status).toBe(200)
  })
})

describe('관리자 입력 검증', () => {
  beforeEach(() => { USER = { id: 'a1' }; IS_ADMIN = true })
  it('잘못된 설정값은 400', async () => {
    expect((await admSettingsPut(req({ settlement: { revenueShareRate: 3 } }))).status).toBe(400)
  })
  it('잘못된 월은 400', async () => {
    expect((await admRunPost(req({ month: '2026-13' }))).status).toBe(400)
  })
  it('review 인자가 없으면 400', async () => {
    expect((await admReview(req({ songId: 'x' }))).status).toBe(400)
  })
})

describe('권리자 통지(로그인 없이 접수)', () => {
  it('양식이 비면 400, 한도를 넘으면 429', async () => {
    expect((await rightsNotice(req({}))).status).toBe(400)
    const good = { claimantName: '홍길동', claimantContact: 'a@b.com', targetUrl: 'https://cookieplay.app/music/tracks/11111111-1111-4111-8111-111111111111', basis: '제가 만든 곡입니다', description: '허락 없이 올라와 있어요', declaration: true }
    let last = 0
    for (let i = 0; i < 7; i++) last = (await rightsNotice(new Request('https://x.test/api', { method: 'POST', body: JSON.stringify(good), headers: { 'x-forwarded-for': '7.7.7.7' } }))).status
    expect(last).toBe(429)
  })
  it('남의 통지에는 재개 요구 불가(404)', async () => {
    USER = { id: 'u1' }; ROWS.rights_notices = null
    expect((await rightsCounter(req({ noticeId: 3, statement: '제가 만든 곡이고 증빙이 있습니다' }))).status).toBe(404)
  })
  it('소명이 짧으면 400, 이미 처리된 통지면 409', async () => {
    USER = { id: 'u1' }
    expect((await rightsCounter(req({ noticeId: 3, statement: '짧음' }))).status).toBe(400)
    ROWS.rights_notices = { id: 3, owner_id: 'u1', status: 'counter' }
    expect((await rightsCounter(req({ noticeId: 3, statement: '제가 만든 곡이고 증빙이 있습니다' }))).status).toBe(409)
  })
})

describe('정산 보류 소명', () => {
  beforeEach(() => { USER = { id: 'u1' } })
  it('내용이 짧으면 400, 남의 보류는 404, 이미 소명했으면 409, 기한이 지나면 410', async () => {
    expect((await holdAppeal(req({ holdId: 1, text: '짧음' }))).status).toBe(400)
    ROWS.settlement_holds = null
    expect((await holdAppeal(req({ holdId: 1, text: '정상적으로 들은 재생입니다. 친구들과 함께 들었어요.' }))).status).toBe(404)
    ROWS.settlement_holds = { id: 1, creator_id: 'u1', status: 'appealed', appeal_due: null }
    expect((await holdAppeal(req({ holdId: 1, text: '정상적으로 들은 재생입니다. 친구들과 함께 들었어요.' }))).status).toBe(409)
    ROWS.settlement_holds = { id: 1, creator_id: 'u1', status: 'hold', appeal_due: '2020-01-01T00:00:00Z' }
    expect((await holdAppeal(req({ holdId: 1, text: '정상적으로 들은 재생입니다. 친구들과 함께 들었어요.' }))).status).toBe(410)
  })
})
