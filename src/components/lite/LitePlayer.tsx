'use client'

import { useEffect, useMemo, useRef } from 'react'
import { Pause, Play, SkipBack, SkipForward, Heart, Volume2, VolumeX, Share2 } from 'lucide-react'
import { usePlayerStore, hydrateVolume, hydratePlayMode } from '@/stores/playerStore'
import { attachSpectrumTap, getSpectrumTap } from '@/lib/audio/spectrumTap'
import { resolveStudioAudioUrl, cachedAudioUrl } from '@/lib/studio/audioUrl'
import { withCorsCacheKey, bustCorsCacheKey } from '@/lib/audio/corsUrl'
import { CDN_ORIGINS } from '@/lib/publicTrack'
import { handlePlayerShortcut } from '@/components/player/playerShortcuts'
import { withBase } from '@/lib/basePath'
import { useLite } from './LiteContext'
import { currentLyricIdx, fmtTime, parseLyrics, shareTrack, trackArtist, trackCover } from '@/lib/lite/format'
import type { Track } from '@/types/music'

/**
 * 라이트 전용 플레이어 — PersistentPlayer 의 핵심(서명 URL·30초 재생 기록·다음 곡)만 옮겼다.
 * 상태는 같은 playerStore 를 쓴다. 화면은 모바일 미니플레이어 / PC 하단 바 두 벌.
 */

/** 우리 음원 CDN 의 전체 주소는 공개 곡만 내주므로 서버 라우트로 키를 풀어 받는다(운영 audioUrl 과 같은 판정) */
const isOwnCdnUrl = (u: string) => CDN_ORIGINS.some((o) => u.startsWith(`${o}/`))

const isIOSDevice = () =>
  typeof navigator !== 'undefined' &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1))

export function useCurrentLyric(track: Track | null) {
  const parsed = useMemo(() => parseLyrics(track?.lyrics), [track?.id, track?.lyrics])
  const progress = usePlayerStore((s) => s.progress)
  const currentTime = usePlayerStore((s) => s.currentTime)
  const lrc = track?.lrc && track.lrc.length >= 2 ? track.lrc : null
  if (lrc) {
    // 시간 맞춤 가사가 있으면 그 시간표로 현재 줄을 고른다
    let k = -1
    for (let i = 0; i < lrc.length; i++) if (lrc[i].t <= currentTime) k = i
    return { parsed, idx: k, line: k >= 0 ? lrc[k].text : '' }
  }
  const idx = currentLyricIdx(parsed.count, progress)
  const line = idx >= 0 ? parsed.lines.find((l) => l.idx === idx)?.text ?? '' : ''
  return { parsed, idx, line }
}

