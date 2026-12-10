'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { usePlayerBarStore } from '@/stores/playerBarStore'

/** `hidden` 인 동안 하단 재생 바를 가린다. 화면이 사라지면 바를 되돌린다. */
export function useHidePlayerBar(hidden: boolean) {
  const setHidden = usePlayerBarStore((s) => s.setHidden)
  useEffect(() => {
    setHidden(hidden)
    return () => setHidden(false)
  }, [hidden, setHidden])
}

/** 경로 기준 게이트 — `showOn` 으로 끝나는 경로에서만 바를 보인다(관리자 화면용). */
export function PlayerBarRouteGate({ showOn }: { showOn: string[] }) {
  const path = (usePathname() || '').replace(/\/$/, '')
  useHidePlayerBar(!showOn.some((s) => path.endsWith(s)))
  return null
}
