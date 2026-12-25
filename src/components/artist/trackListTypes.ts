import { Track } from '@/types/music'

export interface TrackListProps {
  currentTrackId?: string
  isPlaying: boolean
  userLikes: string[]
  myPlaylists: { id: string; title: string }[]
  uiLanguage: 'KO' | 'EN' | 'JA'
  onPlay: (track: Track) => void
  onLikeToggle: (trackId: string) => void
  onSaveToPlaylist: (trackId: string, playlistId: string) => void
}
