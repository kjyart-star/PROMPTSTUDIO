import { describe, it, expect } from 'vitest'
import { isNewTrack, hotIds, NEW_WITHIN_DAYS } from './trackBadges'

const NOW = Date.parse('2026-11-29T00:00:00Z')
const ago = (d: number) => new Date(NOW - d * 86400000).toISOString()

describe('trackBadges', () => {
  it('NEW: 기준일 이내만', () => {
    expect(isNewTrack(ago(NEW_WITHIN_DAYS - 1), NOW)).toBe(true)
    expect(isNewTrack(ago(NEW_WITHIN_DAYS + 1), NOW)).toBe(false)
    expect(isNewTrack(undefined, NOW)).toBe(false)
  })
  it('HOT: 재생+좋아요 상위, 0점 제외', () => {
    const ids = hotIds([
      { id: 'a', play_count: 5, like_count: 1 }, { id: 'b', play_count: 100 },
      { id: 'c', like_count: 9 }, { id: 'z', play_count: 0, like_count: 0 },
    ])
    expect([...ids].sort()).toEqual(['b', 'c'])
    expect(hotIds([{ id: 'z' }]).size).toBe(0)
  })
})
