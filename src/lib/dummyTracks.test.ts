import { describe, expect, it } from 'vitest'
import { isDummyTrack, realFirst } from './dummyTracks'

describe('dummyTracks', () => {
  it('접두사·플래그로 더미 판별', () => {
    expect(isDummyTrack({ id: 'dummy-1' })).toBe(true)
    expect(isDummyTrack({ id: 'Mock-3' })).toBe(true)
    expect(isDummyTrack({ id: 'x', is_dummy: true })).toBe(true)
    expect(isDummyTrack({ id: 'a3a97711' })).toBe(false)
    expect(isDummyTrack(null)).toBe(false)
  })
  it('실제 곡을 앞으로, 순서 유지', () => {
    const out = realFirst([{ id: 'dummy-1' }, { id: 'a' }, { id: 'mock-2' }, { id: 'b' }])
    expect(out.map((r) => r.id)).toEqual(['a', 'b', 'dummy-1', 'mock-2'])
  })
})
