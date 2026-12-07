'use client'

import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Bell, Compass, Home, Info, Library, ListEnd, Monitor, Heart, Search as SearchIcon, Share2, Trophy, User as UserIcon, Disc3 } from 'lucide-react'
import { LiteProvider, goLogin, goLogout, useLite } from './LiteContext'
import { AudioEngine, DesktopBar, MiniPlayer } from './LitePlayer'
import dynamic from 'next/dynamic'
import { usePlayerStore } from '@/stores/playerStore'
import { shareSite } from '@/lib/share/track'
import { shareTrack, trackArtist, trackCover } from '@/lib/lite/format'
import { withBase } from '@/lib/basePath'

/**
 * 전체 화면 재생 화면(코버플로우·카세트·가사 맞춤 등 큰 코드)은 처음 열릴 때 내려받는다 —
 * 홈·차트를 열 때마다 받던 초기 자바스크립트를 줄인다. 한 번 열린 뒤에는 계속 붙여 두어 닫힘 애니메이션이 그대로 돈다.
 */
const ImmersivePlayer = dynamic(() => import('@/components/player/ImmersivePlayer').then((m) => m.ImmersivePlayer), { ssr: false })
function LazyImmersivePlayer() {
  const open = usePlayerStore((s) => s.isImmersiveOpen)
  const [seen, setSeen] = useState(false)
  useEffect(() => { if (open) setSeen(true) }, [open])
  return seen ? <ImmersivePlayer noSpectrum /> : null
}

const NAV = [
  { href: '/m', label: '홈', Icon: Home, match: (p: string) => p === '/m' },
  { href: '/m/chart', label: '차트', Icon: Trophy, match: (p: string) => p.startsWith('/m/chart') },
  { href: '/m/search', label: '탐색', Icon: Compass, match: (p: string) => p.startsWith('/m/search') },
  { href: '/m/library', label: '내 음악', Icon: Library, match: (p: string) => p.startsWith('/m/library') },
]

/** PC 상단 큰 메뉴(차트 사이트형) — 모바일은 하단 탭바를 그대로 쓴다 */
const PC_MENU = [
  { href: '/m/chart', label: '차트', match: (p: string, t: string | null) => p === '/m/chart' && t !== 'rising' },
  { href: '/m/chart?type=rising', label: '인기 급상승', match: (p: string, t: string | null) => p === '/m/chart' && t === 'rising' },
  { href: '/m/chart/artists', label: '아티스트', match: (p: string) => p.startsWith('/m/chart/artists') },
  { href: '/m/search', label: '탐색', match: (p: string) => p.startsWith('/m/search') },
  { href: '/m/about', label: '소개', match: (p: string) => p.startsWith('/m/about') },
  { href: '/m/notices', label: '공지사항', match: (p: string) => p.startsWith('/m/notices') },
]

function PcSearch() {
  const router = useRouter()
  const [q, setQ] = useState('')
  return (
    <form
      role="search"
      className="flex-1 max-w-xl"
      onSubmit={(e) => {
        e.preventDefault()
        router.push(`/m/search${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`)
      }}
    >
      <label className="flex items-center h-14 pl-5 pr-2 rounded-[10px] border-2 border-primary bg-background focus-within:bg-surface-container-low">
        <span className="sr-only">곡·아티스트 검색</span>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="곡이나 아티스트를 찾아보세요"
          className="flex-1 min-w-0 bg-transparent text-[16px] text-on-surface placeholder:text-on-surface-variant outline-none"
        />
        <button type="submit" className="inline-flex items-center justify-center w-11 h-11 rounded-[8px] text-primary hover:bg-surface-container-high" aria-label="검색">
          <SearchIcon className="w-6 h-6" />
        </button>
      </label>
    </form>
  )
}

function PcMenu({ path, type }: { path: string; type: string | null }) {
  return (
    <nav className="border-t border-outline-variant" aria-label="주 메뉴">
      <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
        <div className="flex items-center gap-8">
          {PC_MENU.map(({ href, label, match }) => {
            const on = match(path, type)
            return (
              <Link key={href} href={href} aria-current={on ? 'page' : undefined}
                className={`inline-flex items-center min-h-11 text-[18px] font-extrabold ${on ? 'text-primary' : 'text-on-surface hover:text-primary'}`}>
                {label}
              </Link>
            )
          })}
        </div>
        <Link href="/m/library" aria-current={path.startsWith('/m/library') ? 'page' : undefined}
          className={`inline-flex items-center min-h-11 text-[18px] font-extrabold ${path.startsWith('/m/library') ? 'text-primary' : 'text-on-surface hover:text-primary'}`}>
          내 음악
        </Link>
      </div>
    </nav>
  )
}

function PcMenuWithType({ path }: { path: string }) {
  return <PcMenu path={path} type={useSearchParams().get('type')} />
}

