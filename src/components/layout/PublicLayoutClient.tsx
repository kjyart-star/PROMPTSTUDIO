'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useRouter, usePathname } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { 
  Home, Library, Trophy, Bell, Shield, LogOut, 
  Trash2, Globe, ChevronDown, Check, ChevronLeft, ChevronRight, User,
  Search, Settings, Heart, ListMusic, Music, Disc, Sparkles, MessagesSquare, Gift
} from 'lucide-react'
import { PersistentPlayer } from '@/components/player/PersistentPlayer'
import { NowPlayingPanel } from '@/components/player/NowPlayingPanel'
import { usePlayerStore, NOW_PLAYING_KEY } from '@/stores/playerStore'
import { withBase } from '@/lib/basePath'
import { SuiteBar } from '@/components/layout/SuiteBar'
import { FreeBadge } from '@/components/common/FreeBadge'
import { isFreeNav } from '@/lib/freeLabel'
import { LegalFooterLinks } from '@/components/auth/LegalFields'

interface PublicLayoutClientProps {
  children: React.ReactNode
  user: any
  isAdmin?: boolean
  serverAvatarUrl?: string | null
  initialAnnouncements?: any[]
  /** 메뉴 배지 — 실제 해당 곡이 있을 때만 켠다 */
  hasHot?: boolean
  hasNew?: boolean
}

