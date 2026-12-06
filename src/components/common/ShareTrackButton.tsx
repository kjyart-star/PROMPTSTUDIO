'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, Share2 } from 'lucide-react'
import type { Track } from '@/types/music'
import { shareTrack } from '@/lib/share/track'

export interface ShareTarget {
  id: string
  title: string
  artist?: string | null
}

interface Props {
  track: ShareTarget
  /** 버튼 바깥 모양(위치·배경). 기본은 44px 터치 영역의 아이콘 버튼 */
  className?: string
  iconClassName?: string
  /** 글자 라벨을 같이 보일 때 */
  label?: string
}

/** 곡 어디서든 쓰는 공유 아이콘 버튼 — 공용 shareTrack(공유 시트 우선, 없으면 링크 복사) */
export function ShareTrackButton({ track, className, iconClassName = 'h-4 w-4', label }: Props) {
  const [msg, setMsg] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  const onClick = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    const t = { id: track.id, title: track.title, album: { artist: { name: track.artist || 'Suno AI' } } } as unknown as Track
    void shareTrack(t, (m) => {
      setMsg(m)
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setMsg(''), 2000)
    })
  }

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        onClick={onClick}
        aria-label="공유"
        title="공유"
        className={className ?? 'inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-on-surface-variant transition-colors hover:text-primary'}
      >
        {msg ? <Check className={`${iconClassName} text-primary`} /> : <Share2 className={iconClassName} />}
        {label && <span>{label}</span>}
      </button>
      {msg && (
        <span role="status" className="pointer-events-none absolute right-0 top-full z-50 mt-1 whitespace-nowrap rounded-md bg-surface-container-highest px-2 py-1 text-[11px] font-semibold text-on-surface shadow-lg">
          {msg}
        </span>
      )}
    </span>
  )
}
