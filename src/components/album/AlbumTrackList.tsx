'use client'

import { Fragment, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { FileText, Heart, Pause, Play } from 'lucide-react'
import type { Track } from '@/types/music'
import { CoverImg } from '@/components/common/CoverImg'
import { AudioDuration } from '@/components/player/AudioDuration'
import { formatDuration } from '@/lib/channels/topTracks'
import { albumText, LOCALE, type AlbumLang } from './albumText'

export interface AlbumTrackListProps {
  /** 보여 줄 순서 그대로. 가수는 track.album.artist, 길이는 duration_sec(모르면 null) */
  tracks: Track[]
  /** 곡 표지가 없거나 못 불러올 때 대신 보이는 그림 */
  albumCoverUrl?: string | null
  /** 「앨범」 칸에 적을 이름. 없으면 track.album.title */
  albumTitle?: string
  /** 날짜 칸 이름. 기본은 「추가한 날」 */
  addedLabel?: string
  currentTrackId?: string | null
  isPlaying: boolean
  onPlay: (track: Track, index: number) => void
  isLiked: (track: Track) => boolean
  onToggleLike: (track: Track) => void
  /** 줄 끝 버튼들(공유·내려받기·더보기 메뉴) */
  renderActions?: (track: Track, index: number) => ReactNode
  /** 줄 끝 버튼 칸의 폭 — 버튼 수에 맞춘 tailwind 폭 클래스 */
  actionsClassName?: string
  showAlbum?: boolean
  showAdded?: boolean
  /** 가사가 있는 곡에 펼쳐 보기 버튼을 단다 */
  showLyrics?: boolean
  lang?: AlbumLang
}

// 제목·앨범·날짜는 남는 폭을 4:3:2 로 나눠 가져 칸이 폭 전체에 퍼진다
const COL = {
  index: 'w-5 shrink-0 text-center @xl:w-7',
  title: 'min-w-0 flex-[4_1_0%]',
  album: 'hidden min-w-0 flex-[3_1_0%] truncate @3xl:block',
  added: 'hidden min-w-24 flex-[2_1_0%] @3xl:block',
  plays: 'hidden w-12 shrink-0 text-right @xl:block @5xl:w-16',
  likes: 'w-7 shrink-0 @xl:w-12 @5xl:w-16',
  duration: 'w-10 shrink-0 text-right',
}

export function AlbumTrackList({
  tracks, albumCoverUrl, currentTrackId, isPlaying, onPlay, isLiked, onToggleLike,
  renderActions, actionsClassName = 'w-8', showAlbum, showAdded, showLyrics, lang = 'KO', albumTitle, addedLabel,
}: AlbumTrackListProps) {
  const t = albumText(lang)
  const [openLyricsId, setOpenLyricsId] = useState<string | null>(null)
  const coverOf = (tr: Track) => tr.image_url || tr.album?.cover_url || null
  const addedOn = (tr: Track) => (tr.created_at ? new Date(tr.created_at).toLocaleDateString(LOCALE[lang]) : '')
  const num = (n: number | null | undefined) => (n || 0).toLocaleString(LOCALE[lang])

  return (
    <div className="@container w-full">
      <div aria-hidden className="hidden items-center gap-3 border-b border-outline-variant px-3 pb-2 text-[12px] font-medium text-outline @xl:flex">
        <span className={COL.index}>#</span>
        <span className={COL.title}>{t.title}</span>
        {showAlbum && <span className={COL.album}>{t.album}</span>}
        {showAdded && <span className={COL.added}>{addedLabel ?? t.added}</span>}
        <span className={COL.plays}>{t.plays}</span>
        <span className={`${COL.likes} text-right`}>{t.likes}</span>
        <span className={COL.duration}>{t.duration}</span>
        {renderActions && <span className={`shrink-0 ${actionsClassName}`} />}
      </div>

      <ol className="flex flex-col @xl:mt-1.5">
        {tracks.map((track, i) => {
          const isCurrent = !!currentTrackId && currentTrackId === track.id
          const playing = isCurrent && isPlaying
          const liked = isLiked(track)
          const artist = track.album?.artist
          return (
            <Fragment key={track.id}>
              <li
                data-testid="album-track-row"
                aria-current={isCurrent || undefined}
                className={`group/row flex min-h-[60px] items-center gap-2 rounded-[8px] px-1 py-2 transition-colors @xl:gap-3 @xl:px-3 ${isCurrent ? 'bg-white/[.07]' : 'hover:bg-white/5'}`}
              >
                <button
                  type="button"
                  onClick={() => onPlay(track, i)}
                  aria-label={playing ? t.pauseSong(track.title) : t.playSong(track.title)}
                  className={`group/play flex h-9 cursor-pointer items-center justify-center text-[14px] tabular-nums ${COL.index} ${isCurrent ? 'text-primary' : 'text-outline'}`}
                >
                  <span className="group-hover/row:hidden group-focus-visible/play:hidden">
                    {playing ? (
                      <span className="flex h-3.5 items-end gap-[2px]">
                        <span className="h-full w-[3px] rounded-sm bg-primary animate-eq-1" />
                        <span className="h-full w-[3px] rounded-sm bg-primary animate-eq-2" />
                        <span className="h-full w-[3px] rounded-sm bg-primary animate-eq-3" />
                      </span>
                    ) : (
                      <span data-testid="album-track-number">{i + 1}</span>
                    )}
                  </span>
                  <span className="hidden text-white group-hover/row:block group-focus-visible/play:block">
                    {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
                  </span>
                </button>

                <div className={`flex items-center gap-3 ${COL.title}`}>
                  {/* 키보드·읽기 도구는 번호 자리 버튼을 쓴다 */}
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-hidden
                    onClick={() => onPlay(track, i)}
                    className="group/cover relative h-10 w-10 shrink-0 cursor-pointer overflow-hidden rounded-[6px] bg-surface-container @xl:h-11 @xl:w-11"
                  >
                    <CoverImg src={coverOf(track)} fallbackSrc={albumCoverUrl} loading="lazy" className="h-full w-full object-cover" />
                    <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-white opacity-0 transition-opacity group-hover/cover:opacity-100">
                      {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
                    </span>
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-1">
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => onPlay(track, i)}
                        title={track.title}
                        className={`min-w-0 cursor-pointer truncate text-left text-[15px] font-semibold leading-5 ${isCurrent ? 'text-primary' : 'text-on-surface'}`}
                      >
                        {track.title}
                      </button>
                      {showLyrics && track.lyrics && (
                        <button
                          type="button"
                          onClick={() => setOpenLyricsId(openLyricsId === track.id ? null : track.id)}
                          aria-expanded={openLyricsId === track.id}
                          aria-label={t.lyrics}
                          title={t.lyrics}
                          // 줄마다 늘어서지 않게 그 줄에 올렸을 때만 보인다(터치 화면은 항상)
                          className="-my-1 shrink-0 cursor-pointer rounded p-1 text-outline hover:text-white focus-visible:text-white pointer-fine:opacity-0 pointer-fine:group-hover/row:opacity-100 pointer-fine:focus-visible:opacity-100 pointer-fine:aria-expanded:opacity-100"
                        >
                          <FileText className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="flex min-w-0 items-center gap-3 text-[13px] leading-[18px] text-outline">
                      {artist?.name && (artist.slug ? (
                        <Link href={`/artists/${encodeURIComponent(artist.slug)}`} className="truncate hover:text-on-surface hover:underline focus-visible:text-on-surface">
                          {artist.name}
                        </Link>
                      ) : (
                        <span className="truncate">{artist.name}</span>
                      ))}
                      <span className="shrink-0 tabular-nums @xl:hidden">{t.plays} {num(track.play_count)}</span>
                      {/* 날짜 칸이 들어갈 폭이 안 되면 가수 옆에 적는다 */}
                      {showAdded && <span className="hidden shrink-0 tabular-nums @xl:inline @3xl:hidden">{addedOn(track)}</span>}
                    </div>
                  </div>
                </div>

                {showAlbum && <span className={`text-[13px] text-outline ${COL.album}`}>{albumTitle ?? track.album?.title}</span>}
                {showAdded && (
                  <span className={`text-[13px] tabular-nums text-outline ${COL.added}`}>
                    {addedOn(track)}
                  </span>
                )}
                <span data-testid="album-track-plays" className={`text-[13px] tabular-nums text-outline ${COL.plays}`}>{num(track.play_count)}</span>
                <button
                  type="button"
                  onClick={() => onToggleLike(track)}
                  aria-pressed={liked}
                  aria-label={liked ? t.unlike : t.like}
                  title={liked ? t.unlike : t.like}
                  className={`flex h-9 cursor-pointer items-center justify-center gap-1.5 text-[13px] tabular-nums transition-colors @xl:justify-end ${COL.likes} ${liked ? 'text-primary' : 'text-outline hover:text-white focus-visible:text-white'}`}
                >
                  <Heart className={`h-4 w-4 shrink-0 ${liked ? 'fill-current' : ''}`} />
                  <span className="hidden @xl:inline">{num(track.like_count)}</span>
                </button>
                <span data-testid="album-track-duration" className={`text-[13px] tabular-nums text-outline ${COL.duration}`}>
                  {formatDuration(track.duration_sec)
                    ?? (track.file_url?.startsWith('http') ? <AudioDuration url={track.file_url} fallback="–" /> : '–')}
                </span>
                {renderActions && (
                  <div className={`relative flex shrink-0 items-center justify-end ${actionsClassName}`}>{renderActions(track, i)}</div>
                )}
              </li>
              {showLyrics && track.lyrics && openLyricsId === track.id && (
                <li className="ml-8 max-w-[62ch] whitespace-pre-line py-3 text-[13px] leading-relaxed text-on-surface-variant @xl:ml-[52px]">
                  {track.style_prompt && <p className="mb-3 text-[12px] text-outline">{track.style_prompt}</p>}
                  {track.lyrics}
                </li>
              )}
            </Fragment>
          )
        })}
      </ol>
    </div>
  )
}
