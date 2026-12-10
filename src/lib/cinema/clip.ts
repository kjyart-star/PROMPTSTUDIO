/**
 * 곡 하나 영상(쇼츠) — 곡에서 잘라 쓸 구간 계산. 미리보기·내보내기가 같은 함수를 쓴다.
 * 구간 길이는 8초 이상(곡이 더 짧으면 곡 전체), 시작은 곡 안에서만 잡는다.
 */
import type { CinemaLyrics } from './lyrics'

export const MIN_CLIP_SEC = 8

export interface ClipSpec { mode?: 'playlist' | 'single'; trimStart?: number; trimLen?: number }
export interface Clip { t0: number; len: number; trimmed: boolean }

/** 설정 + 곡 길이 → 실제 구간. 플레이리스트 모드면 곡 전체 */
export function clipOf(s: ClipSpec, fullDur: number): Clip {
  const full = Math.max(0, fullDur)
  if (s.mode !== 'single') return { t0: 0, len: full, trimmed: false }
  const minLen = Math.min(MIN_CLIP_SEC, full)
  const t0 = Math.min(Math.max(0, s.trimStart ?? 0), Math.max(0, full - minLen))
  const want = s.trimLen && s.trimLen > 0 ? s.trimLen : full - t0
  const len = Math.min(Math.max(minLen, want), full - t0)
  return { t0, len, trimmed: t0 > 0.001 || len < full - 0.001 }
}

/** 구간 시작 기준으로 가사 줄 시간을 옮긴다(앞쪽 줄은 음수 시간으로 남아 구간 시작 때 이미 불리던 줄이 보인다) */
export function shiftLyrics(l: CinemaLyrics, t0: number): CinemaLyrics {
  if (t0 <= 0) return l
  return { ...l, lines: l.lines.map(x => ({ ...x, start: x.start - t0 })) }
}

/** 소리 채널에서 구간만 잘라 내고 시작·끝을 부드럽게(클릭 소리 방지). 잘라 내지 않으면 그대로 돌려준다 */
export function sliceChannels(ch: Float32Array[], sr: number, c: Clip): Float32Array[] {
  if (!c.trimmed) return ch
  const i0 = Math.round(c.t0 * sr), n = Math.max(1, Math.min(ch[0].length - i0, Math.round(c.len * sr)))
  const fin = Math.min(n, Math.round(0.03 * sr)), fout = Math.min(n, Math.round(0.6 * sr))
  const endsEarly = i0 + n < ch[0].length - 1
  return ch.map(src => {
    const o = src.slice(i0, i0 + n)
    if (i0 > 0) for (let i = 0; i < fin; i++) o[i] *= i / fin
    if (endsEarly) for (let i = 0; i < fout; i++) o[n - 1 - i] *= i / fout
    return o
  })
}
