import { channelForPlaylist } from '@/lib/channels/channelForPlaylist'
import { trackCredits, type TrackCredits } from '@/lib/tracks/credit'
import { parsePlaylistDescription } from '@/lib/utils'

/** 앨범 화면이 쓰는 계산 — 전부 저장된 값에서만 만들고, 없으면 null·빈 값을 돌려준다(지어낸 숫자 금지). */

/** 곡 길이(초). form 안에 숫자 또는 문자열로 들어 있다. */
export function songDuration(form: any): number | null {
  const sec = Number(form?.duration_sec ?? form?.duration)
  return Number.isFinite(sec) && sec > 0 ? sec : null
}

/** 주인이 아니면 공개된 완성곡만. 휴지통에 있는 곡은 주인에게도 보이지 않는다. */
export function visibleSongs<T extends { is_published?: boolean | null; status?: string | null; trashed_at?: string | null }>(
  rows: readonly T[],
  isOwner: boolean
): T[] {
  return rows.filter((r) => !r.trashed_at && (isOwner || (r.is_published === true && r.status === 'completed')))
}

/** 수록 순서: 앨범 안 순번(playlist_order)이 있으면 그 순번, 나머지는 넣은 순서 */
export function orderSongs<T extends { playlist_order?: number | string | null; created_at: string }>(rows: readonly T[]): T[] {
  const rank = (r: T) => (r.playlist_order == null || r.playlist_order === '' ? Infinity : Number(r.playlist_order))
  return [...rows].sort((a, b) => {
    const ra = rank(a)
    const rb = rank(b)
    return ra === rb ? Date.parse(a.created_at) - Date.parse(b.created_at) : ra - rb
  })
}

/** 총 재생 시간 — 길이를 모르는 곡이 하나라도 있으면 틀린 합계가 되므로 null */
export function totalDuration(tracks: readonly { duration_sec: number | null }[]): number | null {
  if (tracks.length === 0) return null
  let sum = 0
  for (const t of tracks) {
    const sec = Number(t.duration_sec) // 옛 기록에는 문자열로 들어 있기도 하다
    if (!(sec > 0)) return null
    sum += sec
  }
  return sum
}

/** 수록곡 크레딧을 앨범 하나로 모은다(같은 이름은 한 번만). */
export function albumCredits(rows: readonly any[]): TrackCredits {
  const all = rows.map((r) => trackCredits(r))
  const names = (values: string[]) => Array.from(new Set(values.filter(Boolean))).join(', ')
  return {
    tools: Array.from(new Set(all.flatMap((c) => c.tools))),
    madeHere: all.some((c) => c.madeHere),
    lyricist: names(all.map((c) => c.lyricist)),
    composer: names(all.map((c) => c.composer)),
    arranger: names(all.map((c) => c.arranger)),
  }
}

export interface AlbumShelfItem {
  id: string
  /** /albums/{slug} */
  slug: string
  title: string
  coverUrl: string | null
  year: number | null
}

/** 연도는 한국 시간으로 센다 — 서버(UTC)와 브라우저의 계산이 연말에 어긋나지 않게 */
export const yearOf = (date: string | null | undefined): number | null => {
  const ms = date ? Date.parse(date) : NaN
  if (Number.isNaN(ms)) return null
  return Number(new Intl.DateTimeFormat('en-US', { year: 'numeric', timeZone: 'Asia/Seoul' }).format(ms))
}

/** 같은 채널의 다른 공개 앨범(폴더·플레이리스트·현재 앨범 제외) */
export function otherAlbums(
  lists: readonly any[],
  channels: readonly { id: string; owner_user_id: string | null; created_at: string }[],
  current: { id: string; ownerId: string; channelId: string | undefined },
  limit = 10
): AlbumShelfItem[] {
  return lists
    .filter((p) => {
      if (p.id === current.id || p.is_published !== true) return false
      const desc = parsePlaylistDescription(p.description)
      return desc.type === 'album' && channelForPlaylist(channels, desc.channelId, current.ownerId)?.id === current.channelId
    })
    .slice(0, limit)
    .map((p) => ({ id: p.id, slug: p.id, title: p.title, coverUrl: p.cover_url || null, year: yearOf(p.created_at) }))
}
