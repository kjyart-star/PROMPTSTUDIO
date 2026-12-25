import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

let IS_ADMIN = false
let PROFILE_ERROR = false
let RECENT: { title: string }[] = []

const tableApi = (t: string) => {
  const filters: string[] = []
  const c: object = new Proxy({}, { get: (_o, k: string) => {
    if (k === 'maybeSingle' || k === 'single') return async () => {
      if (t === 'profiles') return PROFILE_ERROR ? { data: null, error: { message: 'x' } } : { data: { is_admin: IS_ADMIN, is_banned: false }, error: null }
      return { data: filters.includes('insert') ? { id: 'new1' } : null, error: null }
    }
    // upload_reviews: 같은 경로 조회(limit)는 비어 있고, 최근 24시간 조회(gte)만 RECENT 를 돌려준다
    if (k === 'then') return (res: (v: unknown) => void) => res({ data: t === 'upload_reviews' && filters.includes('gte') ? RECENT : [], count: 0, error: null })
    return () => { filters.push(k); return c }
  } })
  return c
}
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) }, from: tableApi }),
}))
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ from: tableApi, rpc: async () => ({ data: [] }) }) }))

import { POST as prepare } from './prepare/route'
import { POST as commit } from './commit/route'
import { resetBuckets } from '@/lib/rateLimit'

/** 31초짜리 8kHz 16비트 모노 wav */
function wav(): Buffer {
  const rate = 8000, data = rate * 2 * 31
  const b = Buffer.alloc(44 + data)
  b.write('RIFF', 0); b.writeUInt32LE(36 + data, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28)
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(data, 40)
  for (let o = 44; o < b.length; o += 2) b.writeInt16LE((o % 40) < 20 ? 8000 : -8000, o)
  return b
}

const req = (body: object) => new Request('https://x.test/api', { method: 'POST', body: JSON.stringify(body) })
const good = {
  path: 'uploads/u1/upload-1.wav', title: '새 노래', lyrics: '', notes: '', genre: 'K-Pop', categories: [], aiTools: ['Suno'],
  aiCredit: { vocal: 'ai', lyrics: 'human', composition: 'ai' }, consentRights: true, consentOriginal: true, coverKind: 'default', durationSec: 31,
}
const review = async (o: object = {}) => {
  const res = await commit(req({ ...good, ...o }))
  const j = await res.json()
  return { status: res.status, verdict: j.verdict as string, codes: ((j.reasons ?? []) as { code: string }[]).map((r) => r.code) }
}

beforeEach(() => {
  IS_ADMIN = false; PROFILE_ERROR = false; RECENT = Array.from({ length: 5 }, (_, i) => ({ title: `지난 곡 ${i}` })); resetBuckets()
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'svc'; process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://x.supabase.co'
  const file = wav()
  vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array(file))))
})
afterEach(() => vi.unstubAllGlobals())

describe('하루 올리기 한도', () => {
  it('관리자는 24시간 안에 5곡이 넘어도 반려되지 않는다', async () => {
    IS_ADMIN = true
    const r = await review()
    expect(r.status).toBe(200)
    expect(r.verdict).not.toBe('reject')
    expect(r.codes).not.toContain('daily-limit')
  })
  it('일반 사용자는 반려', async () => {
    const r = await review()
    expect(r.verdict).toBe('reject')
    expect(r.codes).toContain('daily-limit')
  })
  it('관리자 조회가 실패하면 일반 사용자로 본다', async () => {
    IS_ADMIN = true; PROFILE_ERROR = true
    expect((await review()).codes).toContain('daily-limit')
  })
  it('관리자도 동의 누락·같은 제목은 반려', async () => {
    IS_ADMIN = true
    expect((await review({ consentRights: false })).codes).toContain('consent-rights')
    expect((await review({ title: '지난 곡 0' })).codes).toContain('dup-title')
  })
})

describe('시간당 호출 한도', () => {
  const statuses = async (call: () => Promise<Response>) => {
    const out: number[] = []
    for (let i = 0; i < 21; i++) out.push((await call()).status)
    return out
  }
  const prep = () => prepare(req({ ext: 'mp3', size: 1000, sha256: 'b'.repeat(64) }))
  const bad = () => commit(req({ path: 'x' }))
  it('일반 사용자는 21번째부터 429', async () => {
    expect((await statuses(prep))[20]).toBe(429)
    expect((await statuses(bad))[20]).toBe(429)
  })
  it('관리자는 걸리지 않는다', async () => {
    IS_ADMIN = true
    expect(await statuses(prep)).toEqual(Array(21).fill(200))
    expect(await statuses(bad)).toEqual(Array(21).fill(400))
  })
})