/** 화면에 안 보이는 오디오 엔진 — PersistentPlayer(운영)와 같은 재생 규칙: 서버 서명 주소·CORS 폴백·유효 재생 세션 */
export function AudioEngine() {
  const audioRef = useRef<HTMLAudioElement>(null)
  const loadedIdRef = useRef<string | null>(null)
  const switchingRef = useRef(false)
  const corsFallbackRef = useRef(false)
  const endedLoadedIdRef = useRef<string | null>(null)
  const { toast } = useLite()
  const track = usePlayerStore((s) => s.currentTrack)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const volume = usePlayerStore((s) => s.volume)
  const isMuted = usePlayerStore((s) => s.isMuted)
  const seekTrigger = usePlayerStore((s) => s.seekTrigger)
  const currentTime = usePlayerStore((s) => s.currentTime)
  const duration = usePlayerStore((s) => s.duration)
  const hasLoggedPlay = usePlayerStore((s) => s.hasLoggedPlay)

  useEffect(() => { hydrateVolume(); hydratePlayMode() }, [])

  // 곡 하나를 audio 에 붙이고 재생 — 곡 변경 effect 와 곡 끝(onEnded)이 같이 쓴다
  const startTrack = (a: HTMLAudioElement, t: Track, url: string) => {
    const st = usePlayerStore.getState
    corsFallbackRef.current = false
    switchingRef.current = true
    loadedIdRef.current = t.id
    // 스펙트럼 분석은 CORS 로 불러온 음원에서만 된다 — 운영 플레이어와 같은 규칙.
    // iOS 는 분석을 안 붙이므로 CORS 로 부를 이유가 없다(CORS 실패→다시 불러오기가 잠금 화면에서 재생 깜박임을 만든다)
    if (/^https?:/.test(url) && !isIOSDevice()) a.crossOrigin = 'anonymous'
    else if (!getSpectrumTap(a)) a.removeAttribute('crossorigin')
    a.src = a.crossOrigin === 'anonymous' ? withCorsCacheKey(url) : url
    a.load()
    if (st().isPlaying) {
      a.play().catch((err) => {
        if ((err as Error)?.name === 'NotSupportedError' && a.crossOrigin === 'anonymous' && !corsFallbackRef.current) return
        if ((err as Error)?.name === 'NotAllowedError') { switchingRef.current = false; st()._setIsPlaying(false); return }
        switchingRef.current = false
        st()._setIsPlaying(false)
        toast('음원을 재생하지 못했어요')
      })
    }
  }

  // 이전·다음 곡 — 잠금 화면·곡 끝에선 React effect·주소 요청이 늦어 재생이 막히므로, 받아 둔 주소로 같은 audio 에 바로 붙여 재생
  const advance = (dir: 'next' | 'prev') => {
    const s = usePlayerStore.getState()
    const prevId = s.currentTrack?.id
    if (dir === 'next') s.next()
    else s.prev()
    const a = audioRef.current
    const st = usePlayerStore.getState()
    const nt = st.currentTrack
    if (!a || !nt) return
    if (nt.id === prevId) {
      // 이전 곡 버튼이 같은 곡 처음으로 돌린 경우
      if (dir === 'prev' && st.currentTime === 0) a.currentTime = 0
      return
    }
    if (st.isPlaying && nt.file_url) {
      const url = cachedAudioUrl(nt.file_url)
      if (url) { endedLoadedIdRef.current = nt.id; startTrack(a, nt, url) }
    }
  }

  const advanceRef = useRef(advance)
  useEffect(() => { advanceRef.current = advance })

  // 곡이 바뀌면 src 를 붙이고 재생
  useEffect(() => {
    const a = audioRef.current
    if (!a || !track) return
    // 곡이 끝난 순간 onEnded 안에서 이미 붙였다(백그라운드·잠금 화면에선 effect·타이머가 늦어져 재생이 막힌다)
    if (endedLoadedIdRef.current === track.id) { endedLoadedIdRef.current = null; return }
    let live = true
    corsFallbackRef.current = false
    const st = usePlayerStore.getState
    if (loadedIdRef.current !== track.id) {
      switchingRef.current = true
      a.pause()
    }
    const fail = () => {
      switchingRef.current = false
      st()._setIsPlaying(false)
      toast('음원을 재생하지 못했어요')
    }
    const raw = track.file_url
    if (!raw) {
      fail()
    } else if (/^https?:\/\//i.test(raw) && !isOwnCdnUrl(raw)) {
      // 절대 주소는 기다리지 않고 바로 — 모바일은 제스처 직후 play() 만 허용한다
      if (live) startTrack(a, track, raw)
    } else {
      resolveStudioAudioUrl(raw).then((u) => { if (!live) return; if (u) startTrack(a, track, u); else fail() }).catch(() => live && fail())
    }
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track?.id])

  // 다음 곡 주소를 미리 받아 둔다 — 곡이 끝나는 순간 기다리지 않고 바로 붙이려고
  const nextRaw = usePlayerStore((s) => s.queue[s.queueIndex + 1]?.file_url)
  const prevRaw = usePlayerStore((s) => s.queue[s.queueIndex - 1]?.file_url)
  useEffect(() => {
    if (nextRaw) void resolveStudioAudioUrl(nextRaw)
    if (prevRaw) void resolveStudioAudioUrl(prevRaw)
  }, [nextRaw, prevRaw, track?.id])

  // 재생/정지
  useEffect(() => {
    const a = audioRef.current
    if (!a) return
    if (isPlaying) {
      if (track && loadedIdRef.current !== track.id) return
      a.play().catch(() => usePlayerStore.getState()._setIsPlaying(false))
    } else {
      a.pause()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying])

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = isMuted ? 0 : volume
  }, [volume, isMuted])

  useEffect(() => {
    if (seekTrigger !== null && audioRef.current) audioRef.current.currentTime = usePlayerStore.getState().currentTime
  }, [seekTrigger])

  // 전역 단축키(운영과 같은 키 목록)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => handlePlayerShortcut(e, audioRef)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // 실제로 들은 시간(건너뛴 구간·음소거·일시정지 제외) — 유효 재생 확인용
  const listenedRef = useRef<{ id: string | null; sec: number; sent: boolean; last?: number; session?: string | null }>({ id: null, sec: 0, sent: false })
  const trackListening = (el: HTMLAudioElement, id: string | undefined) => {
    const L = listenedRef.current
    if (L.id !== (id ?? null)) {
      L.id = id ?? null; L.sec = 0; L.sent = false; L.last = el.currentTime; L.session = null
      if (id) {
        fetch(withBase('/api/play/start'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ track_id: id }) })
          .then((r) => (r.ok ? r.json() : null)).then((d) => { if (L.id === id) L.session = d?.session ?? null }).catch(() => {})
      }
    }
    const delta = el.currentTime - (L.last ?? el.currentTime)
    L.last = el.currentTime
    if (!el.paused && !el.muted && el.volume > 0 && delta > 0 && delta < 1.5) L.sec += delta
    const need = Math.max(30, (el.duration || 0) * 0.5)
    if (id && !L.sent && L.sec >= need && Number.isFinite(need)) {
      L.sent = true
      fetch(withBase('/api/play'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ track_id: id, duration_played: Math.floor(L.sec), qualify: true, session: L.session ?? undefined, track_duration: Math.floor(el.duration || 0) || undefined }),
      }).catch(() => {})
    }
  }

  // 30초 이상 들으면 재생수 기록 1회
  useEffect(() => {
    if (!track || hasLoggedPlay || currentTime < 30) return
    fetch(withBase('/api/play'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ track_id: track.id, duration_played: Math.floor(currentTime), track_duration: Math.floor(duration || 0) || undefined }),
    }).catch(() => {})
    usePlayerStore.getState()._markPlayLogged()
  }, [currentTime, track?.id, hasLoggedPlay, track])

  // 잠금 화면·이어폰 컨트롤 — 미지원 브라우저는 조용히 건너뜀
  const syncMediaState = () => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
    const a = audioRef.current
    if (!a) return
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

  useEffect(() => {
    if (!track || typeof navigator === 'undefined' || !('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return
    try {
      const cover = new URL(trackCover(track), window.location.href).href
      const ext = (cover.split(/[?#]/)[0].split('.').pop() || '').toLowerCase()
      const type = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext === 'gif' ? 'image/gif' : 'image/jpeg'
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: trackArtist(track),
        album: track.album?.title || 'Cookie Music',
        artwork: [96, 128, 192, 256, 384, 512].map((n) => ({ src: cover, sizes: `${n}x${n}`, type })),
      })
    } catch {
      /* 일부 브라우저는 미지원 */
    }
  }, [track?.id, track])

  // 액션 핸들러는 한 번만 — 호출 시점에 스토어·audio 를 읽는다
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
    const ms = navigator.mediaSession
    const set = (action: MediaSessionAction, fn: MediaSessionActionHandler | null) => {
      try { ms.setActionHandler(action, fn) } catch { /* 이 동작은 미지원 */ }
    }
    const jump = (t: number) => {
      const a = audioRef.current
      if (!a) return
      const d = Number.isFinite(a.duration) ? a.duration : Infinity
      const to = Math.min(Math.max(t, 0), d)
      a.currentTime = to
      usePlayerStore.getState().seek(to)
      syncMediaState()
    }
    const register = () => {
      set('play', () => { usePlayerStore.setState({ isPlaying: true }); audioRef.current?.play().catch(() => {}) })
      set('pause', () => { usePlayerStore.setState({ isPlaying: false }); audioRef.current?.pause() })
      set('nexttrack', () => advanceRef.current('next'))
      set('previoustrack', () => advanceRef.current('prev'))
      set('seekto', (d) => { if (typeof d.seekTime === 'number') jump(d.seekTime) })
      // 10초 건너뛰기는 등록하지 않는다 — iOS 잠금 화면이 이전·다음 곡 버튼 대신 10초 버튼을 띄운다
      set('seekbackward', null)
      set('seekforward', null)
    }
    register()
    // iOS 는 재생이 시작된 뒤의 등록만 잠금 화면에 반영하는 경우가 있어, 첫 재생 때 한 번만 다시 등록한다
    // (매 재생마다 다시 등록하면 잠금 화면 컨트롤이 새로 그려지며 깜박인다)
    const a = audioRef.current
    const once = () => register()
    a?.addEventListener('playing', once, { once: true })
    return () => {
      a?.removeEventListener('playing', once)
      for (const act of ['play', 'pause', 'nexttrack', 'previoustrack', 'seekto', 'seekbackward', 'seekforward'] as MediaSessionAction[]) set(act, null)
    }
  }, [])

  // 전체 재생(가사) 화면이 열려 있고 재생 중일 때만 화면 꺼짐 방지 — 안 되는 브라우저는 조용히 건너뜀
  const immersiveOpen = usePlayerStore((s) => s.isImmersiveOpen)
  const keepAwake = immersiveOpen && isPlaying
  useEffect(() => {
    if (!keepAwake || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return
    let sentinel: WakeLockSentinel | null = null
    let cancelled = false
    const request = async () => {
      if (cancelled || document.visibilityState !== 'visible' || (sentinel && !sentinel.released)) return
      try {
        const s = await navigator.wakeLock.request('screen')
        if (cancelled) { s.release().catch(() => {}); return }
        sentinel = s
      } catch {
        /* 거부·미지원은 무시 */
      }
    }
    const onVisible = () => { if (document.visibilityState === 'visible') void request() }
    void request()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      sentinel?.release().catch(() => {})
      sentinel = null
    }
  }, [keepAwake])

  return (
    <audio
      ref={audioRef}
      preload="metadata"
      onPlay={() => { usePlayerStore.getState()._setIsPlaying(true); syncMediaState() }}
      onLoadedMetadata={syncMediaState}
      onDurationChange={syncMediaState}
      onSeeked={syncMediaState}
      onRateChange={syncMediaState}
      onPlaying={(e) => {
        const el = e.currentTarget
        const tap = getSpectrumTap(el)
        if (tap) { tap.resume(); return }
        void attachSpectrumTap(el).then((t) => { if (t) usePlayerStore.getState()._setGetFrequencyData(t.getFrequencyData) })
      }}
      onLoadStart={() => {
        switchingRef.current = false
      }}
      onPause={() => {
        if (!switchingRef.current) usePlayerStore.getState()._setIsPlaying(false)
        syncMediaState()
      }}
      onError={(e) => {
        const el = e.currentTarget
        // CORS 거부(또는 캐시된 비-CORS 응답)로 실패한 것이면 한 번 다시 — 분석 없이라도 소리가 우선
        if (el.crossOrigin === 'anonymous' && !corsFallbackRef.current && el.src) {
          corsFallbackRef.current = true
          const at = el.currentTime || 0
          const resumePlay = usePlayerStore.getState().isPlaying
          if (getSpectrumTap(el)) el.src = bustCorsCacheKey(el.src)
          else { el.removeAttribute('crossorigin'); el.src = el.src }
          el.load()
          if (at > 0) el.addEventListener('loadedmetadata', () => { el.currentTime = at }, { once: true })
          if (resumePlay) el.play().catch(() => usePlayerStore.getState()._setIsPlaying(false))
          return
        }
        switchingRef.current = false
        usePlayerStore.getState()._setIsPlaying(false)
        toast('음원을 재생하지 못했어요')
      }}
      onTimeUpdate={(e) => {
        const el = e.currentTarget
        usePlayerStore.getState()._setProgress(el.currentTime, el.duration || 0)
        trackListening(el, track?.id)
      }}
      onEnded={() => {
        const s = usePlayerStore.getState()
        if (s.repeatMode === 'one' && audioRef.current) {
          listenedRef.current = { id: null, sec: 0, sent: false }
          audioRef.current.currentTime = 0
          audioRef.current.play().catch(() => s._setIsPlaying(false))
          usePlayerStore.setState({ progress: 0, currentTime: 0, playStartTime: Date.now(), hasLoggedPlay: false })
        } else {
          advance('next')
        }
      }}
    />
  )
}

