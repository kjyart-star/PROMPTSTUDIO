import { describe, it, expect } from 'vitest'
import { fingerprintOf, sparseForStore, matchFraction, containedFraction, judgeFingerprint, sanitizeFp } from './fingerprint'

/** 음악 비슷한 합성음: 0.25초마다 바뀌는 음 + 화음 + 박자 잡음(시드로 재현) */
function song(seed: number, seconds: number, rate = 44100): Float32Array {
  let s = seed >>> 0
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296)
  const n = Math.floor(seconds * rate), out = new Float32Array(n)
  const seg = Math.floor(rate * 0.25)
  let f = [220, 330, 440]
  for (let i = 0; i < n; i++) {
    if (i % seg === 0) { const base = 150 + Math.floor(rnd() * 900); f = [base, base * 1.26, base * 1.5 + rnd() * 40] }
    const t = i / rate
    out[i] = 0.3 * Math.sin(2 * Math.PI * f[0] * t) + 0.2 * Math.sin(2 * Math.PI * f[1] * t) + 0.15 * Math.sin(2 * Math.PI * f[2] * t) + 0.05 * (rnd() - 0.5)
  }
  return out
}
const gain = (x: Float32Array, db: number) => x.map((v) => v * Math.pow(10, db / 20))
const noise = (x: Float32Array, amp: number) => { let s = 7; return x.map((v) => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return v + amp * ((s / 4294967296) - 0.5) }) }
/** 아주 거친 재인코딩 흉내: 4샘플 이동평균(고음 깎기) + 양자화 */
const lossy = (x: Float32Array) => x.map((_, i) => { let a = 0; for (let k = 0; k < 4; k++) a += x[Math.max(0, i - k)]; return Math.round((a / 4) * 2000) / 2000 })
const score = (orig: Float32Array, variant: Float32Array, rate = 44100) => matchFraction(sparseForStore(fingerprintOf(orig, rate)), fingerprintOf(variant, rate))

describe('음원 지문', () => {
  const A = song(1, 40)
  it('같은 파일은 크게 일치', () => { expect(score(A, A)).toBeGreaterThan(0.5) })
  it('음량 −3dB 도 일치(소리 크기와 무관한 봉우리 순위만 쓴다)', () => { expect(score(A, gain(A, -3))).toBeGreaterThan(0.3) })
  it('앞 3초를 자른 파일도 같은 녹음으로 잡는다(시간차가 한 값에 몰림)', () => { expect(score(A, A.slice(3 * 44100))).toBeGreaterThan(0.1) })
  it('약한 잡음·고음 깎인 재인코딩에도 기준 이상', () => {
    expect(score(A, noise(A, 0.02))).toBeGreaterThan(0.1)
    expect(score(A, lossy(A))).toBeGreaterThan(0.1)
  })
  it('표본율이 달라도(48k 로 다시 뽑은 것) 잡는다', () => {
    const r = 48000 / 44100
    const B = new Float32Array(Math.floor(A.length * r)).map((_, i) => A[Math.min(A.length - 1, Math.floor(i / r))])
    expect(matchFraction(sparseForStore(fingerprintOf(A, 44100)), fingerprintOf(B, 48000))).toBeGreaterThan(0.1)
  })
  it('다른 곡은 일치하지 않는다', () => { expect(score(A, song(2, 40))).toBeLessThan(0.03) })
  it('서버 재계산 대조: 같은 소리는 포함 비율이 높고 남의 소리는 낮다', () => {
    const a = fingerprintOf(A, 44100)
    expect(containedFraction(a, fingerprintOf(A, 44100))).toBe(1)
    expect(containedFraction(a, fingerprintOf(song(3, 40), 44100))).toBeLessThan(0.1)
  })
})

describe('판정', () => {
  const c = (user: string, score: number) => [{ song_id: 's1', user_id: user, score }]
  it('다른 사람의 곡과 기준 이상이면 중복, 중간이면 비슷함(보류)', () => {
    expect(judgeFingerprint(c('other', 0.2), 'me').verdict).toBe('duplicate')
    expect(judgeFingerprint(c('other', 0.06), 'me').verdict).toBe('similar')
    expect(judgeFingerprint(c('other', 0.01), 'me').verdict).toBe('ok')
  })
  it('내 곡과 같으면 「내 곡의 다른 버전」', () => {
    expect(judgeFingerprint(c('me', 0.5), 'me')).toMatchObject({ verdict: 'own-version', songId: 's1' })
    expect(judgeFingerprint(c('me', 0.06), 'me').verdict).toBe('ok')
  })
  it('후보 없음 = 통과', () => { expect(judgeFingerprint([], 'me').verdict).toBe('ok') })
  it('신고 지문 모양 검사', () => {
    expect(sanitizeFp({ h: [1], t: [1] })).toBeNull()
    const ok = { h: Array.from({ length: 200 }, (_, i) => i), t: Array.from({ length: 200 }, (_, i) => i) }
    expect(sanitizeFp(ok)).toBeTruthy()
    expect(sanitizeFp({ ...ok, h: ok.h.map(() => 1.5) })).toBeNull()
    expect(sanitizeFp({ ...ok, t: ok.t.slice(1) })).toBeNull()
  })
})
