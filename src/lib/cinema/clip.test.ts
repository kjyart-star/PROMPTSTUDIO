import { describe, expect, it } from 'vitest'
import { clipOf, shiftLyrics, sliceChannels, MIN_CLIP_SEC } from './clip'

describe('clip', () => {
  it('플레이리스트 모드는 곡 전체', () => { expect(clipOf({ mode: 'playlist', trimStart: 30, trimLen: 10 }, 200)).toEqual({ t0: 0, len: 200, trimmed: false }) })
  it('곡 하나 모드 구간·최소 8초·곡 길이 안으로 제한', () => {
    expect(clipOf({ mode: 'single', trimStart: 30, trimLen: 15 }, 200)).toEqual({ t0: 30, len: 15, trimmed: true })
    expect(clipOf({ mode: 'single', trimStart: 30, trimLen: 2 }, 200).len).toBe(MIN_CLIP_SEC)
    expect(clipOf({ mode: 'single', trimStart: 195, trimLen: 60 }, 200)).toEqual({ t0: 192, len: 8, trimmed: true })
    expect(clipOf({ mode: 'single' }, 200)).toEqual({ t0: 0, len: 200, trimmed: false })
    expect(clipOf({ mode: 'single' }, 5).len).toBe(5)
  })
  it('가사 시간 이동', () => {
    const l = shiftLyrics({ mode: 'exact', lines: [{ text: 'a', start: 10 }, { text: 'b', start: 40 }] }, 30)
    expect(l.lines.map(x => x.start)).toEqual([-20, 10])
  })
  it('채널 자르기와 페이드', () => {
    const sr = 1000, ch = [new Float32Array(20000).fill(1), new Float32Array(20000).fill(1)]
    const out = sliceChannels(ch, sr, clipOf({ mode: 'single', trimStart: 2, trimLen: 10 }, 20))
    expect(out[0].length).toBe(10000)
    expect(out[0][0]).toBe(0); expect(out[0][5000]).toBe(1); expect(out[0][9999]).toBe(0)
    expect(sliceChannels(ch, sr, clipOf({ mode: 'playlist' }, 20))).toBe(ch)
  })
})
