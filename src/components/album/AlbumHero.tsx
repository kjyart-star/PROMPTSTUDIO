'use client'

import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { Check, Heart, Pause, Play, Share2, Shuffle, User } from 'lucide-react'
import { CoverImg } from '@/components/common/CoverImg'
import { shareAlbum } from '@/lib/share/track'
import { albumText, formatTotalTime, LOCALE, type AlbumKind, type AlbumLang } from './albumText'

export interface AlbumHeroProps {
  kind: AlbumKind
  title: string
  coverUrl?: string | null
  /** 표지 그림 대신 그릴 것(「좋아요 표시한 음악」처럼 표지가 없는 목록) */
  cover?: ReactNode
  /** 여러 가수가 섞인 목록이면 넘기지 않는다. slug 가 없으면 링크 없이 이름만 */
  artist?: { name: string; slug?: string | null; avatarUrl?: string | null } | null
  year?: number | null
  trackCount: number
  /** 모르면 null — 표시하지 않는다 */
  durationSec?: number | null
  genre?: string | null
  /** 실제 재생수 합계. 0 이거나 모르면 표시하지 않는다 */
  plays?: number | null
  description?: string | null
  lang?: AlbumLang
  /** 이 목록의 곡이 지금 재생 중인가 */
  isPlaying: boolean
  onPlayAll: () => void
  onShuffle?: () => void
  liked?: boolean
  onToggleLike?: () => void
  /** 공유할 `/music` 아래 경로. 공개된 것만 넘긴다 — 앨범·플레이리스트는 `/m/a/{id}` */
  sharePath?: string | null
  /** 주인에게만 보이는 관리 버튼(공개·편집·삭제 등) */
  actions?: ReactNode
}

const ICON_BUTTON =
  'inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors focus-visible:border-white'

