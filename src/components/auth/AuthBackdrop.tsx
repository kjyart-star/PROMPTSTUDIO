'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { withBase } from '@/lib/basePath'

/**
 * 로그인 화면 배경 — 쿠키드림으로 만든 드래곤 영상(소리 없음, 반복).
 * 정지 그림을 먼저 깔고, 지금 보이는 칸(media)에서만 영상을 받는다. 동작 줄이기 설정이면 그림만 보인다.
 */
export function AuthBackdrop({ video, media, className }: { video: string; media: string; className: string }) {
  const [play, setPlay] = useState(false)

  useEffect(() => {
    const shown = window.matchMedia?.(media)
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!shown || !still) return
    const update = () => setPlay(shown.matches && !still.matches)
    update()
    shown.addEventListener('change', update)
    still.addEventListener('change', update)
    return () => {
      shown.removeEventListener('change', update)
      still.removeEventListener('change', update)
    }
  }, [media])

  return (
    <>
      <Image
        src={withBase('/images/auth-dragon.webp')}
        alt=""
        aria-hidden="true"
        fill
        className={`object-cover ${className}`}
        priority
        unoptimized={true}
      />
      {play && (
        <video
          src={withBase(video)}
          autoPlay
          muted
          loop
          playsInline
          disablePictureInPicture
          aria-hidden="true"
          tabIndex={-1}
          className={`absolute inset-0 h-full w-full object-cover pointer-events-none ${className}`}
        />
      )}
    </>
  )
}
