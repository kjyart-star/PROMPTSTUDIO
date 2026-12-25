'use client'

import { Play, Heart, ChevronRight } from 'lucide-react'
import { TrackDropdown } from '@/components/common/TrackDropdown'
import { Track } from '@/types/music'
import { withBase } from '@/lib/basePath'
import { TrackListProps } from './trackListTypes'

interface PopularTracksProps extends TrackListProps {
  tracks: Track[]
  totalCount: number
  /** 있으면 「전체 음원」 버튼을 보여 준다 */
  onShowAll?: () => void
}

export function PopularTracks({
  tracks, totalCount, onShowAll,
  currentTrackId, isPlaying, userLikes, myPlaylists, uiLanguage, onPlay, onLikeToggle, onSaveToPlaylist,
}: PopularTracksProps) {
  return (
    <div className="mb-10 @container" data-testid="popular-tracks">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h2 className="text-lg font-bold text-on-surface tracking-tight">
          {uiLanguage === 'KO' ? '인기 음원' : uiLanguage === 'JA' ? '人気の曲' : 'Popular'}
        </h2>
        {onShowAll && (
          <button
            onClick={onShowAll}
            className="flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-zinc-300 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            {uiLanguage === 'KO' ? `전체 음원 ${totalCount}곡` : uiLanguage === 'JA' ? `全${totalCount}曲` : `All ${totalCount} songs`}
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      <div className="grid grid-cols-1 @xl:grid-cols-2 @4xl:grid-cols-3 gap-4">
        {tracks.map((song) => {
          const isCurrent = currentTrackId === song.id;
          const isPlayingThis = isCurrent && isPlaying;
          return (
            <div key={song.id} data-testid="popular-card" className={`@xl:@max-4xl:nth-9:hidden bg-surface-container/40 hover:bg-surface-container-high/60 border border-outline-variant/10 p-3 rounded-2xl flex items-center justify-between gap-2 min-w-0 transition-all hover:scale-[1.01] group shadow-sm ${isCurrent ? 'ring-1 ring-primary/50 bg-primary/5' : ''}`}>
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="relative w-14 h-14 @6xl:w-20 @6xl:h-20 rounded-xl @6xl:rounded-2xl overflow-hidden shrink-0 shadow-md">
                  <img
                    src={song.album?.cover_url || withBase("/default-album.png")}
                    alt="Cover"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = withBase("/default-album.png");
                    }}
                  />
                  <button
                    onClick={() => onPlay(song)}
                    className={`absolute inset-0 bg-black/40 flex items-center justify-center transition-all cursor-pointer ${isPlayingThis ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
                  >
                    {isPlayingThis ? (
                      <div className="flex items-end justify-center gap-[3px] h-4 w-4">
                        <div className="w-[3px] h-full bg-[#a0e813] rounded-sm animate-eq-1 shadow-[0_0_8px_rgba(160,232,19,0.6)]"></div>
                        <div className="w-[3px] h-full bg-[#a0e813] rounded-sm animate-eq-2 shadow-[0_0_8px_rgba(160,232,19,0.6)]"></div>
                        <div className="w-[3px] h-full bg-[#a0e813] rounded-sm animate-eq-3 shadow-[0_0_8px_rgba(160,232,19,0.6)]"></div>
                      </div>
                    ) : (
                      <Play className="w-4 h-4 text-primary fill-current ml-0.5" />
                    )}
                  </button>
                </div>
                <div className="flex flex-col min-w-0 flex-1">
                  <span className={`text-sm font-bold truncate ${isCurrent ? 'text-primary' : 'text-on-surface'}`}>{song.title}</span>
                  <div className="flex items-center gap-1.5 text-[10px] text-zinc-400 font-medium mt-0.5">
                    <span className="flex items-center gap-0.5 shrink-0 whitespace-nowrap">
                      <span className="text-zinc-500 font-mono">▶</span> {song.play_count || 0}
                    </span>
                    <span>•</span>
                    <span className="truncate">{song.album?.title || 'Single'}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center shrink-0">
                <button
                  onClick={(e) => { e.stopPropagation(); onLikeToggle(song.id); }}
                  className={`p-2 rounded-full hover:bg-white/5 transition-all shrink-0 cursor-pointer ${
                    userLikes.includes(song.id) ? 'text-primary' : 'text-zinc-500 hover:text-primary'
                  }`}
                >
                  <Heart className={`w-4 h-4 ${userLikes.includes(song.id) ? 'fill-current' : ''}`} />
                </button>
                <div className="flex items-center justify-center gap-1">
                  <TrackDropdown
                    track={song}
                    myPlaylists={myPlaylists || []}
                    userLikes={userLikes}
                    uiLanguage={uiLanguage}
                    onLikeToggle={onLikeToggle}
                    onSaveToPlaylist={onSaveToPlaylist!}
                  />
                </div>
              </div>
            </div>
          );
        })}
        {totalCount === 0 && (
          <div className="col-span-full py-10 text-center text-sm text-zinc-450 bg-white/[0.01] rounded-2xl border border-dashed border-outline-variant/10">
            {uiLanguage === 'KO' ? '등록된 음원이 없습니다.' : uiLanguage === 'JA' ? '登録されたトラックがありません。' : 'No registered tracks.'}
          </div>
        )}
      </div>
    </div>
  )
}
