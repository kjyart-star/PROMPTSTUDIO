'use client'

import { useState, useEffect } from 'react'
import { Album, Track } from '@/types/music'
import Link from 'next/link'
import { TrackDropdown } from '@/components/common/TrackDropdown'
import { CoverImg } from '@/components/common/CoverImg'
import { usePlayerStore } from '@/stores/playerStore'
import { createClient } from '@/lib/supabase/client'
import { parsePlaylistDescription } from '@/lib/utils'
import { totalDuration, yearOf, type AlbumShelfItem } from '@/lib/albums/albumPage'
import { hasCredits, type TrackCredits } from '@/lib/tracks/credit'
import { shufflePlay } from '@/lib/player/shufflePlay'
import { AlbumHero } from './AlbumHero'
import { AlbumTrackList } from './AlbumTrackList'
import { albumText, type AlbumKind } from './albumText'
import { ShareTrackButton } from '@/components/common/ShareTrackButton'

interface AlbumClientProps {
  album: Album
  initialTracks: Track[]
  initialUserLikes: string[]
  /** 공유할 경로 — 비공개 앨범이면 null */
  sharePath?: string | null
  otherAlbums?: AlbumShelfItem[]
  credits?: TrackCredits | null
}

const kindOf = (type: Album['release_type']): AlbumKind =>
  type === 'playlist' || type === 'single' || type === 'ep' ? type : 'album'

