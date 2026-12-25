import { describe, it, expect } from 'vitest'
import { pickPopularTracks, sortByPopular, sortByNewest, formatDuration } from './topTracks'
import { Track } from '@/types/music'

const track = (id: string, play_count: number, album_id = 'loose', day = 1) =>
  ({ id, play_count, album_id, created_at: `2026-01-${String(day).padStart(2, '0')}T00:00:00Z` }) as unknown as Track
const ids = (list: Track[]) => list.map((t) => t.id)

describe('topTracks', () => {
  it('재생수 내림차순, 같으면 최신순', () => {
    expect(ids(sortByPopular([track('a', 1), track('b', 5, 'loose', 1), track('c', 5, 'loose', 2)]))).toEqual(['c', 'b', 'a'])
  })

  it('최신순', () => {
    expect(ids(sortByNewest([track('a', 9, 'loose', 1), track('b', 0, 'loose', 3)]))).toEqual(['b', 'a'])
  })

  it('같은 앨범은 2곡까지만 먼저 뽑는다', () => {
    const list = [track('a1', 90, 'A'), track('a2', 80, 'A'), track('a3', 70, 'A'), track('b1', 10, 'B'), track('b2', 5, 'B')]
    expect(ids(pickPopularTracks(list, 4))).toEqual(['a1', 'a2', 'b1', 'b2'])
  })

  it('모자라면 남은 곡으로 채운다', () => {
    const list = [track('a1', 90, 'A'), track('a2', 80, 'A'), track('a3', 70, 'A'), track('b1', 10, 'B')]
    expect(ids(pickPopularTracks(list, 4))).toEqual(['a1', 'a2', 'b1', 'a3'])
  })

  it('싱글은 제한이 없다', () => {
    const list = [track('s1', 3), track('s2', 2), track('s3', 1), track('a1', 0, 'A')]
    expect(ids(pickPopularTracks(list, 3))).toEqual(['s1', 's2', 's3'])
  })

  it('길이 표시 — 없으면 null', () => {
    expect(formatDuration(185)).toBe('3:05')
    expect(formatDuration(null)).toBeNull()
  })
})
