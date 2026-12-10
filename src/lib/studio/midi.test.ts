import { describe, it, expect } from 'vitest'
import { buildMidi, pickMidiInstruments } from './midi'

describe('MIDI 변환', () => {
  it('노트가 없으면 null, 있으면 악기 목록', () => {
    expect(pickMidiInstruments({ data: { instruments: [{ notes: [] }] } })).toBeNull()
    expect(pickMidiInstruments(null)).toBeNull()
    const got = pickMidiInstruments({ data: { instruments: [{ name: 'Piano', notes: [{ pitch: 60, start: 0, end: 1, velocity: 0.5 }, { pitch: 'x' }] }] } })
    expect(got).toHaveLength(1)
    expect(got![0].notes).toHaveLength(1)
  })
  it('표준 MIDI 헤더와 트랙 수(템포 + 악기)', () => {
    const bytes = buildMidi([{ name: 'Piano', notes: [{ pitch: 60, start: 0, end: 1, velocity: 0.5 }] }])
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('MThd')
    expect((bytes[10] << 8) | bytes[11]).toBe(2)
    const text = String.fromCharCode(...bytes)
    expect(text.split('MTrk').length - 1).toBe(2)
    // 0.5 → 64 로 환산된 note-on(0x90 60 64)이 들어 있다
    expect(Array.from(bytes).join(',')).toContain('144,60,64')
  })
})
