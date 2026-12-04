/**
 * 음원 지문 — 같은 녹음의 재업로드(다시 인코딩·앞부분 자르기·음량 변경)를 찾는 자체 구현.
 * 곡 앞 120초를 8kHz 모노로 내려 스펙트로그램의 국소 최대점(봉우리)을 고르고, 봉우리 짝 (주파수1, 주파수2, 시간차)을
 * 24비트 해시로 만들어 앵커 시각과 함께 저장한다(공개된 「봉우리 짝 해시」 방식, 외부 코드·라이브러리 없음 — 설계 문서 §2-1 의 대안).
 * 조회할 때 해시가 같은 쌍들의 (조회 시각 − 저장 시각)을 세어 한 값에 몰리면 같은 녹음이다 → 앞부분 자르기에도 강하다.
 * 브라우저와 서버(Node)가 같은 함수를 쓴다.
 */
export const FP_RATE = 8000
export const FP_SECONDS = 120
const WIN = 1024
const HOP = 256
const MAX_BIN = 512 // 4kHz
const PEAK_F = 12 // 봉우리 주변(주파수 칸)
const PEAK_T = 4 // 봉우리 주변(프레임)
const BLOCK = 16 // 0.5초 구간마다
const PEAKS_PER_BLOCK = 6
const DT_MIN = 3
const DT_MAX = 48
const FANOUT = 4
/** 곡 하나에 저장하는 해시 수 상한(DB 용량) */
export const STORE_MAX = 1500

/** 시작값(실제 곡으로 실측해 조정): 저장 해시 중 같은 시간차로 맞는 비율이 이 이상이면 같은 녹음(우연히 맞을 확률은 0.01 미만) */
export const FP_DUPLICATE_AT = 0.1
/** 이 이상 FP_DUPLICATE_AT 미만이면 편집본 의심(보류) */
export const FP_SIMILAR_AT = 0.04

/** 임의 표본율 → 8kHz 모노, 상자 평균(분수 경계 가중). 앞 120초만 쓴다. */
export function toFpRate(mono: Float32Array, sampleRate: number): Float32Array {
  const ratio = sampleRate / FP_RATE
  const outLen = Math.min(FP_SECONDS * FP_RATE, Math.floor(mono.length / ratio))
  const out = new Float32Array(outLen)
  for (let i = 0; i < outLen; i++) {
    const a = i * ratio, b = a + ratio
    let j = Math.floor(a)
    let acc = 0
    while (j < b && j < mono.length) {
      const w = Math.min(j + 1, b) - Math.max(j, a)
      acc += mono[j] * w
      j++
    }
    out[i] = acc / ratio
  }
  return out
}

// 한 번만 만든다: 해닝 창·FFT 회전 계수·대역 경계
const HANN = new Float32Array(WIN).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (WIN - 1)))
const COS = new Float32Array(WIN / 2).map((_, k) => Math.cos((2 * Math.PI * k) / WIN))
const SIN = new Float32Array(WIN / 2).map((_, k) => -Math.sin((2 * Math.PI * k) / WIN))
const REV = (() => {
  const bits = Math.log2(WIN), r = new Uint16Array(WIN)
  for (let i = 0; i < WIN; i++) { let x = i, y = 0; for (let b = 0; b < bits; b++) { y = (y << 1) | (x & 1); x >>= 1 } r[i] = y }
  return r
})()

function fftPower(frame: Float32Array, re: Float32Array, im: Float32Array) {
  for (let i = 0; i < WIN; i++) { re[REV[i]] = frame[i] * HANN[i]; im[REV[i]] = 0 }
  for (let size = 2; size <= WIN; size <<= 1) {
    const half = size >> 1, step = WIN / size
    for (let start = 0; start < WIN; start += size) {
      for (let k = 0; k < half; k++) {
        const c = COS[k * step], s = SIN[k * step]
        const i = start + k, j = i + half
        const tr = re[j] * c - im[j] * s, ti = re[j] * s + im[j] * c
        re[j] = re[i] - tr; im[j] = im[i] - ti
        re[i] += tr; im[i] += ti
      }
    }
  }
}

