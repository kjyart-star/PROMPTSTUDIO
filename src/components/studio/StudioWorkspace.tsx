'use client'

import FolderSidebar, { type FolderItem } from './FolderSidebar'
import { useState } from 'react'
import { FreeBadge } from '@/components/common/FreeBadge'
import { isFreeStudioTab } from '@/lib/freeLabel'
import { 
  Play, Pause, SkipBack, SkipForward, Volume2, Maximize2, 
  RotateCcw, Undo2, Redo2, Scissors, Trash2, Plus, Magnet, 
  ZoomIn, ZoomOut, MousePointer2, Music, Wand2, Image as ImageIcon, 
  Sliders, FolderOpen, Settings, Layers, Sparkles, Download, Check,
  Clapperboard, Share2, RefreshCw, Disc, Eye, Tag, FileText, Split, Upload, BarChart3
} from 'lucide-react'

interface StudioWorkspaceProps {
  currentTab: string
  setCurrentTab: (tab: 'studio' | 'library' | 'cover' | 'suno' | 'mastering' | 'cinema' | 'easy' | 'upload' | 'earnings') => void
  uiLanguage: string
  userCredits?: number
  user?: any
  currentTrack?: any
  history?: any[]
  playlists?: { id: string; title: string; is_published?: boolean }[]
  folderActions?: Pick<React.ComponentProps<typeof FolderSidebar>, 'onCreate' | 'onRename' | 'onDelete' | 'onDropSong'>
  activePlaylistId?: string | null
  onPickPlaylist?: (id: string | null) => void
  /** 생성 중인 곡 수 — 「음악 생성」 탭 숫자 배지와 안내 띠 */
  queueCount?: number
  /** 사이드바 「휴지통 (N)」 */
  trashCount?: number
  trashActive?: boolean
  onOpenTrash?: () => void
  childrenLeft?: React.ReactNode
}

