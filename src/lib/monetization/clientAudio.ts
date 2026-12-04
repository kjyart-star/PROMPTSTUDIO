import { fingerprintOf, type Fp } from './fingerprint'

/** 브라우저에서 파일을 읽어 확인값(SHA-256)·길이·소리 크기를 잰다. 서버가 같은 값을 다시 잰다(길이·크기 값만 클라이언트 신고). */
export async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', buf)
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, '0')).join('')
}

export async function measureAudio(buf: ArrayBuffer): Promise<{ durationSec: number; peak: number; rms: number; fp: Fp }> {
  const Ctx: typeof AudioContext = window.AudioContext || (window as any).webkitAudioContext
  const ctx = new Ctx()
  try {
    const audio = await ctx.decodeAudioData(buf.slice(0))
    let peak = 0
    let sumSq = 0
    let n = 0
    const step = Math.max(1, Math.floor(audio.length / 400_000)) // 큰 파일은 건너뛰며 잰다
    for (let c = 0; c < audio.numberOfChannels; c++) {
      const d = audio.getChannelData(c)
      for (let i = 0; i < d.length; i += step) {
        const v = Math.abs(d[i])
        if (v > peak) peak = v
        sumSq += v * v
        n++
      }
    }
    // 음원 지문(앞 120초 모노) — 서버가 같은 곡의 재업로드를 찾는 데 쓴다
    const len = Math.min(audio.length, Math.floor(audio.sampleRate * 120))
    const mono = new Float32Array(len)
    for (let c = 0; c < audio.numberOfChannels; c++) { const d = audio.getChannelData(c); for (let i = 0; i < len; i++) mono[i] += d[i] / audio.numberOfChannels }
    return { durationSec: audio.duration, peak, rms: n ? Math.sqrt(sumSq / n) : 0, fp: fingerprintOf(mono, audio.sampleRate) }
  } finally {
    ctx.close().catch(() => {})
  }
}
