import { describe, it, expect, vi } from 'vitest'
vi.mock('@/lib/charts/cachedCounts', () => ({ getWindowCounts: async () => ({ '11111111-1111-1111-1111-111111111111': 4, other: 9 }) }))
import { loadTrackDetail } from './loadTrackDetail'

const ID = '11111111-1111-1111-1111-111111111111'
function fakeDb(song: any, profile: any = { id: 'u', display_name: '가수', handle: 'singer', is_banned: false }) {
  const filters: string[] = []
  const chain = (table: string, result: any) => {
    const q: any = { select: () => q, eq: (c: string, v: any) => { filters.push(`${table}.${c}=${v}`); return q }, is: () => q, neq: () => q, order: () => q, limit: () => q,
      maybeSingle: async () => ({ data: result }), then: (r: any) => r({ data: [] }) }
    return q
  }
  return {
    filters,
    from: (t: string) => chain(t, t === 'song_history' ? song : t === 'public_profiles' ? profile : null),
  }
}
const song = { id: ID, user_id: 'u', title: '노래', prompt: 'city pop, dreamy', genre: 'Pop', lyrics: '가사', form: { play_count: 5, like_count: 2 }, created_at: '2026-12-01T00:00:00Z', audio_url: 'audio/a.mp3', suno_task_id: 'T' }

describe('loadTrackDetail', () => {
  it('공개 곡 조건(공개·완료)으로만 조회하고 상세를 만든다', async () => {
    const db = fakeDb(song)
    const d = await loadTrackDetail(db, ID)
    expect(db.filters).toContain('song_history.is_published=true')
    expect(db.filters).toContain('song_history.status=completed')
    expect(d?.title).toBe('노래')
    expect(d?.tags).toEqual(['Pop', 'city pop', 'dreamy'])
    expect(d?.weekRank).toEqual({ rank: 2, listeners: 4 })
    expect(d?.level.score).toBe(25)
  })
  it('없는 곡·비공개 곡(조회 결과 없음)·잘못된 id·정지 계정은 null → 404', async () => {
    expect(await loadTrackDetail(fakeDb(null), ID)).toBeNull()
    expect(await loadTrackDetail(fakeDb(song), 'not-a-uuid')).toBeNull()
    expect(await loadTrackDetail(fakeDb(song, { id: 'u', is_banned: true }), ID)).toBeNull()
  })
})
