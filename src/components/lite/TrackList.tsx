'use client'

import { Play } from 'lucide-react'
import { TrackRow } from './TrackRow'
import { usePlayerStore } from '@/stores/playerStore'
import type { Track } from '@/types/music'

/** 곡 목록 + 전체 듣기. 순위·변동·재생수가 있는 항목(차트)도 같은 모양으로 그린다. */
export interface ListItem {
  track: Track
  rank?: number
  change?: number | null
  plays?: number
  note?: string
}

export function TrackList({ items, showChange, listenAll }: { items: ListItem[]; showChange?: boolean; listenAll?: boolean }) {
  const queue = items.map((i) => i.track)
  return (
    <div>
      {listenAll && items.length > 0 && (
        <button
          type="button"
          onClick={() => usePlayerStore.getState().playTrack(queue[0], queue)}
          className="inline-flex items-center gap-2 min-h-11 px-4 mb-2 rounded-[8px] bg-primary text-on-primary text-[14px] font-semibold"
        >
          <Play className="w-4 h-4 fill-current" />전체 듣기
        </button>
      )}
      {items.map((it) => (
        <TrackRow key={it.track.id} track={it.track} queue={queue} rank={it.rank} change={it.change} showChange={showChange} plays={it.plays} note={it.note} />
      ))}
    </div>
  )
}