export function AlbumClient({
  album,
  initialTracks,
  initialUserLikes,
  sharePath = null,
  otherAlbums = [],
  credits = null
}: AlbumClientProps) {
  const [tracks, setTracks] = useState<Track[]>(initialTracks)
  const [userLikes, setUserLikes] = useState<string[]>(initialUserLikes)

  const [isAlbumLiked, setIsAlbumLiked] = useState<boolean>(false)
  const [myPlaylists, setMyPlaylists] = useState<any[]>([])

  useEffect(() => {
    const fetchPlaylists = async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) return

      const { data } = await supabase
        .from('user_playlists')
        .select('*')
        .eq('user_id', session.user.id)
        .order('created_at', { ascending: false })

      if (data) {
        setMyPlaylists(data.filter((p: any) => parsePlaylistDescription(p.description).type === 'playlist'))
      }
    }
    fetchPlaylists()
  }, [])

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('user_liked_albums')
      if (stored) {
        try {
          const list = JSON.parse(stored)
          setIsAlbumLiked(list.includes(album.id))
        } catch (e) {
          console.error(e)
        }
      }

      const storedMockLikes = localStorage.getItem('mock_liked_tracks')
      if (storedMockLikes) {
        try {
          const parsed = JSON.parse(storedMockLikes)
          if (Array.isArray(parsed)) {
            setUserLikes((prev) => Array.from(new Set([...prev, ...parsed])))
          }
        } catch (e) {
          console.error(e)
        }
      }
    }
  }, [album.id])

  const handleAlbumLikeToggle = () => {
    if (typeof window === 'undefined') return
    const stored = localStorage.getItem('user_liked_albums')
    let list: string[] = []
    if (stored) {
      try {
        list = JSON.parse(stored)
      } catch (e) {
        console.error(e)
      }
    }

    let next: string[]
    if (list.includes(album.id)) {
      next = list.filter((id) => id !== album.id)
      setIsAlbumLiked(false)
    } else {
      next = [...list, album.id]
      setIsAlbumLiked(true)
    }
    localStorage.setItem('user_liked_albums', JSON.stringify(next))
  }

  const { currentTrack, isPlaying, playTrack, togglePlay, setNowPlayingOpen } = usePlayerStore()
  const supabase = createClient()

  const handleLikeToggle = async (trackId: string) => {
    if (trackId.startsWith('mock-')) {
      const isLiked = userLikes.includes(trackId)
      let nextLikes: string[]
      let nextLikeCountOffset = 0
      if (isLiked) {
        nextLikes = userLikes.filter((id) => id !== trackId)
        nextLikeCountOffset = -1
      } else {
        nextLikes = [...userLikes, trackId]
        nextLikeCountOffset = 1
      }
      setUserLikes(nextLikes)
      setTracks((prev) =>
        prev.map((t) =>
          t.id === trackId
            ? { ...t, like_count: Math.max(0, (t.like_count || 0) + nextLikeCountOffset) }
            : t
        )
      )
      try {
        localStorage.setItem('mock_liked_tracks', JSON.stringify(nextLikes.filter(id => id.startsWith('mock-'))))
      } catch (e) {
        console.error(e)
      }
      return
    }

    try {
      const res = await fetch('/api/likes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ track_id: trackId })
      })

      const data = await res.json()
      if (!res.ok) {
        if (res.status === 401) {
          alert('로그인이 필요한 기능입니다.')
          return
        }
        throw new Error(data.error)
      }

      if (data.liked) {
        setUserLikes((prev) => [...prev, trackId])
      } else {
        setUserLikes((prev) => prev.filter((id) => id !== trackId))
      }

      setTracks((prev) =>
        prev.map((t) => (t.id === trackId ? { ...t, like_count: data.like_count } : t))
      )
    } catch (err) {
      console.error(err)
      alert('좋아요 처리에 실패했습니다.')
    }
  }

  const handleSaveToPlaylist = async (trackId: string, playlistId: string) => {
    try {
      const res = await fetch('/api/playlists/save-track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ track_id: trackId, playlist_id: playlistId })
      })
      if (!res.ok) {
        if (res.status === 401) {
          alert('로그인이 필요한 기능입니다.')
          return
        }
        throw new Error('Failed to save track')
      }
      alert('플레이리스트에 담겼습니다.')
    } catch (err) {
      console.error(err)
      alert('플레이리스트 담기에 실패했습니다.')
    }
  }

  const handlePlayTrack = async (track: Track) => {
    if (currentTrack?.id === track.id) {
      togglePlay()
      return
    }

    if (track.id.startsWith('mock-') || track.file_url.startsWith('http')) {
      const signedTrack: Track = {
        ...track,
        album: album
      }
      const queueTracks = tracks.map((t) => ({
        ...t,
        album: t.id === track.id ? signedTrack.album : { ...album }
      }))
      playTrack(signedTrack, queueTracks)
      setNowPlayingOpen(true)
      return
    }

    try {
      const { data, error } = await supabase.storage
        .from('tracks')
        .createSignedUrl(track.file_url, 3600)

      if (error) throw error

      const signedTrack: Track = {
        ...track,
        file_url: data.signedUrl,
        raw_file_url: track.file_url,
        album: album
      }

      const queueTracks = tracks.map((t) => ({
        ...t,
        album: t.id === track.id ? signedTrack.album : { ...album }
      }))

      playTrack(signedTrack, queueTracks)
      setNowPlayingOpen(true)
    } catch (err) {
      console.error(err)
      alert('음원 재생에 실패했습니다.')
    }
  }

  // 이 앨범의 곡을 듣는 중이면 그 곡을 멈추거나 이어서, 아니면 첫 곡부터
  const inThisAlbum = tracks.some((t) => t.id === currentTrack?.id)
  const handlePlayAll = () => {
    if (inThisAlbum) togglePlay()
    else if (tracks.length > 0) handlePlayTrack(tracks[0])
  }

  const creditRows = credits && hasCredits(credits)
    ? [
        ['작사', credits.lyricist],
        ['작곡', credits.composer],
        ['편곡', credits.arranger],
        ['만든 도구', credits.tools.join(', ')],
      ].filter(([, value]) => value)
    : []

  return (
    // 폰에서는 바깥 여백(32px)이 넓어 곡 이름 자리가 모자라므로 절반만 쓴다
    <div className="mx-auto w-full max-w-7xl space-y-10 font-sans max-md:-mx-4 max-md:w-auto">
      <AlbumHero
        kind={kindOf(album.release_type)}
        title={album.title}
        coverUrl={album.cover_url}
        artist={album.artist ? { name: album.artist.name, slug: album.artist.slug, avatarUrl: album.artist.avatar_url } : null}
        year={yearOf(album.release_date)}
        trackCount={tracks.length}
        durationSec={totalDuration(tracks)}
        genre={album.genres?.join(', ')}
        plays={tracks.reduce((sum, t) => sum + (t.play_count || 0), 0)}
        description={parsePlaylistDescription(album.description).text}
        isPlaying={inThisAlbum && isPlaying}
        onPlayAll={handlePlayAll}
        onShuffle={() => shufflePlay(tracks, handlePlayTrack)}
        liked={isAlbumLiked}
        onToggleLike={handleAlbumLikeToggle}
        sharePath={sharePath}
      />

      <section aria-label="수록곡">
        {tracks.length > 0 ? (
          <AlbumTrackList
            tracks={tracks}
            albumCoverUrl={album.cover_url}
            currentTrackId={currentTrack?.id}
            isPlaying={isPlaying}
            onPlay={handlePlayTrack}
            isLiked={(t) => userLikes.includes(t.id)}
            onToggleLike={(t) => handleLikeToggle(t.id)}
            showLyrics
            showAlbum
            showAdded
            addedLabel={albumText('KO').published}
            actionsClassName="w-16"
            renderActions={(track) => (
              <>
                <ShareTrackButton track={{ id: track.id, title: track.title, artist: album.artist?.name }} className="inline-flex h-9 w-8 cursor-pointer items-center justify-center rounded text-outline hover:text-white focus-visible:text-white" />
                <TrackDropdown
                  track={track}
                  myPlaylists={myPlaylists}
                  userLikes={userLikes}
                  uiLanguage="KO"
                  onLikeToggle={handleLikeToggle}
                  onSaveToPlaylist={handleSaveToPlaylist}
                />
              </>
            )}
          />
        ) : (
          <p className="py-12 text-center text-sm text-on-surface-variant">아직 들을 수 있는 곡이 없어요.</p>
        )}
      </section>

      {otherAlbums.length > 0 && (
        <section aria-label="다른 앨범" className="@container">
          <h2 className="break-keep text-lg font-bold text-on-surface">
            {album.artist?.name ? `${album.artist.name}의 다른 앨범` : '다른 앨범'}
          </h2>
          <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-6 @md:grid-cols-3 @xl:grid-cols-4 @3xl:grid-cols-5">
            {otherAlbums.map((a) => (
              <li key={a.id} className="min-w-0">
                <Link href={`/albums/${a.slug}`} className="group block">
                  <div className="aspect-square overflow-hidden rounded-[8px] bg-surface-container">
                    <CoverImg src={a.coverUrl} loading="lazy" className="h-full w-full object-cover transition-opacity group-hover:opacity-80 group-focus-visible:opacity-80" />
                  </div>
                  <p className="mt-2.5 line-clamp-2 break-keep text-[14px] font-semibold leading-5 text-on-surface group-hover:underline group-focus-visible:underline">{a.title}</p>
                  {a.year && <p className="mt-0.5 text-[12px] tabular-nums text-outline">{a.year}년</p>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {creditRows.length > 0 && (
        <section aria-label="크레딧" className="border-t border-outline-variant pt-6">
          <h2 className="text-lg font-bold text-on-surface">크레딧</h2>
          <dl className="mt-4 grid max-w-3xl grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-[14px]">
            {creditRows.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-outline">{label}</dt>
                <dd className="min-w-0 break-words text-on-surface">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  )
}
