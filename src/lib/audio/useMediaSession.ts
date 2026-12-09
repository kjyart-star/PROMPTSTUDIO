'use client'

import { useEffect, useRef, type RefObject } from 'react'
import { usePlayerStore } from '@/stores/playerStore'

/**
 * 잠금 화면·알림창·블루투스 컨트롤(Media Session) — 일반 재생기와 라이트 재생기가 같이 쓴다.
 * 곡 정보(썸네일·곡명·가수), 재생/정지/이전/다음/탐색 핸들러, 재생 상태·위치를 audio 와 맞춘다.
 * 미지원 브라우저는 조용히 건너뛴다.
 */
export interface MediaSessionInfo {
  title: string
  artist: string
  album?: string
  /** 표지 주소 — 상대 주소여도 되고, 안에서 절대 주소로 바꾼다 */
  cover: string
}

const supported = () => typeof navigator !== 'undefined' && 'mediaSession' in navigator

export function toAbsoluteUrl(u: string): string {
  return new URL(u, window.location.href).href
}

export function artworkFor(cover: string): MediaImage[] {
  const src = toAbsoluteUrl(cover)
  const ext = (src.split(/[?#]/)[0].split('.').pop() || '').toLowerCase()
  const type = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext === 'gif' ? 'image/gif' : 'image/jpeg'
  return [96, 128, 192, 256, 384, 512].map((n) => ({ src, sizes: `${n}x${n}`, type }))
}

function syncState(a: HTMLAudioElement | null) {
  if (!supported() || !a) return
  const ms = navigator.mediaSession
  try {
    ms.playbackState = a.paused ? 'paused' : 'playing'
    const d = a.duration
    if ('setPositionState' in ms && Number.isFinite(d) && d > 0) {
      ms.setPositionState({ duration: d, playbackRate: a.playbackRate || 1, position: Math.min(Math.max(a.currentTime || 0, 0), d) })
    }
  } catch {
    /* 값이 어긋나면 브라우저가 던진다 — 무시 */
  }
}

export function useMediaSession(
  audioRef: RefObject<HTMLAudioElement | null>,
  info: MediaSessionInfo | null,
  actions: { next: () => void; prev: () => void },
  trackId: string | undefined,
) {
  const actionsRef = useRef(actions)

  useEffect(() => { actionsRef.current = actions })

  // 곡 정보(썸네일·곡명)
  useEffect(() => {
    if (!info || !supported() || typeof MediaMetadata === 'undefined') return
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: info.title,
        artist: info.artist,
        album: info.album || 'Cookie Music',
        artwork: artworkFor(info.cover),
      })
    } catch {
      /* 일부 브라우저는 미지원 */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackId, info?.title, info?.artist, info?.album, info?.cover])

  // 액션 핸들러 + audio 상태 이벤트 — 호출 시점에 스토어·audio 를 읽는다
  useEffect(() => {
    if (!supported()) return
    const ms = navigator.mediaSession
    const a = audioRef.current
    const set = (action: MediaSessionAction, fn: MediaSessionActionHandler | null) => {
      try { ms.setActionHandler(action, fn) } catch { /* 이 동작은 미지원 */ }
    }
    const jump = (t: number) => {
      const el = audioRef.current
      if (!el) return
      const d = Number.isFinite(el.duration) ? el.duration : Infinity
      const to = Math.min(Math.max(t, 0), d)
      el.currentTime = to
      usePlayerStore.getState().seek(to)
      syncState(audioRef.current)
    }
    const register = () => {
      set('play', () => { usePlayerStore.setState({ isPlaying: true }); audioRef.current?.play().catch(() => {}) })
      set('pause', () => { usePlayerStore.setState({ isPlaying: false }); audioRef.current?.pause() })
      set('nexttrack', () => actionsRef.current.next())
      set('previoustrack', () => actionsRef.current.prev())
      set('seekto', (d) => { if (typeof d.seekTime === 'number') jump(d.seekTime) })
      // 10초 건너뛰기는 등록하지 않는다 — iOS 잠금 화면이 이전·다음 곡 버튼 대신 10초 버튼을 띄운다
      set('seekbackward', null)
      set('seekforward', null)
    }
    register()
    const onSync = () => syncState(audioRef.current)
    const events = ['play', 'pause', 'ended', 'loadedmetadata', 'durationchange', 'seeked', 'ratechange'] as const
    events.forEach((e) => a?.addEventListener(e, onSync))
    // timeupdate 는 자주 오므로 5초에 한 번만 위치를 갱신한다
    let last = 0
    const onTime = () => {
      const now = Date.now()
      if (now - last >= 5000) { last = now; syncState(audioRef.current) }
    }
    a?.addEventListener('timeupdate', onTime)
    // iOS 는 재생이 시작된 뒤의 등록만 잠금 화면에 반영하는 경우가 있어, 첫 재생 때 한 번만 다시 등록한다
    // (매 재생마다 다시 등록하면 잠금 화면 컨트롤이 새로 그려지며 깜박인다)
    a?.addEventListener('playing', register, { once: true })
    return () => {
      events.forEach((e) => a?.removeEventListener(e, onSync))
      a?.removeEventListener('timeupdate', onTime)
      a?.removeEventListener('playing', register)
      for (const act of ['play', 'pause', 'nexttrack', 'previoustrack', 'seekto', 'seekbackward', 'seekforward'] as MediaSessionAction[]) set(act, null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}
