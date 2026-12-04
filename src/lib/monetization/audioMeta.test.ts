import { describe, it, expect } from 'vitest'
import { parseWav, parseMp3, parseAudio } from './audioMeta'

function wav(seconds: number, rate = 8000, amp = 0.5, opts: { dataSizeField?: number } = {}): Buffer {
  const n = Math.floor(seconds * rate)
  const data = Buffer.alloc(n * 2)
  for (let i = 0; i < n; i++) data.writeInt16LE(Math.round(Math.sin(i / 10) * amp * 32767), i * 2)
  const h = Buffer.alloc(44)
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8)
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22)
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34)
  h.write('data', 36); h.writeUInt32LE(opts.dataSizeField ?? data.length, 40)
  return Buffer.concat([h, data])
}

/** 128kbps·44.1kHz CBR 가짜 mp3: 프레임 길이 417/418 */
function mp3(frames: number, opts: { id3?: boolean; xing?: boolean; tail?: boolean } = {}): Buffer {
  const parts: Buffer[] = []
  if (opts.id3) { const t = Buffer.alloc(10 + 100); t.write('ID3', 0); t[3] = 3; t[8] = 0; t[9] = 100; parts.push(t) }
  let carry = 0
  for (let i = 0; i < frames + (opts.xing ? 1 : 0); i++) {
    carry += 0.0 // 패딩은 쓰지 않는다(길이 417 고정)
    const f = Buffer.alloc(417)
    f[0] = 0xff; f[1] = 0xfb; f[2] = 0x90; f[3] = 0x00 // MPEG1 L3, 128kbps, 44100, 패딩 없음
    if (opts.xing && i === 0) f.write('Xing', 4 + 32)
    parts.push(f)
  }
  if (opts.tail) { const t = Buffer.alloc(128); t.write('TAG', 0); parts.push(t) }
  return Buffer.concat(parts)
}

describe('parseWav', () => {
  it('길이를 데이터 크기로 계산한다', () => {
    const m = parseWav(wav(31))
    expect(m.ok && Math.abs(m.durationSec - 31) < 0.01).toBe(true)
  })
  it('20초 파일은 20초로 잰다(31초로 신고해도 서버는 20초)', () => {
    const m = parseWav(wav(20))
    expect(m.ok && Math.round(m.durationSec)).toBe(20)
  })
  it('data 크기 필드가 0·잘못돼도 남은 길이로 잰다', () => {
    for (const f of [0, 0xffffffff, 99_999_999]) {
      const m = parseWav(wav(10, 8000, 0.5, { dataSizeField: f }))
      expect(m.ok && Math.abs(m.durationSec - 10) < 0.01).toBe(true)
    }
  })
  it('PCM 이면 peak·rms 를 서버가 잰다, 무음이면 peak 0', () => {
    const loud = parseWav(wav(5, 8000, 0.5)); const quiet = parseWav(wav(5, 8000, 0))
    expect(loud.ok && (loud.peak ?? 0) > 0.45 && (loud.peak ?? 0) <= 0.5001).toBe(true)
    expect(quiet.ok && quiet.peak).toBe(0)
  })
  it('깨진 구조는 거절', () => {
    expect(parseWav(Buffer.from('RIFFxxxxWAVEgarbage'.padEnd(60, 'x'))).ok).toBe(false)
    expect(parseWav(Buffer.alloc(10)).ok).toBe(false)
  })
})

describe('parseMp3', () => {
  it('프레임 수로 길이를 합산(100프레임 ≈ 2.61초)', () => {
    const m = parseMp3(mp3(100))
    expect(m.ok && Math.abs(m.durationSec - (100 * 1152) / 44100) < 0.001).toBe(true)
  })
  it('ID3 머리·Xing 머리 프레임·ID3v1 꼬리표를 소리로 세지 않는다', () => {
    const m = parseMp3(mp3(100, { id3: true, xing: true, tail: true }))
    expect(m.ok && Math.abs(m.durationSec - (100 * 1152) / 44100) < 0.001).toBe(true)
  })
  it('ID3 머리만 있고 소리 프레임이 없으면 거절', () => {
    const t = Buffer.alloc(110 + 5000); t.write('ID3', 0); t[3] = 3; t[9] = 100
    expect(parseMp3(t).ok).toBe(false)
  })
  it('프레임이 몇 개뿐이거나 중간이 깨지면 거절', () => {
    expect(parseMp3(mp3(3)).ok).toBe(false)
    const b = mp3(300); b.fill(0, 417 * 20, 417 * 280)
    expect(parseMp3(b).ok).toBe(false)
  })
  it('확장자로 분기', () => {
    expect(parseAudio('wav', wav(1)).ok).toBe(true)
    expect(parseAudio('mp3', wav(1)).ok).toBe(false)
  })
})