export function AlbumHero({
  kind, title, coverUrl, cover, artist, year, trackCount, durationSec, genre, plays, description, lang = 'KO',
  isPlaying, onPlayAll, onShuffle, liked = false, onToggleLike, sharePath, actions,
}: AlbumHeroProps) {
  const t = albumText(lang)
  const [expanded, setExpanded] = useState(false)
  const [shareMsg, setShareMsg] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  const facts = [
    year ? t.year(year) : null,
    t.songs(trackCount),
    durationSec ? formatTotalTime(durationSec, lang) : null,
    genre || null,
    plays ? t.playCount(plays.toLocaleString(LOCALE[lang])) : null,
  ].filter((v): v is string => !!v)

  const share = () => {
    if (!sharePath) return
    void shareAlbum({ path: sharePath, title, artist: artist?.name }, (m) => {
      setShareMsg(m)
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setShareMsg(''), 2000)
    })
  }

  const longDescription = !!description && (description.length > 160 || description.split('\n').length > 3)

  return (
    // isolate: 안쪽 겹침 순서가 바깥(위 검색줄)으로 새지 않게 한다
    <section aria-label={title} className="@container relative isolate w-full rounded-[10px] bg-surface-container-low">
      {/* 표지를 크게 흐린 배경 — 흰 표지에서도 글자가 읽히도록 어둡게 누른다 */}
      <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden rounded-[10px]">
        {!cover && (
          <CoverImg src={coverUrl} className="h-full w-full scale-125 object-cover blur-[44px] brightness-[.5] saturate-[1.35]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/65 to-black/25" />
      </div>

      <div className="flex flex-col gap-6 p-5 @lg:flex-row @lg:items-center @lg:p-6 @2xl:gap-8 @2xl:p-8 @4xl:items-end">
        <div className="relative mx-auto aspect-square w-full max-w-[212px] shrink-0 overflow-hidden rounded-[8px] bg-surface-container shadow-[0_18px_40px_rgba(0,0,0,.45)] @lg:mx-0 @lg:w-40 @xl:w-48 @2xl:w-56 @2xl:max-w-none @4xl:w-[272px]">
          {cover ?? <CoverImg src={coverUrl} alt={title} className="h-full w-full object-cover" />}
        </div>

        <div className="min-w-0 flex-1 text-left">
          <p className="text-[13px] font-semibold text-white/85">{t.kind[kind]}</p>
          <h1 className="mt-1 text-balance break-keep text-[28px] font-extrabold leading-[1.15] tracking-tight text-white [overflow-wrap:anywhere] @xl:text-[30px] @2xl:text-[34px] @4xl:text-[46px]">
            {/* 낱말 단위로만 줄을 바꾼다 — 「K-힙합」이 붙임표에서 갈라지지 않게 */}
            {title.split(' ').map((word, i) => (
              <Fragment key={i}>{i > 0 && ' '}<span className="inline-block max-w-full">{word}</span></Fragment>
            ))}
          </h1>

          {artist && (
            <div className="mt-4 flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-black/40 text-white/70">
                {artist.avatarUrl ? <CoverImg src={artist.avatarUrl} className="h-full w-full object-cover" /> : <User className="h-4 w-4" />}
              </span>
              {artist.slug ? (
                <Link href={`/artists/${encodeURIComponent(artist.slug)}`} className="truncate text-[15px] font-bold text-white hover:underline focus-visible:underline">
                  {artist.name}
                </Link>
              ) : (
                <span className="truncate text-[15px] font-bold text-white">{artist.name}</span>
              )}
            </div>
          )}

          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-medium tabular-nums text-white/85">
            {facts.map((f) => <li key={f}>{f}</li>)}
          </ul>

          {description && (
            <div className="mt-3 max-w-[62ch] text-[13px] leading-relaxed text-white/80">
              <p className={`whitespace-pre-line text-pretty break-keep [overflow-wrap:anywhere] ${expanded ? '' : 'line-clamp-3'}`}>{description}</p>
              {longDescription && (
                <button type="button" onClick={() => setExpanded(!expanded)} aria-expanded={expanded} className="mt-1 cursor-pointer font-semibold text-white hover:underline">
                  {expanded ? t.less : t.more}
                </button>
              )}
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onPlayAll}
              disabled={trackCount === 0}
              className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-primary px-6 text-[14px] font-bold text-[#0b0c0b] transition-[filter] hover:brightness-115 focus-visible:brightness-125 disabled:cursor-default disabled:opacity-50"
            >
              {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
              {isPlaying ? t.pause : t.playAll}
            </button>
            {onShuffle && trackCount > 1 && (
              <button
                type="button"
                onClick={onShuffle}
                title={t.shuffle}
                className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full border border-white/25 text-[14px] font-bold text-white transition-colors hover:bg-white/10 focus-visible:border-white @min-[624px]:w-auto @min-[624px]:px-5"
              >
                <Shuffle className="h-4 w-4" />
                {/* 좁은 폭에서는 아이콘만 — 버튼이 한 줄에 들어가게 */}
                <span className="sr-only @min-[624px]:not-sr-only">{t.shuffle}</span>
              </button>
            )}
            {onToggleLike && (
              <button
                type="button"
                onClick={onToggleLike}
                aria-pressed={liked}
                aria-label={liked ? t.unlike : t.like}
                title={liked ? t.unlike : t.like}
                className={`${ICON_BUTTON} ${liked ? 'border-white bg-white text-[#0b0c0b]' : 'border-white/25 text-white hover:bg-white/10'}`}
              >
                <Heart className={`h-[18px] w-[18px] ${liked ? 'fill-current' : ''}`} />
              </button>
            )}
            {sharePath && (
              <span className="relative inline-flex">
                <button type="button" onClick={share} aria-label={t.share} title={t.share} className={`${ICON_BUTTON} border-white/25 text-white hover:bg-white/10`}>
                  {shareMsg ? <Check className="h-[18px] w-[18px]" /> : <Share2 className="h-[18px] w-[18px]" />}
                </button>
                {shareMsg && (
                  <span role="status" className="pointer-events-none absolute bottom-full right-0 mb-1.5 whitespace-nowrap rounded-md bg-surface-container-highest px-2.5 py-1.5 text-[12px] font-semibold text-on-surface">
                    {shareMsg}
                  </span>
                )}
              </span>
            )}
            {actions && <div className="flex flex-wrap gap-2 @4xl:ml-auto">{actions}</div>}
          </div>
        </div>
      </div>
    </section>
  )
}
