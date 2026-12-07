'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ChevronDown, Play, Search as SearchIcon, Users } from 'lucide-react'
import { usePlayerStore } from '@/stores/playerStore'
import { TrackList } from './TrackList'
import { Empty } from './Section'
import type { ChartItem } from '@/lib/lite/data'

/** 쿠키뮤직 차트(/charts)와 같은 장르 목록·한글 표기 */
const GENRES: [string, string][] = [
  ['All', '전체'], ['K-Pop', '케이팝'], ['Pop', '팝'], ['Hip Hop', '힙합'], ['R&B', '알앤비'], ['Dance', '댄스'],
  ['Electronic', '일렉트로닉'], ['Rock', '록'], ['Indie Rock', '인디 록'], ['J-Pop', '제이팝'], ['City Pop', '시티팝'],
  ['Jazz', '재즈'], ['Classical', '클래식'], ['Ambient', '앰비언트'], ['Chill', '칠'], ['Soundtrack', '사운드트랙'],
  ['Animation', '애니메이션'], ['Trot', '트로트'], ['Blues', '블루스'], ['Country', '컨트리'], ['Latin', '라틴'],
  ['Afrobeats', '아프로비츠'], ['Shoegaze', '슈게이즈'], ['Experimental', '실험음악'], ['Alternative', '얼터너티브'],
  ['Folk', '포크'], ['House', '하우스'], ['Punk', '펑크'], ['Reggae', '레게'], ['Hyperpop', '하이퍼팝'], ['Metal', '메탈'],
  ['Funk Soul', '펑크 소울'], ['Gospel', '가스펠'], ['Podcasts', '팟캐스트'], ['Other', '기타'],
]
const PERIODS: [string, string][] = [['realtime', '실시간'], ['daily', '일간'], ['weekly', '주간'], ['monthly', '월간'], ['rising', '급상승']]

const chip = (on: boolean) =>
  `inline-flex items-center justify-center min-h-11 px-4 rounded-[8px] text-[14px] font-semibold border ${on ? 'bg-primary text-on-primary border-primary' : 'bg-surface-container-low text-on-surface-variant border-outline-variant'}`

export function ChartView({ items, period, date }: { items: ChartItem[]; period: string; date: string | null }) {
  const [genre, setGenre] = useState('All')
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')

  const filtered = items.filter((it) => {
    const al: any = it.track.album
    if (genre !== 'All' && !(al?.genres || []).some((g: string) => g.toLowerCase() === genre.toLowerCase())) return false
    const s = q.trim().toLowerCase()
    if (s) {
      const hit = it.track.title?.toLowerCase().includes(s) || al?.artist?.name?.toLowerCase().includes(s) || al?.title?.toLowerCase().includes(s)
      if (!hit) return false
    }
    return true
  })
  const genreLabel = GENRES.find(([k]) => k === genre)?.[1] || genre

  return (
    <div>
      {/* 1줄: 기간(한 줄 고정, 같은 폭) */}
      <div className="flex gap-1 mb-2 p-1 rounded-[10px] bg-surface-container-low border border-outline-variant">
        {PERIODS.map(([k, label]) => (
          <Link
            key={k} href={`/m/chart?type=${k}`} replace
            className={`flex-1 inline-flex items-center justify-center min-h-10 rounded-[8px] text-[13px] font-semibold whitespace-nowrap ${k === period ? 'bg-primary text-on-primary' : 'text-on-surface-variant'}`}
          >{label}</Link>
        ))}
      </div>
      {/* 2줄: 장르 · 찾기 · 아티스트 차트 · 전체 듣기 */}
      <div className="flex gap-2 mb-3">
        <button type="button" onClick={() => setOpen((v) => !v)} className={`${chip(genre !== 'All')} px-3 shrink-0`} aria-expanded={open} aria-label={`장르: ${genreLabel}`}>
          {genre === 'All' ? '장르' : genreLabel}<ChevronDown className={`w-4 h-4 ml-1 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        <label className="flex items-center gap-2 flex-1 min-w-0 min-h-11 px-3 rounded-[8px] bg-surface-container-low border border-outline-variant">
          <SearchIcon className="w-4 h-4 shrink-0 text-on-surface-variant" />
          <input
            value={q} onChange={(e) => setQ(e.target.value)} placeholder="제목·아티스트"
            className="flex-1 min-w-0 bg-transparent text-[14px] text-on-surface outline-none placeholder:text-on-surface-variant"
          />
        </label>
        <Link href="/m/chart/artists" className={`${chip(false)} w-11 px-0 shrink-0`} aria-label="아티스트 차트" title="아티스트 차트">
          <Users className="w-5 h-5" />
        </Link>
        {filtered.length > 0 && (
          <button
            type="button" aria-label="전체 듣기" title="전체 듣기"
            onClick={() => { const q2 = filtered.map((c) => c.track); usePlayerStore.getState().playTrack(q2[0], q2) }}
            className="inline-flex items-center justify-center w-11 min-h-11 shrink-0 rounded-[8px] bg-primary text-on-primary"
          >
            <Play className="w-5 h-5 fill-current" />
          </button>
        )}
      </div>
      {open && (
        <div className="flex flex-wrap gap-2 mb-4">
          {GENRES.map(([k, label]) => (
            <button key={k} type="button" onClick={() => { setGenre(k); setOpen(false) }} className={chip(k === genre)}>{label}</button>
          ))}
        </div>
      )}
      {date && <p className="text-[12px] text-on-surface-variant mb-2">마지막 업데이트 {date}</p>}
      {filtered.length === 0 ? (
        <Empty>{period === 'rising' ? '아직 급상승한 곡이 없어요' : period === 'realtime' ? '아직 실시간 차트에 오른 곡이 없어요' : '조건에 맞는 곡이 없어요'}</Empty>
      ) : (
        <TrackList
          showChange
          items={filtered.map((c) => ({
            track: c.track, rank: c.rank, change: c.rank_change, plays: c.play_count,
            note: period === 'rising' && c.rising_gain !== undefined ? `+${c.rising_gain}명` : period === 'realtime' && c.listeners ? `${c.listeners}명` : undefined,
          }))}
        />
      )}
    </div>
  )
}
