'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { BASE_PATH, withBase } from '@/lib/basePath'
import type { Track } from '@/types/music'

/**
 * 쿠키뮤직 라이트 공용 상태 — 로그인 여부, 좋아요, 토스트, 곡 메뉴(바텀시트).
 * 좋아요는 기존 `/api/likes`(로그인 필요)를 그대로 쓴다.
 */
interface LiteCtx {
  /** null = 아직 모름(화면이 뜬 직후). 로그인 여부는 서버 렌더가 아니라 클라이언트가 물어봐 정한다 */
  signedIn: boolean | null
  isLiked: (id: string) => boolean
  likeCount: (t: Track) => number
  toggleLike: (t: Track) => Promise<void>
  toast: (msg: string) => void
  menuTrack: Track | null
  openMenu: (t: Track) => void
  closeMenu: () => void
  toastMsg: string | null
}

const Ctx = createContext<LiteCtx | null>(null)

export function useLite(): LiteCtx {
  const v = useContext(Ctx)
  if (!v) throw new Error('LiteProvider 밖에서 useLite 를 불렀습니다')
  return v
}

export function goLogin() {
  // 로그인 화면이 next 에 basePath 를 다시 붙이므로 여기서는 /music 을 떼고 넘긴다(안 떼면 /music/music/m → 404).
  const path = window.location.pathname.startsWith(BASE_PATH + '/')
    ? window.location.pathname.slice(BASE_PATH.length)
    : window.location.pathname
  const here = path + window.location.search
  window.location.href = `${withBase('/login')}?next=${encodeURIComponent(here)}`
}

/** 로그아웃 — 서버 쿠키 지우고 클라이언트 세션도 끊은 뒤 라이트 홈으로 */
export async function goLogout() {
  try {
    await fetch(withBase('/api/auth/signout'), { method: 'POST' })
    const { createClient } = await import('@/lib/supabase/client')
    await createClient().auth.signOut()
  } catch {
    /* 실패해도 홈으로 보내 상태를 다시 읽게 한다 */
  }
  window.location.href = withBase('/m')
}

/** 로그인 쿠키가 있는지만 먼저 본다(네트워크 없이) — 확인 응답이 오기 전 헤더가 덜 깜박이게 하는 힌트 */
function hasAuthCookie(): boolean {
  try {
    return /(?:^|;\s*)sb-[^=]*-auth-token/.test(document.cookie)
  } catch {
    return false
  }
}

export function LiteProvider({ children }: { children: React.ReactNode }) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null)
  const [liked, setLiked] = useState<Set<string>>(() => new Set())
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [menuTrack, setMenuTrack] = useState<Track | null>(null)
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const [timer, setTimer] = useState<ReturnType<typeof setTimeout> | null>(null)

  // 공개 페이지는 서버에서 로그인 여부를 모르는 채로 캐시된다 — 화면이 뜬 뒤 한 번 물어 채운다
  useEffect(() => {
    let live = true
    setSignedIn(hasAuthCookie())
    fetch(withBase('/api/lite/me'), { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!live || !d) return
        setSignedIn(!!d.signedIn)
        setLiked((prev) => new Set([...prev, ...(d.likedIds || [])]))
      })
      .catch(() => { if (live) setSignedIn((v) => v ?? false) })
    return () => { live = false }
  }, [])

  const toast = useCallback((msg: string) => {
    setToastMsg(msg)
    setTimer((old) => {
      if (old) clearTimeout(old)
      return setTimeout(() => setToastMsg(null), 2200)
    })
  }, [])

  const toggleLike = useCallback(
    async (t: Track) => {
      if (signedIn === false) {
        goLogin()
        return
      }
      const was = liked.has(t.id)
      const apply = (on: boolean) =>
        setLiked((prev) => {
          const next = new Set(prev)
          if (on) next.add(t.id)
          else next.delete(t.id)
          return next
        })
      apply(!was)
      try {
        const res = await fetch('/api/likes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ track_id: t.id }),
        })
        if (res.status === 401) {
          apply(was)
          goLogin()
          return
        }
        if (!res.ok) throw new Error('like failed')
        const data = await res.json()
        apply(!!data.liked)
        if (typeof data.like_count === 'number') setCounts((c) => ({ ...c, [t.id]: data.like_count }))
      } catch {
        apply(was)
        toast('좋아요를 처리하지 못했어요. 잠시 뒤 다시 해 주세요')
      }
    },
    [signedIn, liked, toast]
  )

  const value = useMemo<LiteCtx>(
    () => ({
      signedIn,
      isLiked: (id) => liked.has(id),
      likeCount: (t) => counts[t.id] ?? t.like_count ?? 0,
      toggleLike,
      toast,
      menuTrack,
      openMenu: setMenuTrack,
      closeMenu: () => setMenuTrack(null),
      toastMsg,
    }),
    [signedIn, liked, counts, toggleLike, toast, menuTrack, toastMsg]
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
