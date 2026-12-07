'use client'

import { ArrowDown, ArrowUp, Heart, MoreHorizontal, Play } from 'lucide-react'
import { usePlayerStore } from '@/stores/playerStore'
import { useLite } from './LiteContext'
import { fmtCount, trackArtist, trackCover } from '@/lib/lite/format'
import type { Track } from '@/types/music'

function Change({ value, isNew }: { value: number | null | undefined; isNew: boolean }) {
  if (value === null || value === undefined) {
    return isNew ? <span className="text-[10px] font-bold text-primary">NEW</span> : <span className="text-[12px] text-on-surface-variant/60">-</span>
  }
  if (value > 0) return <span className="inline-flex items-center text-[11px] font-bold text-primary"><ArrowUp className="w-3 h-3" />{value}</span>
  if (value < 0) return <span className="inline-flex items-center text-[11px] font-bold text-[var(--cm-brand-blue)]"><ArrowDown className="w-3 h-3" />{Math.abs(value)}</span>
  return <span className="text-[12px] text-on-surface-variant/60">-</span>
}

interface Props {
  track: Track
  queue: Track[]
  rank?: number
  /** 차트: 변동(null 은 신곡이거나 변동 없음) */
  change?: number | null
  showChange?: boolean
  plays?: number
  /** 재생수·좋아요 대신 오른쪽에 보일 짧은 문구(인기급상승 증가량 등) */
  note?: string
}

/** 곡 한 줄 — 줄 탭=재생, ⋯=곡 메뉴 */
export function TrackRow({ track, queue, rank, change, showChange, plays, note }: Props) {
  const { likeCount, isLiked, openMenu } = useLite()
  const current = usePlayerStore((s) => s.currentTrack)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const active = current?.id === track.id
  const isNew = !!track.created_at && Date.now() - new Date(track.created_at).getTime() < 7 * 86400000

  const play = () => {
    const s = usePlayerStore.getState()
    if (active) s.togglePlay()
    else s.playTrack(track, queue)
  }

  return (
    <div className="flex items-center gap-1 min-h-16 border-b border-outline-variant/60 last:border-b-0">
      {rank !== undefined && (
        <div className="w-9 shrink-0 flex flex-col items-center justify-center leading-tight">
          <span className={`text-[15px] font-bold tabular-nums ${rank <= 3 ? 'text-primary' : 'text-on-surface'}`}>{rank}</span>
          {showChange && <Change value={change} isNew={isNew} />}
        </div>
      )}
      <button type="button" onClick={play} className="flex items-center gap-3 flex-1 min-w-0 min-h-14 py-1 text-left" aria-label={`${track.title} 재생`}>
        <span className="relative w-12 h-12 shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={trackCover(track)} alt="" loading="lazy" className="w-12 h-12 rounded-[6px] object-cover bg-surface-container-lowest" />
          {active && (
            <span className={`lite-eq absolute inset-0 rounded-[6px] bg-background/60 flex items-end justify-center gap-[3px] pb-3 ${isPlaying ? 'is-on' : ''}`} aria-hidden>
              {[0, 1, 2, 3].map((i) => <i key={i} className="block w-[3px] rounded-full bg-primary" style={{ animationDelay: `${[-0.2, -0.7, -0.4, -0.9][i]}s` }} />)}
              <style>{`.lite-eq i{height:6px}.lite-eq.is-on i{animation:lite-eq 1s ease-in-out infinite alternate}@keyframes lite-eq{0%{height:5px}50%{height:20px}100%{height:9px}}.lite-eq.is-on i:nth-child(2){animation-duration:.8s}.lite-eq.is-on i:nth-child(3){animation-duration:1.15s}.lite-eq.is-on i:nth-child(4){animation-duration:.9s}@media (prefers-reduced-motion:reduce){.lite-eq.is-on i{animation:none;height:14px}}`}</style>
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block text-[14px] font-semibold truncate ${active ? 'text-primary' : 'text-on-surface'}`}>{track.title}</span>
          <span className="block text-[12px] text-on-surface-variant truncate">{trackArtist(track)}</span>
        </span>
      </button>
      {note ? (
        <span className="shrink-0 text-[12px] font-semibold text-primary pr-1">{note}</span>
      ) : plays !== undefined || track.like_count !== undefined ? (
        <span className="shrink-0 flex flex-col items-end text-[11px] text-on-surface-variant leading-tight pr-1 tabular-nums">
          <span className="inline-flex items-center gap-1"><Play className="w-3 h-3" />{fmtCount(plays ?? track.play_count)}</span>
          <span className="inline-flex items-center gap-1"><Heart className={`w-3 h-3 ${isLiked(track.id) ? 'fill-current text-primary' : ''}`} />{fmtCount(likeCount(track))}</span>
        </span>
      ) : null}
      <button type="button" onClick={() => openMenu(track)} className="inline-flex items-center justify-center min-h-11 min-w-11 rounded-[8px] text-on-surface-variant hover:bg-surface-container-high" aria-label="더보기">
        <MoreHorizontal className="w-5 h-5" />
      </button>
    </div>
  )
}
