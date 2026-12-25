import { Track } from '@/types/music'

export interface TrackListProps {
  currentTrackId?: string
  isPlaying: boolean
  userLikes: string[]
  /** 더보기 메뉴용 — onSaveToPlaylist 가 없는 화면(프로필)은 메뉴를 두지 않는다 */
  myPlaylists?: { id: string; title: string }[]
  uiLanguage: 'KO' | 'EN' | 'JA'
  onPlay: (track: Track) => void
  onLikeToggle: (trackId: string) => void
  onSaveToPlaylist?: (trackId: string, playlistId: string) => void
}
