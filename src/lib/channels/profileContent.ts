// 개인 채널(프로필 공개 탭과 /artists/{handle})에 보이는 것 — 두 화면이 같은 규칙을 쓴다.
// 채널을 지정한 곡·앨범·플레이리스트는 그 채널 화면에만 나온다.
import { parsePlaylistDescription } from '@/lib/utils'
import { Track } from '@/types/music'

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
export function songPlays(song: { form?: { play_count?: number | string; like_count?: number | string; duration_sec?: number | string } | null }): number {
  return Number(song.form?.play_count || 0)
}

/** 좋아요 수 — 홈·차트·검색과 같은 규칙(song_history 에는 like_count 열이 없다) */
export function songLikes(song: { liked?: boolean | null; form?: { like_count?: number | string } | null }): number {
  return Number(song.form?.like_count || (song.liked ? 1 : 0))
}

/** 곡 길이(초). form 의 값은 문자열일 수 있다. 모르면 null */
export function songDuration(song: {
  duration_sec?: number | string | null
  form?: { duration_sec?: number | string } | null
}): number | null {
  return Number(song.duration_sec || song.form?.duration_sec) || null
}

/** 곡 기록을 목록·인기 고르기에 쓰는 Track 모양으로. 앨범이 없으면 싱글(loose) */
export function toProfileTrack(
  song: Parameters<typeof songLikes>[0] & Parameters<typeof songPlays>[0] & Parameters<typeof songDuration>[0] & {
    id: string
    title: string
    created_at: string
    playlist_id?: string | null
    image_url?: string | null
  },
  albumTitle: string | undefined,
  defaultCover: string
): Track {
  return {
    id: song.id,
    title: song.title,
    created_at: song.created_at,
    duration_sec: songDuration(song),
    play_count: songPlays(song),
    like_count: songLikes(song),
    album_id: song.playlist_id || 'loose',
    album: {
      slug: albumTitle ? song.playlist_id : 'loose',
      title: albumTitle || 'Single',
      cover_url: song.image_url || defaultCover,
    },
  } as unknown as Track
}
