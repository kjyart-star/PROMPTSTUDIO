// 개인 채널(프로필 공개 탭과 /artists/{handle})에 보이는 것 — 두 화면이 같은 규칙을 쓴다.
// 채널을 지정한 곡·앨범·플레이리스트는 그 채널 화면에만 나온다.
import { parsePlaylistDescription } from '@/lib/utils'

export function isProfileSong(song: {
  is_published?: boolean | null
  channel_id?: string | null
  status?: string | null
  audio_url?: string | null
  file_url?: string | null
}): boolean {
  return !!(
    song.is_published &&
    !song.channel_id &&
    (song.audio_url || song.file_url) &&
    (!song.status || song.status === 'completed')
  )
}

export function isProfileList(list: { description?: string | null }): boolean {
  return !parsePlaylistDescription(list.description).channelId
}

/** 실제 재생수(song_history.form.play_count). 기록이 없으면 0 */
export function songPlays(song: { form?: { play_count?: number | string } | null }): number {
  return Number(song.form?.play_count || 0)
}

/** 실제 좋아요 수(song_history.like_count). 기록이 없으면 0 */
export function songLikes(song: { like_count?: number | string | null }): number {
  return Number(song.like_count || 0)
}