/** 8kHz 모노 → 스펙트로그램 봉우리 → 봉우리 짝 해시 {h: 해시, t: 앵커 프레임} (시간순) */
export function fingerprintDense(pcm8k: Float32Array): { h: number[]; t: number[] } {
  const re = new Float32Array(WIN), im = new Float32Array(WIN)
  const frames = Math.floor((pcm8k.length - WIN) / HOP) + 1
  if (frames < DT_MAX + 2) return { h: [], t: [] }
  const mag: Float32Array[] = []
  let clipMax = 0
  for (let f = 0; f < frames; f++) {
    fftPower(pcm8k.subarray(f * HOP, f * HOP + WIN), re, im)
    const m = new Float32Array(MAX_BIN)
    for (let k = 0; k < MAX_BIN; k++) { const v = Math.sqrt(re[k] * re[k] + im[k] * im[k]); m[k] = v; if (v > clipMax) clipMax = v }
    mag.push(m)
  }
  if (clipMax <= 0) return { h: [], t: [] }
  // 주파수 방향 → 시간 방향 최대값 필터로 국소 최대점 찾기
  const mf = mag.map((m) => { const o = new Float32Array(MAX_BIN); for (let k = 0; k < MAX_BIN; k++) { let x = 0; for (let j = Math.max(0, k - PEAK_F); j <= Math.min(MAX_BIN - 1, k + PEAK_F); j++) if (m[j] > x) x = m[j]; o[k] = x } return o })
  const peaks: { t: number; f: number; v: number }[] = []
  const floor = clipMax * 0.01
  for (let f = 0; f < frames; f++) {
    for (let k = 4; k < MAX_BIN; k++) { // 4 미만(직류·초저음)은 건너뜀
      const v = mag[f][k]
      if (v < floor) continue
      let top = 0
      for (let g = Math.max(0, f - PEAK_T); g <= Math.min(frames - 1, f + PEAK_T); g++) if (mf[g][k] > top) top = mf[g][k]
      if (v >= top) peaks.push({ t: f, f: k, v })
    }
  }
  // 0.5초 구간마다 센 봉우리 상위 몇 개만(소리 크기와 무관한 상대 순위)
  const kept: { t: number; f: number }[] = []
  for (let b = 0; b * BLOCK < frames; b++) {
    const inBlock = peaks.filter((p) => p.t >= b * BLOCK && p.t < (b + 1) * BLOCK).sort((x, y) => y.v - x.v).slice(0, PEAKS_PER_BLOCK)
    for (const p of inBlock) kept.push({ t: p.t, f: p.f })
  }
  kept.sort((x, y) => x.t - y.t || x.f - y.f)
  const h: number[] = [], t: number[] = []
  for (let i = 0; i < kept.length; i++) {
    let n = 0
    for (let j = i + 1; j < kept.length && n < FANOUT; j++) {
      const dt = kept[j].t - kept[i].t
      if (dt < DT_MIN) continue
      if (dt > DT_MAX) break
      h.push((kept[i].f << 15) | (kept[j].f << 6) | (dt - DT_MIN)) // 9+9+6 = 24비트
      t.push(kept[i].t)
      n++
    }
  }
  return { h, t }
}

export type Fp = { h: number[]; t: number[] }
/** 표본율이 다른 원본 PCM(모노) → 빽빽한 지문 */
export const fingerprintOf = (mono: Float32Array, sampleRate: number): Fp => fingerprintDense(toFpRate(mono, sampleRate))

/** 저장용: 앵커가 곡 전체에 고르게 퍼지도록 균등하게 덜어 STORE_MAX 개 이하로 */
export function sparseForStore(fp: Fp): Fp {
  const n = fp.h.length
  if (n <= STORE_MAX) return { h: fp.h.slice(), t: fp.t.slice() }
  const step = n / STORE_MAX
  const h: number[] = [], t: number[] = []
  for (let i = 0; i < STORE_MAX; i++) { const k = Math.floor(i * step); h.push(fp.h[k]); t.push(fp.t[k]) }
  return { h, t }
}
/** 조회 후보를 찾는 DB 질의에 쓰는 해시 집합(중복 제거) */
export const queryKeys = (fp: Fp): number[] => Array.from(new Set(fp.h))

/**
 * 저장 지문과 조회 지문의 일치율(0~1): 같은 해시 쌍의 (조회 시각 − 저장 시각)을 세어 가장 많이 몰린 값의 개수 ÷ 저장 해시 수.
 * 우연히 해시가 같아도 시간차가 제각각이라 한 값에 몰리지 않는다.
 */
export function matchFraction(stored: Fp, query: Fp): number {
  if (!stored.h.length) return 0
  const idx = new Map<number, number[]>()
  for (let i = 0; i < query.h.length; i++) { const a = idx.get(query.h[i]); if (a) a.push(query.t[i]); else idx.set(query.h[i], [query.t[i]]) }
  const hist = new Map<number, number>()
  let best = 0
  for (let i = 0; i < stored.h.length; i++) {
    const ts = idx.get(stored.h[i])
    if (!ts) continue
    for (const tq of ts) { const d = tq - stored.t[i]; const c = (hist.get(d) ?? 0) + 1; hist.set(d, c); if (c > best) best = c }
  }
  return best / stored.h.length
}

/** 신고된 지문을 서버가 직접 계산한 지문과 대조: 신고 해시 중 서버 해시에 있는 비율 */
export function containedFraction(claimed: Fp, server: Fp): number {
  if (!claimed.h.length) return 0
  const s = new Set(server.h)
  let n = 0
  for (const x of claimed.h) if (s.has(x)) n++
  return n / claimed.h.length
}

export type FpVerdict = 'ok' | 'duplicate' | 'similar' | 'own-version'
/** 후보별 일치율과 주인 관계로 판정. 같은 계정 같은 녹음은 「다른 버전」(차트·정산은 한 곡만) */
export function judgeFingerprint(scored: { song_id: string; user_id: string; score: number }[], me: string): { verdict: FpVerdict; songId?: string; score: number } {
  let best: (typeof scored)[number] | null = null
  for (const c of scored) if (!best || c.score > best.score) best = c
  if (!best || best.score < FP_SIMILAR_AT) return { verdict: 'ok', score: best?.score ?? 0 }
  if (best.score >= FP_DUPLICATE_AT) return { verdict: best.user_id === me ? 'own-version' : 'duplicate', songId: best.song_id, score: best.score }
  return { verdict: best.user_id === me ? 'ok' : 'similar', songId: best.song_id, score: best.score }
}

/** 신고된 지문 모양 검사(정수 배열 두 개·길이·범위) */
export function sanitizeFp(v: unknown): Fp | null {
  const o = v as { h?: unknown; t?: unknown } | null
  if (!o || !Array.isArray(o.h) || !Array.isArray(o.t) || o.h.length !== o.t.length || o.h.length < 100 || o.h.length > 20000) return null
  for (let i = 0; i < o.h.length; i++) {
    const a = o.h[i], b = o.t[i]
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || a >= 1 << 24 || b < 0 || b > 100000) return null
  }
  return { h: o.h as number[], t: o.t as number[] }
}
