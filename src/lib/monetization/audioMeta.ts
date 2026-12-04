/**
 * 서버 측 소리 파일 측정 — 디코드 없이 바이트 머리만 읽는다(서버리스에서 CPU 거의 0).
 * 돈과 권리가 걸린 값(곡 길이 = 유효 재생 문턱·30초 미만 반려)은 사용자가 보낸 값이 아니라 여기서 잰 값을 쓴다.
 */
export type AudioMeta =
  | { ok: true; durationSec: number; sampleRate: number; peak?: number; rms?: number }
  | { ok: false; error: string }

const BAD_WAV: AudioMeta = { ok: false, error: 'wav 파일 구조를 읽지 못했어요. 파일이 깨졌는지 확인해 주세요.' }
const BAD_MP3: AudioMeta = { ok: false, error: 'mp3 소리 구간을 찾지 못했어요. 파일이 깨졌거나 잘렸는지 확인해 주세요.' }

/** WAV: fmt·data 묶음으로 길이를 계산하고, PCM 이면 소리 크기(peak·rms, 0~1)도 잰다 */
export function parseWav(b: Buffer): AudioMeta {
  if (b.length < 44 || b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') return BAD_WAV
  let pos = 12
  let fmt: { tag: number; ch: number; rate: number; byteRate: number; align: number; bits: number } | null = null
  while (pos + 8 <= b.length) {
    const id = b.toString('ascii', pos, pos + 4)
    let size = b.readUInt32LE(pos + 4)
    const body = pos + 8
    if (id === 'fmt ' && body + 16 <= b.length) {
      let tag = b.readUInt16LE(body)
      if (tag === 0xfffe && size >= 26 && body + 26 <= b.length) tag = b.readUInt16LE(body + 24) // WAVE_FORMAT_EXTENSIBLE
      fmt = { tag, ch: b.readUInt16LE(body + 2), rate: b.readUInt32LE(body + 4), byteRate: b.readUInt32LE(body + 8), align: b.readUInt16LE(body + 12), bits: b.readUInt16LE(body + 14) }
    } else if (id === 'data') {
      if (!fmt || !fmt.rate || !fmt.align) return BAD_WAV
      // 스트리밍 저장 파일은 data 크기가 0 또는 0xFFFFFFFF — 남은 길이로 본다. 크기가 파일보다 크면(잘림) 실제 있는 만큼만
      const avail = b.length - body
      if (size === 0 || size === 0xffffffff || size > avail) size = avail
      const byteRate = fmt.byteRate || fmt.rate * fmt.align
      const durationSec = size / byteRate
      if (!(durationSec > 0)) return BAD_WAV
      const out: AudioMeta = { ok: true, durationSec, sampleRate: fmt.rate }
      Object.assign(out, measurePcm(b, body, size, fmt))
      return out
    }
    pos = body + size + (size % 2) // 묶음은 짝수 바이트 정렬
  }
  return BAD_WAV
}

/** PCM 16·24비트·32비트 실수만. 큰 파일은 건너뛰며 잰다(최대 약 200만 표본). */
function measurePcm(b: Buffer, start: number, size: number, f: { tag: number; ch: number; align: number; bits: number }): { peak: number; rms: number } | undefined {
  const bytes = f.bits / 8
  const supported = (f.tag === 1 && (f.bits === 16 || f.bits === 24)) || (f.tag === 3 && f.bits === 32)
  if (!supported || !f.align || f.align < bytes) return undefined
  const frames = Math.floor(size / f.align)
  if (frames <= 0) return undefined
  const stepFrames = Math.max(1, Math.floor(frames / 2_000_000))
  let peak = 0, sumSq = 0, n = 0
  for (let i = 0; i < frames; i += stepFrames) {
    const o = start + i * f.align
    let v: number
    if (f.bits === 16) v = b.readInt16LE(o) / 32768
    else if (f.bits === 24) v = (b.readIntLE(o, 3)) / 8388608
    else v = b.readFloatLE(o)
    const a = Math.abs(v)
    if (a > peak) peak = a
    sumSq += v * v
    n++
  }
  return n ? { peak: Math.min(1, peak), rms: Math.min(1, Math.sqrt(sumSq / n)) } : undefined
}

const BR_V1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
const BR_V2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
const SR = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] } as const

/** MPEG Layer III 프레임 머리 하나 해석. 올바르지 않으면 null */
function frameAt(b: Buffer, p: number): { len: number; samples: number; rate: number } | null {
  if (p + 4 > b.length || b[p] !== 0xff || (b[p + 1] & 0xe0) !== 0xe0) return null
  const ver = (b[p + 1] >> 3) & 3 // 3=MPEG1, 2=MPEG2, 0=MPEG2.5
  const layer = (b[p + 1] >> 1) & 3 // 1=Layer III
  if (ver === 1 || layer !== 1) return null
  const brIdx = (b[p + 2] >> 4) & 15
  const srIdx = (b[p + 2] >> 2) & 3
  if (brIdx === 0 || brIdx === 15 || srIdx === 3) return null
  const rate = SR[ver as 3 | 2 | 0][srIdx]
  const br = (ver === 3 ? BR_V1 : BR_V2)[brIdx] * 1000
  const pad = (b[p + 2] >> 1) & 1
  const samples = ver === 3 ? 1152 : 576
  const len = Math.floor(((samples / 8) * br) / rate) + pad
  return len >= 21 ? { len, samples, rate } : null
}

