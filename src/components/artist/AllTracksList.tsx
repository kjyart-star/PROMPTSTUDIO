'use client'

import { useState, useEffect, useRef } from 'react'
import { Play, Pause, Heart, ChevronLeft } from 'lucide-react'
import { TrackDropdown } from '@/components/common/TrackDropdown'
import { Track } from '@/types/music'
import { withBase } from '@/lib/basePath'
import { sortByNewest, sortByPopular, formatDuration } from '@/lib/channels/topTracks'
import { TrackListProps } from './trackListTypes'

const PAGE_SIZE = 30

interface AllTracksListProps extends TrackListProps {
  tracks: Track[]
  onBack: () => void
}

export function AllTracksList({
  tracks, onBack,
  currentTrackId, isPlaying, userLikes, myPlaylists, uiLanguage, onPlay, onLikeToggle, onSaveToPlaylist,
}: AllTracksListProps) {
  const [sort, setSort] = useState<'newest' | 'popular'>('newest')
  const [visible, setVisible] = useState(PAGE_SIZE)
  const rootRef = useRef<HTMLDivElement>(null)

  // 열 때는 목록 머리가 상단 막대 아래에 보이게, 닫을 때는 맨 위로. 스크롤하는 것은 window 가 아닐 수 있다
  useEffect(() => {
    const root = rootRef.current
    let scroller = root?.parentElement
    while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement
    root?.scrollIntoView?.({ block: 'start' })
    return () => {
      const box = scroller || document.scrollingElement
      if (box) box.scrollTop = 0
    }
  }, [])
  const sorted = sort === 'newest' ? sortByNewest(tracks) : sortByPopular(tracks)
  const t = (ko: string, ja: string, en: string) => (uiLanguage === 'KO' ? ko : uiLanguage === 'JA' ? ja : en)

  return (
    <div ref={rootRef} className="mb-10 scroll-mt-28 md:scroll-mt-20">
      <button
        onClick={onBack}
        className="flex items-center gap-1 text-xs font-bold text-zinc-400 hover:text-white transition-colors mb-4 cursor-pointer"
      >
        <ChevronLeft className="w-4 h-4" />{t('채널로 돌아가기', 'チャンネルに戻る', 'Back to channel')}
      </button>

      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="text-lg font-bold text-on-surface tracking-tight">
          {t('전체 음원', 'すべての曲', 'All songs')} <span className="text-xs text-on-surface-variant font-normal font-mono">({tracks.length})</span>
        </h2>
        <div className="flex gap-1 p-1 rounded-[8px] bg-surface-container-high border border-outline-variant/10">
          {(['newest', 'popular'] as const).map((key) => (
            <button
              key={key}
              onClick={() => { setSort(key); setVisible(PAGE_SIZE) }}
              aria-pressed={sort === key}
              className={`px-3 py-1.5 rounded-[6px] text-xs font-bold transition-colors cursor-pointer ${sort === key ? 'bg-primary text-[#090909]' : 'text-on-surface-variant hover:text-white'}`}
            >
              {key === 'newest' ? t('최신순', '新着順', 'Newest') : t('인기순', '人気順', 'Popular')}
            </button>
          ))}
        </div>
      </div>

      <ol className="space-y-1">
        {sorted.slice(0, visible).map((song, index) => {
          const isCurrent = currentTrackId === song.id
          const liked = userLikes.includes(song.id)
          return (
            <li
              key={song.id}
              data-testid="track-row"
              className={`flex items-center gap-2 sm:gap-3 px-2 py-1.5 rounded-[8px] hover:bg-surface-container-high/60 transition-colors ${isCurrent ? 'bg-primary/10' : ''}`}
            >
              <span className="w-7 shrink-0 text-center text-xs font-mono text-on-surface-variant">{index + 1}</span>
              <button onClick={() => onPlay(song)} className="group flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer">
                <span className="relative w-10 h-10 rounded-[6px] overflow-hidden shrink-0">
                  <img
                    src={song.album?.cover_url || withBase('/default-album.png')}
                    alt=""
                    loading="lazy"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      e.currentTarget.onerror = null
                      e.currentTarget.src = withBase('/default-album.png')
                    }}
                  />
                  <span className={`absolute inset-0 bg-black/50 flex items-center justify-center transition-opacity ${isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
                    {isCurrent && isPlaying
                      ? <Pause className="w-4 h-4 text-primary fill-current" />
                      : <Play className="w-4 h-4 text-primary fill-current" />}
                  </span>
                </span>
                <span className={`text-sm font-bold truncate ${isCurrent ? 'text-primary' : 'text-on-surface'}`}>{song.title}</span>
              </button>
              <span className="hidden md:block w-44 shrink-0 truncate text-xs text-on-surface-variant">{song.album?.title || 'Single'}</span>
              <span className="hidden sm:flex w-16 shrink-0 items-center justify-end gap-1 text-xs font-mono text-on-surface-variant">
                <Play className="w-3 h-3 fill-current" />{(song.play_count || 0).toLocaleString()}
              </span>
              <span className="hidden sm:block w-10 shrink-0 text-right text-xs font-mono text-on-surface-variant">{formatDuration(song.duration_sec)}</span>
              <button
                onClick={() => onLikeToggle(song.id)}
                aria-label={t('좋아요', 'いいね', 'Like')}
                aria-pressed={liked}
                className={`p-2 rounded-full hover:bg-white/5 shrink-0 cursor-pointer ${liked ? 'text-primary' : 'text-zinc-500 hover:text-primary'}`}
              >
                <Heart className={`w-4 h-4 ${liked ? 'fill-current' : ''}`} />
              </button>
              {onSaveToPlaylist && (
                <div className="shrink-0">
                  <TrackDropdown
                    track={song}
                    myPlaylists={myPlaylists || []}
                    userLikes={userLikes}
                    uiLanguage={uiLanguage}
                    onLikeToggle={onLikeToggle}
                    onSaveToPlaylist={onSaveToPlaylist}
                  />
                </div>
              )}
            </li>
          )
        })}
      </ol>

      {visible < sorted.length && (
        <div className="flex justify-center mt-4">
          <button
            onClick={() => setVisible((n) => n + PAGE_SIZE)}
            className="px-6 py-2.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-zinc-300 hover:text-white transition-colors cursor-pointer"
          >
            {t('더 보기', 'もっと見る', 'Show more')}
          </button>
        </div>
      )}
    </div>
  )
}