export function PublicLayoutClient({
  children,
  user,
  isAdmin = false,
  serverAvatarUrl = null,
  initialAnnouncements = [],
  hasHot = false,
  hasNew = false,
}: PublicLayoutClientProps) {
  const router = useRouter()
  const pathname = usePathname()
  const supabase = createClient()
  const { isNowPlayingOpen, setNowPlayingOpen } = usePlayerStore()
  const [isWideForPanel, setIsWideForPanel] = useState(false)

  /* 우측 「지금 재생 중」 패널: 기본은 열림, 닫은 선택은 기억.
     1280 미만에서는 본문이 찌그러지므로 자동으로 접는다(선택은 덮어쓰지 않는다).
     스토어 기본값은 닫힘 그대로 두고 마운트 뒤에 적용해 SSR 과 어긋나지 않게 한다. */
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 1280px)')
    const apply = () => {
      let stored: string | null = null
      try { stored = localStorage.getItem(NOW_PLAYING_KEY) } catch { /* private mode */ }
      setIsWideForPanel(wide.matches)
      setNowPlayingOpen(wide.matches && stored !== '0', false)
    }
    apply()
    wide.addEventListener('change', apply)
    return () => wide.removeEventListener('change', apply)
  }, [setNowPlayingOpen])

  // UI 상태
  const [uiLanguage, setUiLanguage] = useState('KO')
  const [isAuthMenuOpen, setIsAuthMenuOpen] = useState(false)
  const [isAnnouncementsOpen, setIsAnnouncementsOpen] = useState(false)
  const [announcements, setAnnouncements] = useState(initialAnnouncements)
  const [hasUnread, setHasUnread] = useState(false)
  const [profile, setProfile] = useState<{ display_name?: string, avatar_url?: string } | null>(null)

  const authDropdownRef = useRef<HTMLDivElement>(null)
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
    }
  }, [])

  const [activeTab, setActiveTab] = useState('')
  const [playlists, setPlaylists] = useState<any[]>([])
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null)

  // 활성화된 탭 판별 (Client-safe to avoid SSR Suspense deopt)
  useEffect(() => {
    const getActiveTab = () => {
      if (pathname === '/studio') return 'studio'
      if (pathname === '/charts') return 'charts'
      if (pathname === '/search') {
        const params = new URLSearchParams(window.location.search)
        return params.get('q')?.toLowerCase() === 'latest-tracks' ? 'latest' : 'search'
      }
      if (pathname === '/library') {
        const params = new URLSearchParams(window.location.search)
        const plId = params.get('playlistId')
        setActivePlaylistId(plId)
        if (plId === 'recommended') return 'recommended'
        return params.get('tab') === 'liked' ? 'liked' : 'library'
      }
      setActivePlaylistId(null)
      if (pathname === '/profile') {
        const params = new URLSearchParams(window.location.search)
        return params.get('tab') === 'private' ? 'audio-management' : 'profile'
      }
      if (pathname === '/community' || pathname.startsWith('/community/')) return 'community'
      if (pathname === '/membership') return 'membership'
      if (pathname === '/') return 'home'
      return ''
    }
    setActiveTab(getActiveTab())
  }, [pathname])

  // Load custom playlists for the sidebar
  useEffect(() => {
    const loadSidebarPlaylists = async () => {
      if (!user) {
        setPlaylists([])
        return
      }
      try {
        const res = await fetch('/api/playlists?type=playlist')
        if (res.ok) {
          const data = await res.json()
          setPlaylists(data || [])
        }
      } catch (e) {
        console.error('Error fetching sidebar playlists:', e)
      }
    }

    loadSidebarPlaylists()

    const handlePlaylistChange = () => {
      loadSidebarPlaylists()
    }
    window.addEventListener('playlistChanged', handlePlaylistChange)
    return () => {
      window.removeEventListener('playlistChanged', handlePlaylistChange)
    }
  }, [user])

  // 언어 초기 로드 및 이벤트 리스너
  useEffect(() => {
    if (typeof window === 'undefined') return
    const storedLang = localStorage.getItem('language')
    if (storedLang) {
      setUiLanguage(storedLang.toUpperCase())
    } else {
      const browserLang = navigator.language || ''
      const defaultLang = browserLang.toLowerCase().startsWith('ko') ? 'KO' : browserLang.toLowerCase().startsWith('ja') ? 'JA' : 'EN'
      setUiLanguage(defaultLang)
      localStorage.setItem('language', defaultLang)
    }

    const handleLangChange = (e: any) => {
      setUiLanguage(e.detail.toUpperCase())
    }
    window.addEventListener('languageChange', handleLangChange)
    return () => window.removeEventListener('languageChange', handleLangChange)
  }, [])

  // 공지사항 변경 감지 및 실시간 업데이트 처리
  useEffect(() => {
    if (announcements.length > 0) {
      const lastRead = localStorage.getItem('announcements_last_read')
      if (!lastRead) {
        setHasUnread(true)
      } else {
        const lastReadTime = new Date(lastRead).getTime()
        const newestTime = new Date(announcements[0].created_at).getTime()
        setHasUnread(newestTime > lastReadTime)
      }
    } else {
      setHasUnread(false)
    }
  }, [announcements])

  // 실시간 공지사항 구독
  useEffect(() => {
    const channel = supabase
      .channel('public:announcements')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'announcements' }, async () => {
        // 공지사항 데이터 새로고침
        const { data } = await supabase.from('announcements').select('*').order('created_at', { ascending: false })
        if (data) {
          setAnnouncements(data)
        }
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [supabase])

  // 언어 변경 핸들러
  const handleLanguageChange = (lang: string) => {
    setUiLanguage(lang)
    localStorage.setItem('language', lang)
    window.dispatchEvent(new CustomEvent('languageChange', { detail: lang }))
  }

  // 드롭다운 외부 클릭 시 닫기
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (authDropdownRef.current && !authDropdownRef.current.contains(event.target as Node)) {
        setIsAuthMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Fetch profile
  useEffect(() => {
    const fetchProfile = async () => {
      if (user) {
        try {
          const res = await fetch('/api/profile', { cache: 'no-store' })
          if (res.ok) setProfile(await res.json())
        } catch (e) {
          console.error(e)
        }
      }
    }
    fetchProfile()

    const handleProfileUpdate = (e: any) => {
      setProfile(e.detail)
    }
    window.addEventListener('profileUpdated', handleProfileUpdate)
    return () => window.removeEventListener('profileUpdated', handleProfileUpdate)
  }, [user])

  const displayAvatar = profile?.avatar_url || serverAvatarUrl || user?.user_metadata?.avatar_url || user?.user_metadata?.picture;

  // 공지사항 열기 핸들러
  const handleOpenAnnouncements = () => {
    setIsAnnouncementsOpen(true)
    setHasUnread(false)
    localStorage.setItem('announcements_last_read', new Date().toISOString())
  }

  // 로그아웃
  const handleSignOut = async () => {
    setIsAuthMenuOpen(false)
    try {
      await fetch('/api/auth/signout', { method: 'POST' })
      await supabase.auth.signOut()
    } catch (err) {
      console.error('SignOut error:', err)
    }
    window.location.href = withBase('/')
  }

  return (
    <div className="min-h-screen bg-background md:h-screen md:min-h-0 md:overflow-hidden md:flex md:flex-col md:bg-surface-container-lowest text-on-background font-body-md selection:bg-primary selection:text-on-primary">
      {/* 스위트 공통 상단 바 — 아래 고정/스티키 요소는 전부 이 높이(md 64px)만큼 내려간다 */}
      <SuiteBar active="cookiemusic" />
      
      {/* Shell: Side Navigation (Desktop Only) */}
      {/* 아래 패딩은 고정 플레이어(h-24) 높이만큼 비운다 — 안 그러면 사이드바 맨 아래가 가린다 */}
      <aside className="hidden md:flex flex-col pt-[24px] pb-[24px] px-[16px] h-[calc(100vh-184px)] w-64 rounded-lg border border-outline-variant bg-surface-container-low fixed left-3 top-[76px] z-50 justify-between overflow-y-auto custom-scrollbar">
        <div className="flex flex-col gap-[24px]">
          <div className="flex justify-center">
            {/* 캐릭터와 아치 글씨가 한 장으로 그려진 로고(대표 2026-08-29:
                "이미지 생성으로 캐릭터와 겹쳐야 함"). 글씨가 그림 안에 있으므로
                아래에 텍스트를 따로 두지 않는다 — 두면 이름이 두 번 나온다. */}
            <Link href="/" className="select-none block">
              <img
                src={withBase('/images/cookiemusic-logo.png')}
                alt="쿠키뮤직"
                className="h-36 w-36 shrink-0 object-contain"
              />
            </Link>
          </div>

          <nav className="flex flex-col gap-[6px]">
            {/* 홈 */}
            <Link 
              href="/" 
              onClick={() => setActiveTab('home')}
              className={`flex items-center gap-[14px] py-[10px] px-[14px] rounded-[10px] transition-all duration-200 font-semibold text-[14px] ${
                activeTab === 'home' 
                  ? 'text-white shadow-md border border-white/20' 
                  : 'text-zinc-400 hover:text-white bg-[#14161b]/80 hover:bg-[#1c1f26] border border-white/[0.04]'
              }`}
              style={activeTab === 'home' ? { background: 'linear-gradient(90deg, #14b48b 0%, #289eba 50%, #3688e9 100%)' } : {}}
            >
              <Home className="w-5 h-5 text-current shrink-0 stroke-[2.2px]" />
              <span className="leading-none">{uiLanguage === 'KO' ? '홈' : uiLanguage === 'JA' ? 'ホーム' : 'Home'}</span>
              {isFreeNav('home') && <FreeBadge className="ml-auto" />}
            </Link>

            {/* 실시간 차트 (HOT 배지) */}
            <Link 
              href="/charts" 
              onClick={() => setActiveTab('charts')}
              className={`flex items-center gap-[14px] py-[10px] px-[14px] rounded-[10px] transition-all duration-200 font-semibold text-[14px] ${
                activeTab === 'charts' 
                  ? 'text-white shadow-md border border-white/20' 
                  : 'text-zinc-400 hover:text-white bg-[#14161b]/80 hover:bg-[#1c1f26] border border-white/[0.04]'
              }`}
              style={activeTab === 'charts' ? { background: 'linear-gradient(90deg, #14b48b 0%, #289eba 50%, #3688e9 100%)' } : {}}
            >
              <Trophy className="w-5 h-5 text-current shrink-0 stroke-[2.2px]" />
              <span className="leading-none">{uiLanguage === 'KO' ? '실시간 차트' : uiLanguage === 'JA' ? 'ライブチャート' : 'Live Charts'}</span>
              {isFreeNav('charts') && <FreeBadge className="ml-auto" />}
              {hasHot && (
                <span className="ml-1.5 text-[10px] font-black italic px-2 py-0.5 rounded-[5px] bg-[#0284c7] text-white leading-none shadow-sm">
                  HOT
                </span>
              )}
            </Link>

            {/* 최신 음원 (NEW 배지) */}
            <Link
              href="/search?q=latest-tracks"
              onClick={() => setActiveTab('latest')}
              className={`flex items-center gap-[14px] py-[10px] px-[14px] rounded-[10px] transition-all duration-200 font-semibold text-[14px] ${
                activeTab === 'latest'
                  ? 'text-white shadow-md border border-white/20'
                  : 'text-zinc-400 hover:text-white bg-[#14161b]/80 hover:bg-[#1c1f26] border border-white/[0.04]'
              }`}
              style={activeTab === 'latest' ? { background: 'linear-gradient(90deg, #14b48b 0%, #289eba 50%, #3688e9 100%)' } : {}}
            >
              <Sparkles className="w-5 h-5 text-current shrink-0 stroke-[2.2px]" />
              <span className="leading-none">{uiLanguage === 'KO' ? '최신 음원' : uiLanguage === 'JA' ? '最新のトラック' : 'Latest Tracks'}</span>
              {isFreeNav('latest') && <FreeBadge className="ml-auto" />}
              {hasNew && (
                <span className="ml-1.5 text-[10px] font-black italic px-2 py-0.5 rounded-[5px] bg-[#a3e635] text-black leading-none shadow-sm">
                  NEW
                </span>
              )}
            </Link>

            {/* 카테고리 */}
            <Link 
              href="/search" 
              onClick={() => setActiveTab('search')}
              className={`flex items-center gap-[14px] py-[10px] px-[14px] rounded-[10px] transition-all duration-200 font-semibold text-[14px] ${
                activeTab === 'search' 
                  ? 'text-white shadow-md border border-white/20' 
                  : 'text-zinc-400 hover:text-white bg-[#14161b]/80 hover:bg-[#1c1f26] border border-white/[0.04]'
              }`}
              style={activeTab === 'search' ? { background: 'linear-gradient(90deg, #14b48b 0%, #289eba 50%, #3688e9 100%)' } : {}}
            >
              <Search className="w-5 h-5 text-current shrink-0 stroke-[2.2px]" />
              <span className="leading-none">{uiLanguage === 'KO' ? '카테고리' : uiLanguage === 'JA' ? 'カテゴリー' : 'Category'}</span>
              {isFreeNav('search') && <FreeBadge className="ml-auto" />}
            </Link>

            {/* 커뮤니티 */}
            <Link
              href="/community"
              onClick={() => setActiveTab('community')}
              className={`flex items-center gap-[14px] py-[10px] px-[14px] rounded-[10px] transition-all duration-200 font-semibold text-[14px] ${
                activeTab === 'community'
                  ? 'text-white shadow-md border border-white/20'
                  : 'text-zinc-400 hover:text-white bg-[#14161b]/80 hover:bg-[#1c1f26] border border-white/[0.04]'
              }`}
              style={activeTab === 'community' ? { background: 'linear-gradient(90deg, #14b48b 0%, #289eba 50%, #3688e9 100%)' } : {}}
            >
              <MessagesSquare className="w-5 h-5 text-current shrink-0 stroke-[2.2px]" />
              <span className="leading-none">{uiLanguage === 'KO' ? '커뮤니티' : uiLanguage === 'JA' ? 'コミュニティ' : 'Community'}</span>
              {isFreeNav('community') && <FreeBadge className="ml-auto" />}
            </Link>

            {/* 내 채널 */}
            <Link 
              href="/profile?tab=public" 
              onClick={() => setActiveTab('profile')}
              className={`flex items-center gap-[14px] py-[10px] px-[14px] rounded-[10px] transition-all duration-200 font-semibold text-[14px] ${
                activeTab === 'profile'
                  ? 'text-white shadow-md border border-white/20' 
                  : 'text-zinc-400 hover:text-white bg-[#14161b]/80 hover:bg-[#1c1f26] border border-white/[0.04]'
              }`}
              style={activeTab === 'profile' ? { background: 'linear-gradient(90deg, #14b48b 0%, #289eba 50%, #3688e9 100%)' } : {}}
            >
              <User className="w-5 h-5 text-current shrink-0 stroke-[2.2px]" />
              <span className="leading-none">{uiLanguage === 'KO' ? '내 채널' : uiLanguage === 'JA' ? 'マイチャンネル' : 'My Channel'}</span>
              {isFreeNav('profile') && <FreeBadge className="ml-auto" />}
            </Link>

            {/* 채널 및 음원 관리 */}
            <Link 
              href="/profile?tab=private" 
              onClick={() => setActiveTab('audio-management')}
              className={`flex items-center gap-[14px] py-[10px] px-[14px] rounded-[10px] transition-all duration-200 font-semibold text-[14px] ${
                activeTab === 'audio-management'
                  ? 'text-white shadow-md border border-white/20' 
                  : 'text-zinc-400 hover:text-white bg-[#14161b]/80 hover:bg-[#1c1f26] border border-white/[0.04]'
              }`}
              style={activeTab === 'audio-management' ? { background: 'linear-gradient(90deg, #14b48b 0%, #289eba 50%, #3688e9 100%)' } : {}}
            >
              <Music className="w-5 h-5 text-current shrink-0 stroke-[2.2px]" />
              <span className="leading-none">{uiLanguage === 'KO' ? '음원 관리' : uiLanguage === 'JA' ? 'オーディオ管理' : 'Audio Management'}</span>
              {isFreeNav('audio-management') && <FreeBadge className="ml-auto" />}
            </Link>

            {/* 멤버십·크리에이터 요금제 안내 — 이벤트 기간 무료 */}
            <Link
              href="/membership"
              onClick={() => setActiveTab('membership')}
              className={`flex items-center gap-[14px] py-[10px] px-[14px] rounded-[10px] transition-all duration-200 font-semibold text-[14px] ${
                activeTab === 'membership'
                  ? 'text-white shadow-md border border-white/20'
                  : 'text-zinc-400 hover:text-white bg-[#14161b]/80 hover:bg-[#1c1f26] border border-white/[0.04]'
              }`}
              style={activeTab === 'membership' ? { background: 'linear-gradient(90deg, #14b48b 0%, #289eba 50%, #3688e9 100%)' } : {}}
            >
              <Gift className="w-5 h-5 text-current shrink-0 stroke-[2.2px]" />
              <span className="leading-none">{uiLanguage === 'KO' ? '멤버십·요금제' : uiLanguage === 'JA' ? 'メンバーシップ' : 'Membership'}</span>
            </Link>

            {/* Divider */}
            <div className="h-px bg-white/[0.06] my-2 mx-2" />

            <div className="flex flex-col gap-1">
              <Link 
                href="/library" 
                onClick={() => {
                  setActiveTab('library')
                  setActivePlaylistId(null)
                }}
                className={`flex items-center gap-[14px] py-[10px] px-[14px] rounded-[10px] transition-all duration-200 font-semibold text-[14px] ${
                  activeTab === 'library' && !activePlaylistId
                    ? 'text-white shadow-md border border-white/20' 
                    : 'text-zinc-400 hover:text-white bg-[#14161b]/80 hover:bg-[#1c1f26] border border-white/[0.04]'
                }`}
                style={activeTab === 'library' && !activePlaylistId ? { background: 'linear-gradient(90deg, #14b48b 0%, #289eba 50%, #3688e9 100%)' } : {}}
              >
                <Library className="w-5 h-5 text-current shrink-0 stroke-[2.2px]" />
                <span className="leading-none">{uiLanguage === 'KO' ? '플레이리스트' : uiLanguage === 'JA' ? 'プレイリスト' : 'Playlist'}</span>
              {isFreeNav('library') && <FreeBadge className="ml-auto" />}
              </Link>

              {/* Nested playlists (subfolder style) */}
              <div className="flex flex-col pl-[12px] pr-[4px] mt-1 gap-1 max-h-[220px] overflow-y-auto custom-scrollbar border-l border-white/10 ml-[22px]">
                {/* 좋아요 표시한 음악 (Liked Songs) */}
                <Link
                  href="/library?playlistId=liked"
                  onClick={() => {
                    setActiveTab('library')
                    setActivePlaylistId('liked')
                  }}
                  className={`flex items-center gap-[10px] py-[7px] px-[12px] rounded-[8px] transition-all text-[12px] font-bold tracking-wide truncate ${
                    activeTab === 'library' && activePlaylistId === 'liked'
                      ? 'text-[#2ee6a8] bg-[#0c9965]/15 border border-[#0c9965]/40 font-extrabold'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                  }`}
                >
                  <Heart className="w-3.5 h-3.5 shrink-0 text-current" />
                  <span className="truncate">{uiLanguage === 'KO' ? '좋아요 표시한 곡' : uiLanguage === 'JA' ? 'お気に入りの曲' : 'Liked Songs'}</span>
                </Link>

                {/* 좋아요 표시한 앨범 (Liked Albums) */}
                <Link
                  href="/library?playlistId=liked-albums"
                  onClick={() => {
                    setActiveTab('library')
                    setActivePlaylistId('liked-albums')
                  }}
                  className={`flex items-center gap-[10px] py-[7px] px-[12px] rounded-[8px] transition-all text-[12px] font-bold tracking-wide truncate ${
                    activeTab === 'library' && activePlaylistId === 'liked-albums'
                      ? 'text-[#2ee6a8] bg-[#0c9965]/15 border border-[#0c9965]/40 font-extrabold'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                  }`}
                >
                  <Disc className="w-3.5 h-3.5 shrink-0 text-current" />
                  <span className="truncate">{uiLanguage === 'KO' ? '좋아요 표시한 앨범' : uiLanguage === 'JA' ? 'お気に入りのアルバム' : 'Liked Albums'}</span>
                </Link>

                {/* Custom user playlists list */}
                {user && playlists.map((pl) => (
                  <Link
                    key={pl.id}
                    href={`/library?playlistId=${pl.id}`}
                    onClick={() => {
                      setActiveTab('library')
                      setActivePlaylistId(pl.id)
                    }}
                    className={`flex items-center gap-[10px] py-[7px] px-[12px] rounded-[8px] transition-all text-[12px] font-bold tracking-wide truncate ${
                      activeTab === 'library' && activePlaylistId === pl.id
                        ? 'text-[#2ee6a8] bg-[#0c9965]/15 border border-[#0c9965]/40 font-extrabold'
                        : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                    }`}
                  >
                    <ListMusic className="w-3.5 h-3.5 text-current shrink-0" />
                    <span className="truncate" title={pl.title}>{pl.title}</span>
                  </Link>
                ))}
              </div>
            </div></nav>
        </div>

        {/* Sidebar Footer (Admin Shortcut if logged in as admin) */}
        <div className="flex flex-col gap-4">
          {isAdmin && (
            <Link
              href="/admin/music"
              className="flex items-center justify-center gap-2 w-full py-3 bg-primary/10 border border-primary/20 text-primary hover:bg-primary/15 text-xs font-bold rounded-xl transition-all cursor-pointer"
            >
              <Shield className="w-4 h-4" />
              <span>{uiLanguage === 'KO' ? '어드민 관리자' : uiLanguage === 'JA' ? '管理者' : 'Administrator'}</span>
            </Link>
          )}

          {/* 쿠키플레이 소속 표기 — 만드는 회사와 허브로 돌아가는 길 */}
          <div className="flex flex-col gap-1 border-t border-outline-variant/10 pt-4">
            <a
              href="https://cookieplay.app"
              target="_blank"
              rel="noreferrer noopener"
              className="text-[11px] font-semibold text-on-surface-variant hover:text-on-surface transition-colors w-fit"
            >
              🍪 CookiePlay
            </a>
            <span className="text-[10px] text-on-surface-variant/60">© 2026 APPLESEED</span>
            <LegalFooterLinks className="mt-1 !text-on-surface-variant/60" />
          </div>
        </div>
      </aside>

      {/* Main Canvas */}
      {/* 모바일 아래 여백은 플레이어(h-24) + 하단 내비(h-24) = 12rem 만큼 비운다 */}
      <div className={`flex-1 flex flex-col min-h-screen relative pb-48 bg-surface transition-all duration-300 md:min-h-0 md:pb-6 md:ml-[280px] md:mt-3 md:mb-[108px] md:overflow-y-auto custom-scrollbar md:rounded-lg md:border md:border-outline-variant ${
        isNowPlayingOpen && isWideForPanel ? 'md:mr-[384px]' : 'md:mr-3'
      }`}>
        
        {/* Shell: Top Navigation */}
        {/* Shell: Top Navigation */}
        <header className="w-full h-16 z-40 bg-surface/80 backdrop-blur-xl sticky top-10 md:top-0 border-b border-outline-variant/10">
          <div className="max-w-7xl mx-auto w-full h-full flex justify-between items-center px-[32px]">
            <div className="flex items-center gap-[16px] flex-1">
              <div className="hidden md:flex gap-[8px]">
                <button 
                  onClick={() => router.back()} 
                  className="w-8 h-8 rounded-full bg-surface-container-highest flex items-center justify-center text-on-surface transition-all active:scale-95 cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5 text-on-surface" />
                </button>
                <button 
                  onClick={() => router.forward()} 
                  className="w-8 h-8 rounded-full bg-surface-container-highest flex items-center justify-center text-on-surface transition-all active:scale-95 cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5 text-on-surface" />
                </button>
              </div>
              
              <div className="relative w-full max-w-md group">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant" />
                <input 
                  type="text"
                  placeholder={uiLanguage === 'KO' ? '어떤 음악을 듣고 싶으신가요?' : uiLanguage === 'JA' ? '何を聴きたいですか？' : 'What do you want to listen to?'}
                  className="w-full bg-surface-container-high border-none rounded-full pl-10 pr-[16px] py-[4px] text-[16px] leading-[24px] text-on-surface focus:ring-2 ring-primary/20 transition-all placeholder:text-on-surface-variant/50 focus:outline-none"
                  onChange={(e) => {
                    // Debounce so we don't trigger a full server render per keystroke.
                    const value = e.target.value
                    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current)
                    searchDebounceRef.current = setTimeout(() => {
                      router.push(`/search?q=${encodeURIComponent(value)}`)
                    }, 300)
                  }}
                />
              </div>
            </div>

            <div className="flex items-center gap-[24px] ml-auto shrink-0 justify-end">
              {/* Language Switcher */}
              <div className="flex items-center rounded-full border border-outline-variant/15 bg-surface-container-lowest/60 p-0.5">
                <button 
                  onClick={() => handleLanguageChange('EN')}
                  className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold transition-all duration-200 cursor-pointer ${uiLanguage === 'EN' ? 'bg-white/[0.06] text-white' : 'text-on-surface-variant hover:text-on-surface'}`}
                >
                  EN
                </button>
                <button 
                  onClick={() => handleLanguageChange('KO')}
                  className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold transition-all duration-200 cursor-pointer ${uiLanguage === 'KO' ? 'bg-white/[0.06] text-white' : 'text-on-surface-variant hover:text-on-surface'}`}
                >
                  KO
                </button>
                <button 
                  onClick={() => handleLanguageChange('JA')}
                  className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold transition-all duration-200 cursor-pointer ${uiLanguage === 'JA' ? 'bg-white/[0.06] text-white' : 'text-on-surface-variant hover:text-on-surface'}`}
                >
                  JA
                </button>
              </div>

              {/* Notification (Bell) */}
              <div className="relative">
                <button 
                  onClick={handleOpenAnnouncements}
                  className="text-on-surface-variant hover:bg-surface-variant/50 p-[8px] rounded-full transition-all relative cursor-pointer flex items-center justify-center"
                >
                  <Bell className="w-5 h-5" />
                  {hasUnread && (
                    <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-primary"></span>
                  )}
                </button>
              </div>

              {/* User Dropdown */}
              <div className="relative flex items-center" ref={authDropdownRef}>
                {user ? (
                  <button 
                    onClick={() => setIsAuthMenuOpen(!isAuthMenuOpen)}
                    className="w-8 h-8 rounded-full overflow-hidden border border-outline-variant/30 flex items-center justify-center cursor-pointer transition-all hover:scale-105 bg-surface-container-high shrink-0"
                  >
                    {displayAvatar ? (
                      <img 
                        src={displayAvatar}
                        alt="User profile"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-4 h-4 text-on-surface-variant" />
                    )}
                  </button>
                ) : (
                  <Link 
                    href="/login"
                    className="w-8 h-8 rounded-full overflow-hidden border border-outline-variant/30 flex items-center justify-center cursor-pointer transition-all hover:scale-105 bg-surface-container-high"
                  >
                    <User className="w-4 h-4 text-on-surface-variant" />
                  </Link>
                )}

                {/* User Dropdown Menu */}
                {isAuthMenuOpen && user && (
                  <div className="absolute right-0 top-full mt-2 w-60 rounded-2xl border border-outline-variant/15 bg-surface-container-highest/95 p-3 shadow-2xl backdrop-blur-xl z-[100] ring-1 ring-white/5 animate-dropdown-in">
                    <div className="flex flex-col">
                      <div className="flex items-center gap-3 border-b border-outline-variant/10 pb-4 mb-2 px-2 pt-1">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-container-high border-2 border-primary overflow-hidden">
                          {displayAvatar ? (
                            <img src={displayAvatar} alt="Profile" className="w-full h-full object-cover" />
                          ) : (
                            <span className="text-[#070709] font-black">{user.email?.[0]?.toUpperCase() || 'U'}</span>
                          )}
                        </div>
                        <div className="flex flex-col overflow-hidden">
                          <div className="flex items-center gap-1.5 mb-0.5">
                            <span className="relative flex h-1.5 w-1.5">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-primary"></span>
                            </span>
                            <span className="text-[8px] text-primary font-extrabold tracking-wider">ONLINE</span>
                          </div>
                          <p className="text-xs font-bold text-on-surface truncate" title={profile?.display_name || user.email}>
                            {profile?.display_name || user.email}
                          </p>
                          {isAdmin && (
                            <span className="inline-flex w-fit mt-1 text-[8px] bg-primary/10 border border-primary/25 text-primary px-1.5 py-0.5 rounded font-extrabold tracking-wider">
                              ADMINISTRATOR
                            </span>
                          )}
                        </div>
                      </div>
                      
                      <div className="flex flex-col gap-0.5">
                        <Link 
                          href="/profile" 
                          onClick={() => setIsAuthMenuOpen(false)}
                          className="flex items-center gap-2.5 w-full px-3 py-2 text-xs font-bold text-on-surface-variant hover:text-on-surface hover:bg-white/[0.05] rounded-xl transition-all group text-left cursor-pointer"
                        >
                          <User className="w-4 h-4 text-zinc-400 group-hover:text-white transition-colors" />
                          {uiLanguage === 'KO' ? '내 채널' : uiLanguage === 'JA' ? 'マイチャンネル' : 'My Channel'}
                        </Link>

                        <Link 
                          href="/settings" 
                          onClick={() => setIsAuthMenuOpen(false)}
                          className="flex items-center gap-2.5 w-full px-3 py-2 text-xs font-bold text-on-surface-variant hover:text-on-surface hover:bg-white/[0.05] rounded-xl transition-all group text-left cursor-pointer"
                        >
                          <Settings className="w-4 h-4 text-zinc-400 group-hover:text-white transition-colors" />
                          {uiLanguage === 'KO' ? '설정 및 관리' : uiLanguage === 'JA' ? '設定と管理' : 'Settings & Management'}
                        </Link>

                        <button 
                          onClick={handleSignOut} 
                          className="flex items-center gap-2.5 w-full px-3 py-2 text-xs font-bold text-on-surface-variant hover:text-on-surface hover:bg-white/[0.05] rounded-xl transition-all group text-left cursor-pointer"
                        >
                          <LogOut className="w-4 h-4 text-zinc-400 group-hover:text-white transition-colors" />
                          {uiLanguage === 'KO' ? '로그아웃' : uiLanguage === 'JA' ? 'ログアウト' : 'Log Out'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Unread Announcements Marquee */}
        {hasUnread && announcements.length > 0 && (
          <div className="w-full bg-primary/[0.03] border-b border-primary/10 py-2 px-4 flex items-center relative overflow-hidden z-30">
            <style>{`
              @keyframes marquee {
                0% { transform: translateX(100vw); }
                100% { transform: translateX(-100%); }
              }
              .animate-marquee {
                animation: marquee 20s linear infinite;
                display: inline-block;
                white-space: nowrap;
                will-change: transform;
              }
              .animate-marquee:hover {
                animation-play-state: paused;
              }
            `}</style>
            <div className="bg-primary text-black rounded-full w-5 h-5 flex items-center justify-center shrink-0 z-10 font-black text-xs shadow-[0_0_10px_rgba(255,45,143,0.4)]">!</div>
            <div className="flex-1 overflow-hidden ml-3 relative whitespace-nowrap mask-image-linear-gradient h-5 flex items-center">
              <div className="animate-marquee cursor-default">
                <span className="text-primary font-extrabold mr-2 tracking-wide">[공지사항]</span>
                <span className="text-gray-200 text-sm font-medium">{announcements[0].title}: {announcements[0].content}</span>
              </div>
            </div>
            <button 
              onClick={handleOpenAnnouncements}
              className="text-xs text-primary shrink-0 z-10 ml-4 font-bold bg-[#080808] pl-2 hover:text-white transition-colors cursor-pointer"
            >
              {uiLanguage === 'KO' ? '자세히 보기' : uiLanguage === 'JA' ? '詳細を見る' : 'View Details'}
            </button>
          </div>
        )}

        {/* Content Children */}
        <main className="flex-1 px-[32px] py-[24px]">
          <div key={pathname} className="animate-fade-in-up w-full">
            {children}
          </div>
        </main>
      </div>

      {/* Shell: Bottom Navigation (Mobile Only) */}
      <nav className="md:hidden fixed bottom-0 left-0 w-full z-[60] flex items-center justify-between px-[32px] h-24 glass-panel border-t border-outline-variant/10">
        <Link 
          href="/" 
          className={`flex flex-col items-center gap-[4px] cursor-pointer ${
            activeTab === 'home' ? 'text-primary' : 'text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <Home className="w-5 h-5 text-current" />
          <span className="text-[12px] font-medium tracking-[0.02em]">{uiLanguage === 'KO' ? '홈' : uiLanguage === 'JA' ? 'ホーム' : 'Home'}</span>
        </Link>
        <Link 
          href="/search" 
          className={`flex flex-col items-center gap-[4px] cursor-pointer ${
            activeTab === 'search' ? 'text-primary' : 'text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <Search className="w-5 h-5 text-current" />
          <span className="text-[12px] font-medium tracking-[0.02em]">{uiLanguage === 'KO' ? '카테고리' : uiLanguage === 'JA' ? 'カテゴリー' : 'Category'}</span>
        </Link>
        <Link 
          href="/library" 
          className={`flex flex-col items-center gap-[4px] cursor-pointer ${
            activeTab === 'library' || activeTab === 'liked' ? 'text-primary' : 'text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <Library className="w-5 h-5 text-current" />
          <span className="text-[12px] font-medium tracking-[0.02em]">{uiLanguage === 'KO' ? '플레이리스트' : uiLanguage === 'JA' ? 'プレイリスト' : 'Playlist'}</span>
        </Link>
        <Link
          href="/community"
          className={`flex flex-col items-center gap-[4px] cursor-pointer ${
            activeTab === 'community' ? 'text-primary' : 'text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <MessagesSquare className="w-5 h-5 text-current" />
          <span className="text-[12px] font-medium tracking-[0.02em]">{uiLanguage === 'KO' ? '커뮤니티' : uiLanguage === 'JA' ? 'コミュニティ' : 'Community'}</span>
        </Link>
      </nav>

      {/* Announcements Modal */}
      {isAnnouncementsOpen && (
        <div 
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setIsAnnouncementsOpen(false)}
        >
          <div 
            className="w-full max-w-lg rounded-2xl border border-outline-variant/15 bg-surface-container shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-outline-variant/10 p-5 bg-surface-container-lowest">
              <h3 className="text-sm font-bold text-on-surface flex items-center gap-2">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[#070709] text-[10px] font-black font-sans">!</span>
                {uiLanguage === 'KO' ? '공지사항' : uiLanguage === 'JA' ? 'お知らせ' : 'Announcements'}
              </h3>
              <button 
                onClick={() => setIsAnnouncementsOpen(false)} 
                className="text-zinc-555 hover:text-white p-1 rounded-lg hover:bg-white/[0.03] cursor-pointer"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            
            <div className="flex flex-col gap-4 p-6 overflow-y-auto custom-scrollbar flex-1">
              {announcements.length === 0 ? (
                <div className="text-center text-on-surface-variant py-10 font-bold text-xs">{uiLanguage === 'KO' ? '등록된 공지사항이 없습니다.' : uiLanguage === 'JA' ? 'お知らせはありません。' : 'No announcements.'}</div>
              ) : (
                announcements.map((ann) => (
                  <div key={ann.id} className="border-b border-outline-variant/5 pb-4 mb-4 last:border-0 last:pb-0 last:mb-0">
                    <h4 className="text-xs font-bold text-on-surface mb-2">{ann.title}</h4>
                    <p className="text-xs text-on-surface-variant whitespace-pre-wrap leading-relaxed">{ann.content}</p>
                    <div className="mt-2 text-[9px] text-zinc-655 font-bold">
                      {new Date(ann.created_at).toLocaleString(uiLanguage === 'KO' ? 'ko-KR' : uiLanguage === 'JA' ? 'ja-JP' : 'en-US')}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <PersistentPlayer hasMobileNav hasSidePanel />
      <NowPlayingPanel />
    </div>
  )
}