function Header() {
  const { toast, signedIn } = useLite()
  const path = usePathname()
  const btn = 'inline-flex items-center justify-center min-h-11 min-w-11 rounded-[8px] text-on-surface hover:bg-surface-container-high'
  const util = 'inline-flex items-center gap-1.5 min-h-9 px-2.5 rounded-[6px] text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high'
  return (
    <header className="fixed lg:static top-0 left-0 right-0 z-50 bg-background/95 lg:bg-background backdrop-blur lg:backdrop-blur-none border-b border-outline-variant pt-[env(safe-area-inset-top)] lg:pt-0">
      {/* 모바일 한 줄 */}
      <div className="lg:hidden flex items-center justify-between h-14 pl-4 pr-2">
        <Link href="/m" className="flex items-center gap-2 min-h-11" aria-label="쿠키뮤직 홈">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={withBase('/brand/cookieplay-mark.png')} alt="" className="w-8 h-8 object-contain" />
          <span className="text-[17px] font-extrabold text-on-surface">쿠키뮤직</span>
        </Link>
        <div className="flex items-center">
          <Link href="/m/search" className={btn} aria-label="검색"><SearchIcon className="w-5 h-5" /></Link>
          <Link href="/m/about" className={btn} aria-label="쿠키뮤직 소개"><Info className="w-5 h-5" /></Link>
          <button type="button" onClick={() => void shareSite(toast)} className={btn} aria-label="쿠키뮤직 공유"><Share2 className="w-5 h-5" /></button>
          <Link href="/m/notices" className={btn} aria-label="공지"><Bell className="w-5 h-5" /></Link>
          {signedIn ? (
            <Link href="/m/library" className={btn} aria-label="내 음악"><UserIcon className="w-5 h-5" /></Link>
          ) : (
            <button type="button" onClick={goLogin} className={`inline-flex items-center justify-center min-h-11 px-3 rounded-[8px] text-[13px] font-semibold text-primary hover:bg-surface-container-high ${signedIn === null ? 'invisible' : ''}`}>로그인</button>
          )}
        </div>
      </div>

      {/* PC 3단 — 유틸 줄 / 로고·검색 / 큰 메뉴 */}
      <div className="hidden lg:block">
        <div className="border-b border-outline-variant">
          <div className="max-w-5xl mx-auto px-4 h-11 flex items-center justify-between text-[13px] font-semibold">
            {/* 쿠키플레이 루트(basePath 밖) — Link 를 쓰면 /music 이 붙는다 */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" className="text-on-surface-variant hover:text-on-surface">쿠키플레이</a>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => void shareSite(toast)} className={util}><Share2 className="w-4 h-4" />쿠키뮤직 공유</button>
              <Link href="/m/notices" className={util}><Bell className="w-4 h-4" />공지사항</Link>
              {/* withBase('/') 는 /music/ (끝 슬래시) 가 되어 운영에서 쿠키플레이 첫 화면으로 떨어진다 */}
              <a href={withBase('')} className={util}><Monitor className="w-4 h-4" />PC 버전</a>
              {signedIn ? (
                <>
                  <Link href="/m/library" className={util}><UserIcon className="w-4 h-4" />내 음악</Link>
                  <button type="button" onClick={() => void goLogout()} className={util}>로그아웃</button>
                </>
              ) : (
                <button type="button" onClick={goLogin} className={`${util} text-primary ${signedIn === null ? 'invisible' : ''}`}>로그인</button>
              )}
            </div>
          </div>
        </div>
        <div className="max-w-5xl mx-auto px-4 h-24 flex items-center gap-10">
          <Link href="/m" className="flex items-center gap-3 shrink-0" aria-label="쿠키뮤직 홈">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={withBase('/brand/cookieplay-mark.png')} alt="" className="w-11 h-11 object-contain" />
            <span className="text-[28px] font-black tracking-tight text-on-surface">쿠키뮤직</span>
          </Link>
          <PcSearch />
        </div>
        {/* useSearchParams 는 이 안에만 — 밖으로 나가면 레이아웃 전체가 정적 생성에서 빠진다 */}
        <Suspense fallback={<PcMenu path={path} type={null} />}>
          <PcMenuWithType path={path} />
        </Suspense>
      </div>
    </header>
  )
}

function TabBar() {
  const path = usePathname()
  return (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-surface-container-low border-t border-outline-variant pb-[env(safe-area-inset-bottom)]">
      <div className="grid grid-cols-4 h-14">
        {NAV.map(({ href, label, Icon, match }) => (
          <Link key={href} href={href} className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${match(path) ? 'text-primary' : 'text-on-surface-variant'}`}>
            <Icon className="w-5 h-5" />{label}
          </Link>
        ))}
      </div>
    </nav>
  )
}

/** 곡 ⋯ 메뉴 — 다음에 재생 / 좋아요 / 공유 / 곡 페이지 */
function TrackSheet() {
  const { menuTrack: t, closeMenu, isLiked, toggleLike, toast } = useLite()
  if (!t) return null
  const item = 'flex items-center gap-3 w-full min-h-12 px-4 text-[15px] text-on-surface hover:bg-surface-container-high text-left'
  const liked = isLiked(t.id)
  const playNext = () => {
    const s = usePlayerStore.getState()
    if (!s.currentTrack) {
      s.playTrack(t, [t])
    } else {
      const q = s.queue.filter((x) => x.id !== t.id)
      const cur = q.findIndex((x) => x.id === s.currentTrack!.id)
      q.splice(cur + 1, 0, t)
      usePlayerStore.setState({ queue: q, queueIndex: q.findIndex((x) => x.id === s.currentTrack!.id) })
      toast('다음에 재생할게요')
    }
    closeMenu()
  }
  return (
    <div className="fixed inset-0 z-[90] flex items-end lg:items-center justify-center" role="dialog" aria-label="곡 메뉴">
      <button type="button" className="absolute inset-0 bg-background/70" onClick={closeMenu} aria-label="닫기" />
      <div className="relative w-full lg:max-w-sm bg-surface-container-high border border-outline-variant rounded-t-[10px] lg:rounded-[10px] pb-[env(safe-area-inset-bottom)] overflow-hidden">
        <div className="flex items-center gap-3 p-4 border-b border-outline-variant">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={trackCover(t)} alt="" className="w-12 h-12 rounded-[6px] object-cover" />
          <div className="min-w-0">
            <p className="text-[15px] font-bold text-on-surface truncate">{t.title}</p>
            <p className="text-[12px] text-on-surface-variant truncate">{trackArtist(t)}</p>
          </div>
        </div>
        <button type="button" className={item} onClick={playNext}><ListEnd className="w-5 h-5" />다음에 재생</button>
        <button type="button" className={item} onClick={() => { toggleLike(t); closeMenu() }}>
          <Heart className={`w-5 h-5 ${liked ? 'fill-current text-primary' : ''}`} />{liked ? '좋아요 취소' : '좋아요'}
        </button>
        <button type="button" className={item} onClick={() => { shareTrack(t, toast); closeMenu() }}><Share2 className="w-5 h-5" />공유</button>
        <Link href={`/m/t/${t.id}`} className={item} onClick={closeMenu}><Disc3 className="w-5 h-5" />곡 페이지</Link>
      </div>
    </div>
  )
}

function Toast() {
  const { toastMsg } = useLite()
  if (!toastMsg) return null
  return (
    <div className="fixed left-1/2 -translate-x-1/2 z-[100] bottom-[calc(8.5rem+env(safe-area-inset-bottom))] lg:bottom-28 px-4 min-h-10 inline-flex items-center rounded-[8px] bg-surface-container-highest text-on-surface text-[14px] border border-outline-variant shadow-lg" role="status">
      {toastMsg}
    </div>
  )
}

/**
 * 목록 곡은 가사 없이 내려온다(withoutLyrics) — 재생이 시작되면 그 곡의 가사·시간표를 받아 현재 곡에 채운다.
 * 큐의 다음 곡으로 넘어가도 같은 규칙으로 다시 채운다(받은 건 기억해 두고 다시 요청하지 않는다).
 */
const lyricCache = new Map<string, { lyrics: string; lrc: any }>()
function LyricsHydrator() {
  const track = usePlayerStore((s) => s.currentTrack)
  const id = track?.id
  const missing = !!track && (track as any).lyrics === undefined
  useEffect(() => {
    if (!id || !missing) return
    let live = true
    const apply = (d: { lyrics: string; lrc: any }) => {
      if (!live) return
      usePlayerStore.setState((s) =>
        s.currentTrack?.id === id && (s.currentTrack as any).lyrics === undefined
          ? { currentTrack: { ...s.currentTrack, lyrics: d.lyrics, lrc: d.lrc } as any }
          : {}
      )
    }
    const hit = lyricCache.get(id)
    if (hit) { apply(hit); return () => { live = false } }
    fetch(withBase(`/api/lite/lyrics?id=${encodeURIComponent(id)}`))
      .then((r) => (r.ok ? r.json() : { lyrics: '', lrc: null }))
      .catch(() => ({ lyrics: '', lrc: null }))
      .then((d) => { lyricCache.set(id, d); apply(d) })
    return () => { live = false }
  }, [id, missing])
  return null
}

export function LiteShell({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    document.documentElement.lang = 'ko'
  }, [])
  return (
    <LiteProvider>
      <Header />
      <LyricsHydrator />
      <main className="pt-[calc(3.5rem+env(safe-area-inset-top))] lg:pt-0 pb-[calc(9rem+env(safe-area-inset-bottom))] lg:pb-28 min-h-screen">
        <div className="max-w-3xl lg:max-w-5xl mx-auto px-4 py-5">{children}</div>
      </main>
      <AudioEngine />
      <MiniPlayer />
      <DesktopBar />
      <TabBar />
      <LazyImmersivePlayer />
      <TrackSheet />
      <Toast />
    </LiteProvider>
  )
}