const iconBtn =
  'inline-flex items-center justify-center min-h-11 min-w-11 rounded-[8px] text-on-surface hover:bg-surface-container-high active:bg-surface-container-high transition-colors disabled:opacity-40'

/** 모바일 미니플레이어 (탭 바 위) — 탭하면 전체 재생 화면 */
export function MiniPlayer() {
  const { isLiked, toggleLike } = useLite()
  const track = usePlayerStore((s) => s.currentTrack)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const progress = usePlayerStore((s) => s.progress)
  const togglePlay = usePlayerStore((s) => s.togglePlay)
  const setOpen = usePlayerStore((s) => s.setImmersiveOpen)
  const { line } = useCurrentLyric(track)
  if (!track) return null
  const liked = isLiked(track.id)
  return (
    <div className="lg:hidden fixed left-2 right-2 z-40 bottom-[calc(3.5rem+env(safe-area-inset-bottom)+0.25rem)] rounded-[10px] bg-surface-container-high border border-outline-variant overflow-hidden shadow-lg">
      <div className="absolute top-0 left-0 right-0 h-[2px] bg-outline-variant">
        <div className="h-full bg-primary" style={{ width: `${Math.min(100, progress * 100)}%` }} />
      </div>
      <div className="flex items-center gap-1 pl-2 pr-1 h-16">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex items-center gap-3 flex-1 min-w-0 min-h-11 text-left"
          aria-label="전체 재생 화면 열기"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={trackCover(track)} alt="" className="w-11 h-11 rounded-[6px] object-cover shrink-0 bg-surface-container-lowest" />
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-semibold text-on-surface truncate">{track.title}</span>
            <span className="block text-[12px] text-on-surface-variant truncate">{line || trackArtist(track)}</span>
          </span>
        </button>
        <button type="button" onClick={() => toggleLike(track)} className={iconBtn} aria-label={liked ? '좋아요 취소' : '좋아요'}>
          <Heart className={`w-5 h-5 ${liked ? 'fill-current text-primary' : ''}`} />
        </button>
        <button type="button" onClick={togglePlay} className={iconBtn} aria-label={isPlaying ? '일시정지' : '재생'}>
          {isPlaying ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current" />}
        </button>
      </div>
    </div>
  )
}

/** PC 하단 재생 바 */
export function DesktopBar() {
  const { isLiked, toggleLike, toast } = useLite()
  const track = usePlayerStore((s) => s.currentTrack)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const currentTime = usePlayerStore((s) => s.currentTime)
  const duration = usePlayerStore((s) => s.duration)
  const volume = usePlayerStore((s) => s.volume)
  const isMuted = usePlayerStore((s) => s.isMuted)
  const { togglePlay, next, prev, seek, setVolume, toggleMute, setImmersiveOpen } = usePlayerStore.getState()
  if (!track) return null
  const liked = isLiked(track.id)
  const total = duration || track.duration_sec || 0
  return (
    <div className="hidden lg:flex fixed bottom-0 left-0 right-0 z-40 h-20 items-center gap-6 px-6 bg-surface-container-low border-t border-outline-variant">
      <button
        type="button"
        onClick={() => setImmersiveOpen(true)}
        className="flex items-center gap-3 w-1/4 min-w-0 text-left"
        aria-label="전체 재생 화면 열기"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={trackCover(track)} alt="" className="w-14 h-14 rounded-[6px] object-cover shrink-0 bg-surface-container-lowest" />
        <span className="min-w-0">
          <span className="block text-[14px] font-semibold text-on-surface truncate">{track.title}</span>
          <span className="block text-[12px] text-on-surface-variant truncate">{trackArtist(track)}</span>
        </span>
      </button>
      <button type="button" onClick={() => toggleLike(track)} className={iconBtn} aria-label={liked ? '좋아요 취소' : '좋아요'}>
        <Heart className={`w-5 h-5 ${liked ? 'fill-current text-primary' : ''}`} />
      </button>
      <button type="button" onClick={() => { void shareTrack(track, toast) }} className={iconBtn} aria-label="공유">
        <Share2 className="w-5 h-5" />
      </button>
      <div className="flex-1 flex flex-col items-center gap-1 min-w-0">
        <div className="flex items-center gap-2">
          <button type="button" onClick={prev} className={iconBtn} aria-label="이전 곡"><SkipBack className="w-5 h-5 fill-current" /></button>
          <button type="button" onClick={togglePlay} className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-primary text-on-primary" aria-label={isPlaying ? '일시정지' : '재생'}>
            {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current" />}
          </button>
          <button type="button" onClick={next} className={iconBtn} aria-label="다음 곡"><SkipForward className="w-5 h-5 fill-current" /></button>
        </div>
        <div className="flex items-center gap-2 w-full max-w-xl text-[11px] text-on-surface-variant">
          <span className="w-9 text-right tabular-nums">{fmtTime(currentTime)}</span>
          <input
            type="range" min={0} max={total || 1} step={0.1} value={Math.min(currentTime, total || 1)}
            onChange={(e) => seek(parseFloat(e.target.value))}
            className="flex-1 accent-[var(--cm-brand)]" aria-label="재생 위치"
          />
          <span className="w-9 tabular-nums">{fmtTime(total)}</span>
        </div>
      </div>
      <div className="flex items-center gap-2 w-1/4 justify-end">
        <button type="button" onClick={toggleMute} className={iconBtn} aria-label={isMuted ? '소리 켜기' : '소리 끄기'}>
          {isMuted || volume === 0 ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
        </button>
        <input
          type="range" min={0} max={1} step={0.01} value={isMuted ? 0 : volume}
          onChange={(e) => setVolume(parseFloat(e.target.value))}
          className="w-24 accent-[var(--cm-brand)]" aria-label="볼륨"
        />
      </div>
    </div>
  )
}
