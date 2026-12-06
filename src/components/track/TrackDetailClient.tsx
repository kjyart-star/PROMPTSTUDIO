'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ReportSongButton } from './ReportSongButton'
import { Play, Pause, Share2, Check, Music, Heart, Headphones, Trophy } from 'lucide-react'
import { usePlayerStore } from '@/stores/playerStore'
import { createClient } from '@/lib/supabase/client'
import { categoryLabel } from '@/lib/charts/categories'
import { tagHref } from '@/lib/tracks/tags'
import { hasCredits } from '@/lib/tracks/credit'
import type { TrackDetail } from '@/lib/tracks/loadTrackDetail'
import type { Track } from '@/types/music'
import { ShareTrackButton } from '@/components/common/ShareTrackButton'
import { TrackLevelGauge } from './TrackLevelGauge'
import { shareTrack, trackShareUrl } from '@/lib/share/track'

const fmt = (n: number) => n.toLocaleString('ko-KR')

export function TrackDetailClient({ detail }: { detail: TrackDetail }) {
  const { currentTrack, isPlaying, playTrack, togglePlay, setNowPlayingOpen } = usePlayerStore()
  const [copied, setCopied] = useState(false)
  const isCurrent = currentTrack?.id === detail.id

  const toTrack = (fileUrl: string, raw?: string): Track => ({
    id: detail.id,
    album_id: 'loose',
    track_number: 1,
    title: detail.title,
    duration_sec: detail.durationSec,
    file_url: fileUrl,
    ...(raw ? { raw_file_url: raw } : {}),
    file_size: null,
    waveform_data: null,
    lyrics: detail.lyrics || null,
    style_prompt: detail.style || null,
    bpm: null,
    song_key: null,
    prompt_meta: null,
    play_count: detail.plays,
    like_count: detail.likes,
    status: 'published',
    created_at: detail.createdAt,
    updated_at: detail.createdAt,
    image_url: detail.coverUrl || '',
    album: {
      id: `suno-album-${detail.id}`, slug: 'loose', artist_id: detail.artist.slug || '', title: detail.title,
      release_type: 'single', cover_url: detail.coverUrl, release_date: null, genres: detail.tags.slice(0, 1), moods: [],
      description: null, status: 'published', generation_tool: null, total_plays: 0, total_likes: 0,
      created_at: detail.createdAt, updated_at: detail.createdAt,
      artist: {
        id: detail.artist.slug || 'suno-ai', slug: detail.artist.slug || 'suno-ai', name: detail.artist.name, bio: null,
        avatar_url: detail.artist.avatarUrl, banner_url: null, links: null, is_ai_generated: true, owner_user_id: null,
        created_at: detail.createdAt, updated_at: detail.createdAt,
      },
    },
  })

  const handlePlay = async () => {
    setNowPlayingOpen(true)
    if (isCurrent) { togglePlay(); return }
    if (!detail.fileUrl) return
    if (detail.fileUrl.startsWith('http')) { playTrack(toTrack(detail.fileUrl), [toTrack(detail.fileUrl)]); return }
    try {
      const { data, error } = await createClient().storage.from('tracks').createSignedUrl(detail.fileUrl, 3600)
      if (error) throw error
      const t = toTrack(data.signedUrl, detail.fileUrl)
      playTrack(t, [t])
    } catch {
      alert('음원 재생 주소를 발급받지 못했습니다.')
    }
  }

  const handleShare = () => {
    const t = { id: detail.id, title: detail.title, album: { artist: { name: detail.artist.name } } } as unknown as Track
    void shareTrack(t, (msg) => {
      if (msg.includes('못했')) { window.prompt('이 주소를 복사해 공유하세요', trackShareUrl(detail.id)); return }
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  const { credits } = detail

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-10 sm:px-8">
      <section className="flex flex-col gap-6 sm:flex-row">
        <div className="aspect-square w-full max-w-[280px] shrink-0 overflow-hidden rounded-2xl border border-outline-variant/20 bg-surface-container-lowest">
          {detail.coverUrl ? (
            <img src={detail.coverUrl} alt={`${detail.title} 커버`} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center"><Music className="h-10 w-10 text-on-surface-variant/40" /></div>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-4">
          <div>
            <h1 className="break-words text-2xl font-black text-on-surface sm:text-3xl">{detail.title}</h1>
            <p className="mt-1 text-sm text-on-surface-variant">
              {detail.artist.slug ? (
                <Link href={`/artists/${encodeURIComponent(detail.artist.slug)}`} className="font-semibold hover:text-primary hover:underline">{detail.artist.name}</Link>
              ) : (
                <span className="font-semibold">{detail.artist.name}</span>
              )}
              <span className="mx-1.5 text-on-surface-variant/40">·</span>
              {detail.createdAt.slice(0, 10)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-on-surface-variant">
            <span className="inline-flex items-center gap-1"><Headphones className="h-3.5 w-3.5" />재생 {fmt(detail.plays)}</span>
            <span className="inline-flex items-center gap-1"><Heart className="h-3.5 w-3.5" />좋아요 {fmt(detail.likes)}</span>
            {detail.weekRank && (
              <span className="inline-flex items-center gap-1 font-semibold text-primary">
                <Trophy className="h-3.5 w-3.5" />이번 주 차트 {detail.weekRank.rank}위 · 청취자 {fmt(detail.weekRank.listeners)}명
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={handlePlay}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-[#090909] transition-all hover:scale-105 active:scale-95"
            >
              {isCurrent && isPlaying ? <Pause className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current" />}
              {isCurrent && isPlaying ? '일시정지' : '재생'}
            </button>
            <button
              onClick={handleShare}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-outline-variant/20 bg-surface-container-lowest px-4 py-2.5 text-xs font-bold text-on-surface transition-all hover:border-primary/40 active:scale-95"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-primary" /> : <Share2 className="h-3.5 w-3.5" />}
              {copied ? '링크를 복사했어요' : '공유하기'}
            </button>
            <ReportSongButton songId={detail.id} />
          </div>

          {(detail.tags.length > 0 || detail.categories.length > 0) && (
            <div className="flex flex-wrap gap-2" aria-label="태그">
              {detail.categories.map((c) => (
                <Link key={c} href={`/charts?category=${c}`} className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary hover:bg-primary/20">
                  {categoryLabel(c)}
                </Link>
              ))}
              {detail.tags.map((t) => (
                <Link key={t} href={tagHref(t)} className="rounded-full border border-outline-variant/15 bg-surface-container-low px-3 py-1 text-xs font-semibold text-on-surface-variant hover:border-primary/40 hover:text-on-surface">
                  #{t}
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      <TrackLevelGauge plays={detail.plays} likes={detail.likes} />

      {hasCredits(credits) && (
        <section aria-label="크레딧" className="rounded-xl border border-outline-variant/10 bg-surface-container-low p-4">
          <h2 className="mb-2 text-sm font-bold text-on-surface">크레딧</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
            {credits.tools.length > 0 && (<><dt className="text-on-surface-variant/70">만든 도구</dt><dd className="text-on-surface">{credits.tools.join(', ')}{credits.madeHere ? ' · 쿠키뮤직에서 만든 AI 곡' : ''}</dd></>)}
            {credits.lyricist && (<><dt className="text-on-surface-variant/70">작사</dt><dd className="text-on-surface">{credits.lyricist}</dd></>)}
            {credits.composer && (<><dt className="text-on-surface-variant/70">작곡</dt><dd className="text-on-surface">{credits.composer}</dd></>)}
            {credits.arranger && (<><dt className="text-on-surface-variant/70">편곡</dt><dd className="text-on-surface">{credits.arranger}</dd></>)}
          </dl>
        </section>
      )}

      {detail.style && (
        <section aria-label="스타일">
          <h2 className="mb-2 text-sm font-bold text-on-surface">스타일</h2>
          <p className="break-words text-xs leading-relaxed text-on-surface-variant">{detail.style}</p>
        </section>
      )}

      {detail.lyrics && (
        <section aria-label="가사">
          <h2 className="mb-2 text-sm font-bold text-on-surface">가사</h2>
          <p className="whitespace-pre-wrap break-words text-sm leading-7 text-on-surface-variant">{detail.lyrics}</p>
        </section>
      )}

      {detail.others.length > 0 && (
        <section aria-label="같은 아티스트의 다른 곡">
          <h2 className="mb-3 text-sm font-bold text-on-surface">{detail.artist.name}의 다른 곡</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {detail.others.map((o) => (
              <li key={o.id} className="relative">
                <Link href={`/tracks/${o.id}`} className="group block">
                  <div className="aspect-square overflow-hidden rounded-xl border border-outline-variant/15 bg-surface-container-lowest">
                    {o.coverUrl ? <img src={o.coverUrl} alt="" className="h-full w-full object-cover transition-transform group-hover:scale-105" /> : <div className="flex h-full items-center justify-center"><Music className="h-6 w-6 text-on-surface-variant/40" /></div>}
                  </div>
                  <span className="mt-1.5 block truncate text-xs font-semibold text-on-surface group-hover:text-primary">{o.title}</span>
                </Link>
                <ShareTrackButton track={{ id: o.id, title: o.title, artist: detail.artist.name }} className="absolute right-1 top-1 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-background/70 text-on-surface hover:text-primary" />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
