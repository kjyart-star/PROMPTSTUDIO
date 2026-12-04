import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const INSERTS: { t: string; row: any }[] = []
const api = (t: string) => {
  const c: any = new Proxy({}, { get: (_o, k: string) => {
    if (k === 'insert') return (row: any) => { INSERTS.push({ t, row }); return c }
    if (k === 'maybeSingle') return async () => ({ data: null })
    if (k === 'single') return async () => ({ data: { id: 'new-id' }, error: null })
    if (k === 'then') return (res: any) => res({ data: [], error: null })
    return () => c
  } })
  return c
}
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: U } } }) }, from: api }) }))
vi.mock('@/lib/auth/ban', () => ({ isBannedUser: async () => false }))
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ from: api, storage: { from: () => ({}) } }) }))

const U = '11111111-1111-4111-8111-111111111111'
import { POST } from './route'
import { resetBuckets } from '@/lib/rateLimit'

function wav(seconds: number, rate = 8000): Buffer {
  const n = Math.floor(seconds * rate), data = Buffer.alloc(n * 2)
  for (let i = 0; i < n; i++) data.writeInt16LE(Math.round(Math.sin(i / 10) * 0.5 * 32767), i * 2)
  const h = Buffer.alloc(44)
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12)
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28)
  h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40)
  return Buffer.concat([h, data])
}
const PATH = `uploads/${U}/upload-22222222-2222-4222-8222-222222222222.wav`
const body = (durationSec: number) => ({
  path: PATH, title: '테스트 곡', lyrics: '', genre: 'pop', categories: [], aiTools: ['Suno'], aiCredit: { vocal: 'ai', lyrics: 'ai', composition: 'ai' },
  durationSec, loudness: { peak: 0.9, rms: 0.2 }, consentRights: true, consentOriginal: true, coverKind: 'default',
})
const run = (file: Buffer, b: any) => {
  const calls: string[] = []
  vi.stubGlobal('fetch', vi.fn(async (u: string, init?: any) => { calls.push(`${init?.method ?? 'GET'} ${u}`); return u.includes('op=move') ? new Response('Moved') : new Response(new Uint8Array(file)) }))
  return POST(new Request('https://x.test/api', { method: 'POST', body: JSON.stringify(b) })).then(async (r) => ({ json: await r.json(), calls }))
}

beforeEach(() => { INSERTS.length = 0; resetBuckets(); process.env.SUPABASE_SERVICE_ROLE_KEY = 'svc'; process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://x.supabase.co' })
afterEach(() => vi.unstubAllGlobals())

describe('commit — 서버가 잰 길이', () => {
  it('20초 파일을 31초로 신고하면 길이 불일치로 반려되고 격리 위치로 옮겨진다', async () => {
    const { json, calls } = await run(wav(20), body(31))
    expect(json.verdict).toBe('reject')
    expect(json.reasons.map((r: any) => r.code)).toContain('duration-mismatch')
    expect(calls.some((c) => c.startsWith('POST') && c.includes('op=move'))).toBe(true)
    const rv = INSERTS.find((i) => i.t === 'upload_reviews')!
    expect(rv.row.audio_path).toMatch(/^quarantine\//)
  })
  it('정상 31초 파일은 반려되지 않고 서버가 잰 길이(31)를 저장한다', async () => {
    const { json } = await run(wav(31), body(31.3))
    expect(json.verdict).not.toBe('reject')
    const song = INSERTS.find((i) => i.t === 'song_history')!
    expect(song.row.form.duration_sec).toBe(31)
    expect(song.row.audio_url).toBe(PATH)
  })
  it('20초 파일은 신고가 20초여도 30초 미만으로 반려', async () => {
    const { json } = await run(wav(20), body(20))
    expect(json.verdict).toBe('reject')
  })
  it('실제 무음 wav 는 브라우저 값이 정상이라 해도 반려', async () => {
    const f = wav(35); f.fill(0, 44)
    const { json } = await run(f, body(35))
    expect(json.verdict).toBe('reject')
  })
})
