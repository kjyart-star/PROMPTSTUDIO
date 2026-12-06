'use client'

import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { withBase } from '@/lib/basePath'
import type { Track } from '@/types/music'

/**
 * 쿠키뮤직 라이트 공용 상태 — 로그인 여부, 좋아요, 토스트, 곡 메뉴(바텀시트).
 * 좋아요는 기존 `/api/likes`(로그인 필요)를 그대로 쓴다.
 */
interface LiteCtx {
  signedIn: boolean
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
  const here = window.location.pathname + window.location.search
  window.location.href = `${withBase('/login')}?next=${encodeURIComponent(here)}`
}

export function LiteProvider({
  signedIn,
  initialLikedIds,
  children,
}: {
  signedIn: boolean
  initialLikedIds: string[]
  children: React.ReactNode
}) {
  const [liked, setLiked] = useState<Set<string>>(() => new Set(initialLikedIds))
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [menuTrack, setMenuTrack] = useState<Track | null>(null)
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const [timer, setTimer] = useState<ReturnType<typeof setTimeout> | null>(null)

  const toast = useCallback((msg: string) => {
    setToastMsg(msg)
    setTimer((old) => {
      if (old) clearTimeout(old)
      return setTimeout(() => setToastMsg(null), 2200)
    })
  }, [])

  const toggleLike = useCallback(
    async (t: Track) => {
      if (!signedIn) {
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