/** MP3: ID3v2 를 건너뛰고 프레임을 끝까지 따라가며 길이를 합산한다. 중간이 깨졌거나 소리 프레임이 거의 없으면 거절 */
export function parseMp3(b: Buffer): AudioMeta {
  let pos = 0
  if (b.length > 10 && b.toString('ascii', 0, 3) === 'ID3') {
    const size = ((b[6] & 0x7f) << 21) | ((b[7] & 0x7f) << 14) | ((b[8] & 0x7f) << 7) | (b[9] & 0x7f)
    pos = 10 + size + ((b[5] & 0x10) ? 10 : 0)
  }
  // 첫 프레임 찾기 — 다음 프레임 머리까지 이어져야 진짜 프레임으로 본다(우연한 0xFF 거르기)
  const limit = Math.min(b.length - 4, pos + 65536)
  let first = -1
  for (let p = pos; p < limit; p++) {
    const f = frameAt(b, p)
    if (f && frameAt(b, p + f.len)) { first = p; break }
  }
  if (first < 0) return BAD_MP3
  let p = first, frames = 0, sec = 0, junk = 0
  let rate = 0
  while (p + 4 <= b.length) {
    const f = frameAt(b, p)
    if (f && p + f.len <= b.length + 1) {
      if (frames === 0 && p === first) {
        // Xing/Info/VBRI 머리 프레임은 소리가 없다
        const head = b.toString('latin1', p + 4, Math.min(b.length, p + 4 + 40))
        const vbri = b.toString('latin1', p + 36, Math.min(b.length, p + 40))
        if (/Xing|Info/.test(head) || vbri === 'VBRI') { p += f.len; rate = f.rate; continue }
      }
      frames++; sec += f.samples / f.rate; rate ||= f.rate
      p += f.len
      continue
    }
    // 끝의 ID3v1(128)·APE 꼬리표는 소리가 아니라 건너뛴다
    if (b.toString('ascii', p, p + 3) === 'TAG' || b.toString('ascii', p, p + 8) === 'APETAGEX') break
    junk++; p++
    if (junk > 4096 + b.length * 0.02) return BAD_MP3 // 중간이 많이 깨진 파일
  }
  if (frames < 10 || !(sec > 0)) return BAD_MP3
  return { ok: true, durationSec: sec, sampleRate: rate }
}

export const parseAudio = (ext: string, b: Buffer): AudioMeta => (ext === 'wav' ? parseWav(b) : parseMp3(b))

/** 신고 길이와 서버가 잰 길이가 이 초 넘게 다르면 반려 */
export const DURATION_TOLERANCE_SEC = 2

/** 지문 대조용: WAV(PCM 16·24비트·32비트 실수)를 모노 Float32 로 읽는다(앞 maxSeconds 초). 못 읽으면 null */
export function decodeWavMono(b: Buffer, maxSeconds = 120): { samples: Float32Array; sampleRate: number } | null {
  if (b.length < 44 || b.toString('ascii', 0, 4) !== 'RIFF') return null
  let pos = 12, fmt: { tag: number; ch: number; rate: number; align: number; bits: number } | null = null
  while (pos + 8 <= b.length) {
    const id = b.toString('ascii', pos, pos + 4)
    let size = b.readUInt32LE(pos + 4)
    const body = pos + 8
    if (id === 'fmt ' && body + 16 <= b.length) {
      let tag = b.readUInt16LE(body)
      if (tag === 0xfffe && size >= 26 && body + 26 <= b.length) tag = b.readUInt16LE(body + 24)
      fmt = { tag, ch: b.readUInt16LE(body + 2), rate: b.readUInt32LE(body + 4), align: b.readUInt16LE(body + 12), bits: b.readUInt16LE(body + 14) }
    } else if (id === 'data') {
      if (!fmt || !fmt.rate || !fmt.align || !fmt.ch) return null
      const supported = (fmt.tag === 1 && (fmt.bits === 16 || fmt.bits === 24)) || (fmt.tag === 3 && fmt.bits === 32)
      if (!supported) return null
      const avail = b.length - body
      if (size === 0 || size === 0xffffffff || size > avail) size = avail
      const frames = Math.min(Math.floor(size / fmt.align), Math.floor(maxSeconds * fmt.rate))
      const bytes = fmt.bits / 8
      const out = new Float32Array(frames)
      for (let i = 0; i < frames; i++) {
        let acc = 0
        for (let c = 0; c < fmt.ch; c++) {
          const o = body + i * fmt.align + c * bytes
          acc += fmt.bits === 16 ? b.readInt16LE(o) / 32768 : fmt.bits === 24 ? b.readIntLE(o, 3) / 8388608 : b.readFloatLE(o)
        }
        out[i] = acc / fmt.ch
      }
      return { samples: out, sampleRate: fmt.rate }
    }
    pos = body + size + (size % 2)
  }
  return null
}
