'use client'

import { Heart, Pause, Play, Share2 } from 'lucide-react'
import { usePlayerStore } from '@/stores/playerStore'
import { useLite } from './LiteContext'
import { fmtCount, parseLyrics, shareTrack, trackArtist, trackCover } from '@/lib/lite/format'
import type { Track } from '@/types/music'

export function TrackHero({ track }: { track: Track }) {
  const { isLiked, toggleLike, likeCount, toast } = useLite()
  const current = usePlayerStore((s) => s.currentTrack)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const active = current?.id === track.id
  const liked = isLiked(track.id)
  const { lines } = parseLyrics(track.lyrics)

  const play = () => {
    const s = usePlayerStore.getState()
    if (active) s.togglePlay()
    else s.playTrack(track, [track])
  }
  const btn = 'inline-flex items-center justify-center gap-2 min-h-12 px-5 rounded-[8px] text-[15px] font-semibold'

  return (
    <div className="max-w-md mx-auto">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={trackCover(track)} alt="" className="w-full aspect-square rounded-[10px] object-cover bg-surface-container-lowest" />
      <h1 className="mt-5 text-[22px] font-extrabold text-on-surface">{track.title}</h1>
      <p className="text-[14px] text-on-surface-variant">{trackArtist(track)}</p>
      <p className="mt-1 text-[12px] text-on-surface-variant">재생 {fmtCount(track.play_count)} · 좋아요 {fmtCount(likeCount(track))}</p>
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" onClick={play} className={`${btn} flex-1 bg-primary text-on-primary`}>
          {active && isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current" />}
          {active && isPlaying ? '일시정지' : '재생'}
        </button>
        <button type="button" onClick={() => toggleLike(track)} className={`${btn} bg-surface-container-high text-on-surface`} aria-label={liked ? '좋아요 취소' : '좋아요'}>
          <Heart className={`w-5 h-5 ${liked ? 'fill-current text-primary' : ''}`} />
        </button>
        <button type="button" onClick={() => shareTrack(track, toast)} className={`${btn} bg-surface-container-high text-on-surface`} aria-label="공유">
          <Share2 className="w-5 h-5" />
        </button>
      </div>
      <section className="mt-8">
        <h2 className="text-[16px] font-bold text-on-surface mb-2">가사</h2>
        {lines.length === 0 ? (
          <p className="text-[14px] text-on-surface-variant">등록된 가사가 없어요</p>
        ) : (
          <div>
            {lines.map((l, i) =>
              l.text === '' ? <div key={i} className="h-3" /> : (
                <p key={i} className={l.section ? 'text-[12px] text-on-surface-variant/70 mt-3' : 'text-[15px] leading-relaxed text-on-surface'}>{l.text}</p>
              )
            )}
          </div>
        )}
      </section>
    </div>
  )
}
