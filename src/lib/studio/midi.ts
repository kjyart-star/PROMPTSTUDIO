/**
 * APIPASS MIDI 결과(instruments[].notes[] = { pitch, start, end, velocity })를 표준 MIDI 파일(.mid)로 만든다.
 * 문서에 start/end 단위가 적혀 있지 않아 **초**로 본다(120BPM · 480틱 → 1초 = 960틱). 실제 결과로 한 번 확인할 것.
 * 순수 함수 — 서버·브라우저 어디서든 쓴다.
 */
export interface MidiNote { pitch: number; start: number; end: number; velocity?: number }
export interface MidiInstrument { name?: string; notes: MidiNote[] }

const TICKS_PER_SEC = 960

/** 결과 원문에서 악기 목록을 뽑는다(data.instruments 또는 instruments). 노트가 하나도 없으면 null */
export function pickMidiInstruments(raw: any): MidiInstrument[] | null {
  const list = raw?.data?.instruments ?? raw?.instruments
  if (!Array.isArray(list)) return null
  const out: MidiInstrument[] = list
    .map((i: any) => ({
      name: typeof i?.name === 'string' ? i.name : undefined,
      notes: (Array.isArray(i?.notes) ? i.notes : []).filter((n: any) => Number.isFinite(n?.pitch) && Number.isFinite(n?.start) && Number.isFinite(n?.end) && n.end > n.start),
    }))
    .filter((i: MidiInstrument) => i.notes.length > 0)
  return out.length ? out : null
}

const vlq = (n: number): number[] => {
  let v = Math.max(0, Math.round(n))
  const bytes = [v & 0x7f]
  while ((v >>= 7) > 0) bytes.unshift((v & 0x7f) | 0x80)
  return bytes
}
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]
const u16 = (n: number) => [(n >>> 8) & 255, n & 255]
const ascii = (s: string) => Array.from(s).map((c) => c.charCodeAt(0) & 0x7f)

export function buildMidi(instruments: MidiInstrument[]): Uint8Array {
  const tracks: number[][] = []
  // 템포 트랙 (120 BPM)
  tracks.push([0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20, 0x00, 0xff, 0x2f, 0x00])
  instruments.forEach((inst, idx) => {
    const ch = idx === 9 ? 10 : Math.min(idx, 15) // 9번 채널은 드럼이라 피한다
    const maxVel = Math.max(...inst.notes.map((n) => n.velocity ?? 0), 0)
    const toVel = (v: number | undefined) => {
      if (v === undefined || !Number.isFinite(v)) return 90
      const scaled = maxVel > 0 && maxVel <= 1 ? v * 127 : v
      return Math.min(127, Math.max(1, Math.round(scaled)))
    }
    const events: { tick: number; order: number; bytes: number[] }[] = []
    for (const n of inst.notes) {
      const pitch = Math.min(127, Math.max(0, Math.round(n.pitch)))
      events.push({ tick: Math.round(n.start * TICKS_PER_SEC), order: 1, bytes: [0x90 | ch, pitch, toVel(n.velocity)] })
      events.push({ tick: Math.round(n.end * TICKS_PER_SEC), order: 0, bytes: [0x80 | ch, pitch, 0] })
    }
    events.sort((a, b) => a.tick - b.tick || a.order - b.order)
    const t: number[] = []
    const name = ascii((inst.name || `Track ${idx + 1}`).slice(0, 60))
    t.push(0x00, 0xff, 0x03, ...vlq(name.length), ...name)
    let last = 0
    for (const e of events) { t.push(...vlq(e.tick - last), ...e.bytes); last = e.tick }
    t.push(0x00, 0xff, 0x2f, 0x00)
    tracks.push(t)
  })
  const out: number[] = [...ascii('MThd'), ...u32(6), ...u16(1), ...u16(tracks.length), ...u16(480)]
  for (const t of tracks) out.push(...ascii('MTrk'), ...u32(t.length), ...t)
  return Uint8Array.from(out)
}
