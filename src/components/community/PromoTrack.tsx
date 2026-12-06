'use client'

import Link from 'next/link'
import { Play, Pause, Music } from 'lucide-react'
import { ShareTrackButton } from '@/components/common/ShareTrackButton'
import { usePlayerStore } from '@/stores/playerStore'
import { createClient } from '@/lib/supabase/client'
import type { Track } from '@/types/music'
import type { SongRef } from '@/lib/community/read'

/** 곡 홍보 글에 붙은 곡 — 커버·재생·곡 상세 링크. 재생 방식은 곡 상세 화면과 같다. */
export function PromoTrack({ song, artistName }: { song: SongRef; artistName: string }) {
  const { currentTrack, isPlaying, playTrack, togglePlay, setNowPlayingOpen } = usePlayerStore()
  const isCurrent = currentTrack?.id === song.id

  const toTrack = (fileUrl: string, raw?: string): Track => ({
    id: song.id, album_id: 'loose', track_number: 1, title: song.title, duration_sec: null, file_url: fileUrl,
    ...(raw ? { raw_file_url: raw } : {}),
    file_size: null, waveform_data: null, lyrics: null, style_prompt: null, bpm: null, song_key: null, prompt_meta: null,
    play_count: 0, like_count: 0, status: 'published', created_at: '', updated_at: '', image_url: song.coverUrl || '',
    album: {
      id: `suno-album-${song.id}`, slug: 'loose', artist_id: '', title: song.title, release_type: 'single', cover_url: song.coverUrl,
      release_date: null, genres: [], moods: [], description: null, status: 'published', generation_tool: null, total_plays: 0, total_likes: 0,
      created_at: '', updated_at: '',
      artist: { id: 'community', slug: '', name: artistName, bio: null, avatar_url: null, banner_url: null, links: null, is_ai_generated: true, owner_user_id: null, created_at: '', updated_at: '' },
    },
  } as Track)

  const handlePlay = async () => {
    setNowPlayingOpen(true)
    if (isCurrent) { togglePlay(); return }
    if (!song.fileUrl) return
    if (song.fileUrl.startsWith('http')) { const t = toTrack(song.fileUrl); playTrack(t, [t]); return }
    try {
      const { data, error } = await createClient().storage.from('tracks').createSignedUrl(song.fileUrl, 3600)
      if (error) throw error
      const t = toTrack(data.signedUrl, song.fileUrl)
      playTrack(t, [t])
    } catch {
      alert('음원 재생 주소를 발급받지 못했어요.')
    }
  }

  return (
    <div className="flex items-center gap-4 rounded-xl border border-outline-variant/15 bg-surface-container-low p-3">
      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-surface-container-lowest">
        {song.coverUrl ? <img src={song.coverUrl} alt={`${song.title} 커버`} className="h-full w-full object-cover" /> : <div className="flex h-full w-full items-center justify-center"><Music className="h-6 w-6 text-on-surface-variant/40" /></div>}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold text-on-surface">{song.title}</p>
        <p className="truncate text-xs text-on-surface-variant">{artistName}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" onClick={handlePlay} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-bold text-on-primary hover:brightness-110">
            {isCurrent && isPlaying ? <Pause className="h-3 w-3 fill-current" /> : <Play className="h-3 w-3 fill-current" />}
            {isCurrent && isPlaying ? '일시정지' : '재생'}
          </button>
          <Link href={`/tracks/${song.id}`} className="inline-flex items-center rounded-lg border border-outline-variant/20 px-3.5 py-1.5 text-xs font-bold text-on-surface hover:border-primary/40">곡 상세 보기</Link>
          <ShareTrackButton track={{ id: song.id, title: song.title, artist: artistName }} label="공유" className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-outline-variant/20 px-3.5 text-xs font-bold text-on-surface hover:border-primary/40" iconClassName="h-3.5 w-3.5" />
        </div>
      </div>
    </div>
  )
}
