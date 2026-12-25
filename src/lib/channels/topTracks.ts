import { Track } from '@/types/music'

const createdTime = (t: Track) => Date.parse(t.created_at) || 0

/** 최신순 */
export function sortByNewest(tracks: Track[]): Track[] {
  return [...tracks].sort((a, b) => createdTime(b) - createdTime(a))
}

/** 인기순: 재생수가 많은 곡 먼저, 같으면 새 곡 먼저 */
export function sortByPopular(tracks: Track[]): Track[] {
  return [...tracks].sort((a, b) => (b.play_count || 0) - (a.play_count || 0) || createdTime(b) - createdTime(a))
}

// 싱글(앨범 없는 곡)은 곡 수 제한을 받지 않는다
const albumKey = (t: Track) => (t.album?.slug === 'loose' || t.album_id === 'loose' ? null : t.album_id || null)

/** 인기순으로 limit 곡 — 같은 앨범은 먼저 perAlbum 곡까지만 뽑고, 모자라면 남은 곡으로 채운다 */
export function pickPopularTracks(tracks: Track[], limit: number, perAlbum = 2): Track[] {
  const picked: Track[] = []
  const rest: Track[] = []
  const counts = new Map<string, number>()

  for (const track of sortByPopular(tracks)) {
    const key = albumKey(track)
    const count = key ? counts.get(key) || 0 : 0
    if (key && count >= perAlbum) {
      rest.push(track)
      continue
    }
    if (key) counts.set(key, count + 1)
    picked.push(track)
  }

  return [...picked, ...rest].slice(0, limit)
}

export function formatDuration(sec?: number | null): string | null {
  if (!sec) return null
  const total = Math.round(sec)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}
