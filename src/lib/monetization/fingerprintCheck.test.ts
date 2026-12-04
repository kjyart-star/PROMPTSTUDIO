import { describe, it, expect } from 'vitest'
import { checkFingerprint } from './fingerprintCheck'
import { fingerprintOf, sparseForStore } from './fingerprint'

function song(seed: number, seconds: number, rate = 22050): Float32Array {
  let s = seed >>> 0
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296)
  const n = Math.floor(seconds * rate), out = new Float32Array(n), seg = Math.floor(rate * 0.25)
  let f = [220, 330, 440]
  for (let i = 0; i < n; i++) {
    if (i % seg === 0) { const base = 150 + Math.floor(rnd() * 900); f = [base, base * 1.26, base * 1.5 + rnd() * 40] }
    const t = i / rate
    out[i] = 0.3 * Math.sin(2 * Math.PI * f[0] * t) + 0.2 * Math.sin(2 * Math.PI * f[1] * t) + 0.15 * Math.sin(2 * Math.PI * f[2] * t) + 0.05 * (rnd() - 0.5)
  }
  return out
}
function wav(x: Float32Array, rate: number): Buffer {
  const data = Buffer.alloc(x.length * 2)
  x.forEach((v, i) => data.writeInt16LE(Math.round(v * 32767), i * 2))
  const h = Buffer.alloc(44)
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12)
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28)
  h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40)
  return Buffer.concat([h, data])
}

/** 저장된 지문 표를 흉내 내는 DB */
const fakeDb = (stored: { song_id: string; user_id: string; fp: number[]; tm: number[] }[], rpcError = false): any => ({
  rpc: async (_fn: string, a: any) => {
    if (rpcError) return { data: null, error: { message: 'no function' } }
    const q = new Set(a.p_fp as number[])
    return { data: stored.map((r) => ({ song_id: r.song_id, user_id: r.user_id, overlap: r.fp.filter((x) => q.has(x)).length, n: r.fp.length })), error: null }
  },
  from: () => ({ select: () => ({ in: async () => ({ data: stored }) }) }),
})

const A = song(1, 40)
const fpA = fingerprintOf(A, 22050)
const bufA = wav(A, 22050)
const storedA = (user: string) => { const s = sparseForStore(fpA); return [{ song_id: 'songA', user_id: user, fp: s.h, tm: s.t }] }

describe('checkFingerprint', () => {
  it('다른 사람이 올린 같은 소리는 duplicate', async () => {
    const r = await checkFingerprint(fakeDb(storedA('other')), { claimed: fpA, ext: 'wav', buf: bufA, userId: 'me' })
    expect(r.verdict).toBe('duplicate')
    expect(r.verified).toBe(true)
    expect(r.reasons[0].code).toBe('duplicate-audio')
  })
  it('내가 올린 같은 소리는 own-version(다른 버전)', async () => {
    const r = await checkFingerprint(fakeDb(storedA('me')), { claimed: fpA, ext: 'wav', buf: bufA, userId: 'me' })
    expect(r).toMatchObject({ verdict: 'own-version', songId: 'songA' })
  })
  it('다른 곡은 통과하고 저장할 지문을 돌려준다', async () => {
    const B = song(9, 40)
    const r = await checkFingerprint(fakeDb(storedA('other')), { claimed: fingerprintOf(B, 22050), ext: 'wav', buf: wav(B, 22050), userId: 'me' })
    expect(r.verdict).toBe('ok')
    expect(r.store?.h.length).toBeGreaterThan(100)
  })
  it('wav 는 파일 소리와 신고 지문이 다르면 위조로 본다(mismatch)', async () => {
    const r = await checkFingerprint(fakeDb([]), { claimed: fpA, ext: 'wav', buf: wav(song(5, 40), 22050), userId: 'me' })
    expect(r.verdict).toBe('mismatch')
  })
  it('지문이 없으면 보류(missing), 표가 아직 없는 DB 에서는 막지 않는다', async () => {
    expect((await checkFingerprint(fakeDb([]), { claimed: undefined, ext: 'wav', buf: bufA, userId: 'me' })).verdict).toBe('missing')
    const r = await checkFingerprint(fakeDb([], true), { claimed: undefined, ext: 'wav', buf: bufA, userId: 'me' })
    expect(r).toMatchObject({ available: false, verdict: 'ok' })
  })
})