export function StudioWorkspace({
  currentTab,
  setCurrentTab,
  uiLanguage,
  userCredits = 0,
  user = null,
  currentTrack = null,
  history = [],
  playlists = [],
  folderActions,
  activePlaylistId = null,
  onPickPlaylist,
  queueCount = 0,
  trashCount = 0,
  trashActive = false,
  onOpenTrash,
  childrenLeft
}: StudioWorkspaceProps) {
  // Playback & Timeline State
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(14.5)
  const [duration, setDuration] = useState(180)
  const [volume, setVolume] = useState(0.8)
  const [zoomLevel, setZoomLevel] = useState(50)
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '1:1' | '9:16'>('16:9')

  const formatTimecode = (secs: number) => {
    const m = Math.floor(secs / 60)
    const s = Math.floor(secs % 60)
    const frames = Math.floor((secs % 1) * 30)
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}:${String(frames).padStart(2, '0')}`
  }

  const togglePlayPause = () => {
    setIsPlaying(!isPlaying)
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 w-full text-zinc-300 select-none overflow-hidden font-sans">
      {/* 오디오 엘리먼트는 여기에 두지 않는다 — 스튜디오의 곡 재생은 레이아웃의
          PersistentPlayer 하나가 전담한다. 예전엔 history[0].audio_url 을 물고 있는
          숨은 <audio> 가 여기 있었는데, 재생 버튼이 붙어 있지 않아 소리는 안 나면서
          같은 파일만 한 번 더 받아 갔고 이중 재생 소지로 남아 있었다. */}

      {/* Main Top Area: Left Rail + Left Tool Pane + Center Preview Canvas + Right Inspector */}
      {/* 아래 108px 은 화면에 고정된 PersistentPlayer(h-24=96px) + 판 간격 12px 이다 —
          스트리밍의 md:mb-[108px] 과 같은 값이라 두 화면의 바닥선이 맞는다. */}
      <div className="flex flex-1 min-h-0 gap-3 p-3 pb-[108px]">

        {/* 1. Left Vertical Icon + Text Sidebar */}
        <aside className="w-52 rounded-lg border border-outline-variant bg-surface-container-low flex flex-col p-3 gap-1.5 shrink-0 z-10 select-none overflow-y-auto custom-scrollbar">
          {/* 0. 간편 만들기 — 초보자가 먼저 보는 맨 위 */}
          <button
            type="button"
            onClick={() => setCurrentTab('easy')}
            className={`w-full px-3 py-2.5 rounded-[10px] flex items-center gap-2.5 text-xs font-bold transition-all cursor-pointer ${
              currentTab === 'easy' 
                ? 'text-white shadow-md border border-white/20' 
                : 'text-zinc-400 hover:text-white bg-[#14161b]/80 hover:bg-[#1c1f26] border border-white/[0.04]'
            }`}
            style={currentTab === 'easy' ? { background: 'linear-gradient(90deg, #14b48b 0%, #289eba 50%, #3688e9 100%)' } : {}}
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span className="truncate">간편 만들기</span>
            <span className="ml-auto text-[9px] font-black italic px-1.5 py-0.5 rounded-[4px] bg-[#a3e635] text-black shadow-sm leading-none">
              NEW
            </span>
          </button>

          {/* 1. 음악 프롬프트 */}
          <button
            type="button"
            onClick={() => setCurrentTab('studio')}
            className={`w-full px-3 py-2.5 rounded-[10px] flex items-center gap-2.5 text-xs font-bold transition-all cursor-pointer ${
              currentTab === 'studio' 
                ? 'text-white shadow-md border border-white/20' 
                : 'text-zinc-400 hover:text-white bg-[#14161b]/80 hover:bg-[#1c1f26] border border-white/[0.04]'
            }`}
            style={currentTab === 'studio' ? { background: 'linear-gradient(90deg, #14b48b 0%, #289eba 50%, #3688e9 100%)' } : {}}
          >
            <Wand2 className="w-4 h-4 shrink-0" />
            <span className="truncate">음악 프롬프트</span>
          </button>

          {/* 2. 음악 생성 */}
          <button
            type="button"
            onClick={() => setCurrentTab('suno')}
            className={`w-full px-3 py-2.5 rounded-[10px] flex items-center gap-2.5 text-xs font-bold transition-all cursor-pointer ${
              currentTab === 'suno' 
                ? 'text-white shadow-md border border-white/20' 
                : 'text-zinc-400 hover:text-white bg-[#14161b]/80 hover:bg-[#1c1f26] border border-white/[0.04]'
            }`}
            style={currentTab === 'suno' ? { background: 'linear-gradient(90deg, #14b48b 0%, #289eba 50%, #3688e9 100%)' } : {}}
          >
            <Music className="w-4 h-4 shrink-0" />
            <span className="truncate">음악 생성</span>
            {queueCount > 0 && (
              <span className="ml-auto min-w-[18px] h-[18px] px-1 rounded-full bg-white text-[10px] font-black text-black flex items-center justify-center" aria-label={`생성 중 ${queueCount}곡`}>{queueCount}</span>
            )}
            <span className={`${queueCount > 0 ? '' : 'ml-auto '}text-[9px] font-black italic px-1.5 py-0.5 rounded-[4px] bg-[#0284c7] text-white shadow-sm leading-none`}>
              HOT
            </span>
          </button>

          {/* 4. AI 커버 스튜디오 */}
          <button
            type="button"
            onClick={() => setCurrentTab('cover')}
            className={`w-full px-3 py-2.5 rounded-[10px] flex items-center gap-2.5 text-xs font-bold transition-all cursor-pointer ${
              currentTab === 'cover' 
                ? 'text-white shadow-md border border-white/20' 
                : 'text-zinc-400 hover:text-white bg-[#14161b]/80 hover:bg-[#1c1f26] border border-white/[0.04]'
            }`}
            style={currentTab === 'cover' ? { background: 'linear-gradient(90deg, #14b48b 0%, #289eba 50%, #3688e9 100%)' } : {}}
          >
            <ImageIcon className="w-4 h-4 shrink-0" />
            <span className="truncate">AI 커버</span>
            <span className="ml-auto text-[9px] font-black italic px-1.5 py-0.5 rounded-[4px] bg-[#a3e635] text-black shadow-sm leading-none">
              NEW
            </span>
          </button>

          {/* 5. 마스터링 */}
          <button
            type="button"
            onClick={() => setCurrentTab('mastering')}
            className={`w-full px-3 py-2.5 rounded-[10px] flex items-center gap-2.5 text-xs font-bold transition-all cursor-pointer ${
              currentTab === 'mastering' 
                ? 'text-white shadow-md border border-white/20' 
                : 'text-zinc-400 hover:text-white bg-[#14161b]/80 hover:bg-[#1c1f26] border border-white/[0.04]'
            }`}
            style={currentTab === 'mastering' ? { background: 'linear-gradient(90deg, #14b48b 0%, #289eba 50%, #3688e9 100%)' } : {}}
          >
            <Sliders className="w-4 h-4 shrink-0" />
            <span className="truncate">마스터링</span>
            {isFreeStudioTab('mastering') && <FreeBadge />}
          </button>

          {/* 6. 플레이리스트 영상 */}
          <button
            type="button"
            onClick={() => setCurrentTab('cinema')}
            className={`w-full px-3 py-2.5 rounded-[10px] flex items-center gap-2.5 text-xs font-bold transition-all cursor-pointer ${
              currentTab === 'cinema' 
                ? 'text-white shadow-md border border-white/20' 
                : 'text-zinc-400 hover:text-white bg-[#14161b]/80 hover:bg-[#1c1f26] border border-white/[0.04]'
            }`}
            style={currentTab === 'cinema' ? { background: 'linear-gradient(90deg, #14b48b 0%, #289eba 50%, #3688e9 100%)' } : {}}
          >
            <Clapperboard className="w-4 h-4 shrink-0" />
            <span className="min-w-0 break-keep leading-snug">플레이리스트 영상</span>
            {isFreeStudioTab('cinema') && <FreeBadge />}
          </button>

          {/* 7. 내 곡 올리기 — 외부에서 만든 곡을 차트에 올린다(눈에 띄는 입구) */}
          <button
            type="button"
            onClick={() => setCurrentTab('upload')}
            className={`w-full px-3 py-2.5 rounded-[10px] flex items-center gap-2.5 text-xs font-bold transition-all cursor-pointer ${
              currentTab === 'upload'
                ? 'text-white shadow-md border border-white/20'
                : 'text-zinc-400 hover:text-white bg-[#14161b]/80 hover:bg-[#1c1f26] border border-white/[0.04]'
            }`}
            style={currentTab === 'upload' ? { background: 'linear-gradient(90deg, #14b48b 0%, #289eba 50%, #3688e9 100%)' } : {}}
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span className="min-w-0 break-keep leading-snug">내 곡 올리기</span>
            <span className="ml-auto text-[9px] font-black italic px-1.5 py-0.5 rounded-[4px] bg-[#a3e635] text-black shadow-sm leading-none">NEW</span>
          </button>
          {/* 8. 크리에이터 수익 */}
          <button
            type="button"
            onClick={() => setCurrentTab('earnings')}
            className={`w-full px-3 py-2.5 rounded-[10px] flex items-center gap-2.5 text-xs font-bold transition-all cursor-pointer ${
              currentTab === 'earnings'
                ? 'text-white shadow-md border border-white/20'
                : 'text-zinc-400 hover:text-white bg-[#14161b]/80 hover:bg-[#1c1f26] border border-white/[0.04]'
            }`}
            style={currentTab === 'earnings' ? { background: 'linear-gradient(90deg, #14b48b 0%, #289eba 50%, #3688e9 100%)' } : {}}
          >
            <BarChart3 className="w-4 h-4 shrink-0" />
            <span className="min-w-0 break-keep leading-snug">크리에이터 수익</span>
            {isFreeStudioTab('earnings') && <FreeBadge />}
          </button>

          {/* 3. 보관함 */}
          <button
            type="button"
            onClick={() => { setCurrentTab('library'); onPickPlaylist?.(null) }}
            className={`w-full px-3 py-2.5 rounded-[10px] flex items-center gap-2.5 text-xs font-bold transition-all cursor-pointer ${
              currentTab === 'library' 
                ? 'text-white shadow-md border border-white/20' 
                : 'text-zinc-400 hover:text-white bg-[#14161b]/80 hover:bg-[#1c1f26] border border-white/[0.04]'
            }`}
            style={currentTab === 'library' ? { background: 'linear-gradient(90deg, #14b48b 0%, #289eba 50%, #3688e9 100%)' } : {}}
          >
            <FolderOpen className="w-4 h-4 shrink-0" />
            <span className="truncate">보관함</span>
            <span className="ml-auto text-[10px] font-mono text-zinc-500">{history.length}</span>
          </button>
          {/* 폴더(재생목록) — 새로 만들기·이름 바꾸기·삭제·곡 끌어 넣기, 곡 수 */}
          {onPickPlaylist && folderActions && (
            <FolderSidebar
              folders={playlists as FolderItem[]}
              counts={Object.fromEntries(playlists.map((pl) => [pl.id, history.filter((h: any) => h.playlist_id === pl.id).length]))}
              activeId={currentTab === 'library' ? activePlaylistId : null}
              onPick={onPickPlaylist}
              total={history.length}
              {...folderActions}
            />
          )}

          {onOpenTrash && (
            <button
              type="button"
              onClick={onOpenTrash}
              aria-pressed={trashActive}
              className={`ml-3 pl-2 mb-1 py-1.5 pr-2 rounded-lg flex items-center gap-2 text-[11px] font-bold cursor-pointer border-l border-white/[0.06] ${trashActive ? 'text-red-300 bg-red-500/10' : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'}`}
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">휴지통</span>
              <span className="ml-auto font-mono text-[10px] text-zinc-500">{trashCount}</span>
            </button>
          )}
        </aside>

        {/* 2. Main Workspace Content Pane (프롬프트 / Suno 생성 / AI 커버 / 마스터링 / 보관함 폼이 전체 화면을 넓게 사용) */}
        <main className="flex-1 rounded-lg border border-outline-variant bg-surface flex flex-col min-w-0 overflow-y-auto custom-scrollbar">
          {queueCount > 0 && currentTab !== 'suno' && (
            <div role="status" className="mx-4 mt-3 flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2 text-xs text-zinc-200">
              <span className="w-2 h-2 rounded-full bg-primary animate-pulse motion-reduce:animate-none" aria-hidden />
              <span className="font-bold">곡 {queueCount}개를 만들고 있어요.</span>
              <button type="button" onClick={() => setCurrentTab('suno')} className="ml-auto font-bold text-primary hover:underline cursor-pointer">진행 상황 보기 →</button>
            </div>
          )}
          {childrenLeft}
        </main>
      </div>
    </div>
  )
}
