'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Bell, Compass, Home, Library, ListEnd, Monitor, Heart, Search as SearchIcon, Share2, Trophy, User as UserIcon, Disc3 } from 'lucide-react'
import { LiteProvider, goLogin, useLite } from './LiteContext'
import { AudioEngine, DesktopBar, MiniPlayer } from './LitePlayer'
import { ImmersivePlayer } from '@/components/player/ImmersivePlayer'
import { usePlayerStore } from '@/stores/playerStore'
import { shareTrack, trackArtist, trackCover } from '@/lib/lite/format'
import { withBase } from '@/lib/basePath'

const NAV = [
  { href: '/m', label: '홈', Icon: Home, match: (p: string) => p === '/m' },
  { href: '/m/chart', label: '차트', Icon: Trophy, match: (p: string) => p.startsWith('/m/chart') },
  { href: '/m/search', label: '탐색', Icon: Compass, match: (p: string) => p.startsWith('/m/search') },
  { href: '/m/library', label: '내 음악', Icon: Library, match: (p: string) => p.startsWith('/m/library') },
]

function Header({ signedIn }: { signedIn: boolean }) {
  const btn = 'inline-flex items-center justify-center min-h-11 min-w-11 rounded-[8px] text-on-surface hover:bg-surface-container-high'
  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-background/95 backdrop-blur border-b border-outline-variant pt-[env(safe-area-inset-top)]">
      <div className="flex items-center justify-between h-14 pl-4 pr-2">
        <Link href="/m" className="flex items-center gap-2 min-h-11" aria-label="쿠키뮤직 홈">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={withBase('/images/cookiemusic-mark.png')} alt="" className="w-8 h-8 object-contain" />
          <span className="text-[17px] font-extrabold text-on-surface">쿠키뮤직</span>
        </Link>
        <div className="flex items-center">
          <Link href="/m/search" className={btn} aria-label="검색"><SearchIcon className="w-5 h-5" /></Link>
          <Link href="/m/notices" className={btn} aria-label="공지"><Bell className="w-5 h-5" /></Link>
          {signedIn ? (
            <Link href="/m/library" className={btn} aria-label="내 음악"><UserIcon className="w-5 h-5" /></Link>
          ) : (
            <button type="button" onClick={goLogin} className="inline-flex items-center justify-center min-h-11 px-3 rounded-[8px] text-[13px] font-semibold text-primary hover:bg-surface-container-high">로그인</button>
          )}
          <a href={withBase('/')} className="hidden sm:inline-flex items-center justify-center gap-1 min-h-11 px-3 rounded-[8px] text-[13px] font-semibold text-on-surface-variant hover:bg-surface-container-high">
            <Monitor className="w-4 h-4" />PC 버전
          </a>
        </div>
      </div>
    </header>
  )
}

function SideMenu() {
  const path = usePathname()
  return (
    <aside className="hidden lg:flex fixed left-0 top-14 bottom-20 w-56 flex-col justify-between p-3 border-r border-outline-variant bg-background z-30">
      <nav className="flex flex-col gap-1">
        {NAV.map(({ href, label, Icon, match }) => (
          <Link
            key={href} href={href}
            className={`flex items-center gap-3 min-h-11 px-3 rounded-[8px] text-[14px] font-semibold ${match(path) ? 'bg-primary text-on-primary' : 'text-on-surface-variant hover:bg-surface-container-high'}`}
          >
            <Icon className="w-5 h-5" />{label}
          </Link>
        ))}
      </nav>
      <a href={withBase('/')} className="flex items-center gap-3 min-h-11 px-3 rounded-[8px] text-[13px] text-on-surface-variant hover:bg-surface-container-high">
        <Monitor className="w-5 h-5" />PC 버전으로 보기
      </a>
    </aside>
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

export function LiteShell({
  signedIn,
  likedIds,
  children,
}: {
  signedIn: boolean
  likedIds: string[]
  children: React.ReactNode
}) {
  useEffect(() => {
    document.documentElement.lang = 'ko'
  }, [])
  return (
    <LiteProvider signedIn={signedIn} initialLikedIds={likedIds}>
      <Header signedIn={signedIn} />
      <SideMenu />
      <main className="pt-[calc(3.5rem+env(safe-area-inset-top))] pb-[calc(9rem+env(safe-area-inset-bottom))] lg:pb-28 lg:pl-56 min-h-screen">
        <div className="max-w-3xl lg:max-w-5xl mx-auto px-4 py-5">{children}</div>
      </main>
      <AudioEngine />
      <MiniPlayer />
      <DesktopBar />
      <TabBar />
      <ImmersivePlayer />
      <TrackSheet />
      <Toast />
    </LiteProvider>
  )
}
