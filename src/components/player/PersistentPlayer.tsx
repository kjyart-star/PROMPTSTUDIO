'use client';

import { useEffect, useRef, useState } from 'react';
import { CoverImg } from '@/components/common/CoverImg'
import Link from 'next/link';
import {
  Play, Pause, SkipBack, SkipForward,
  Volume2, VolumeX, Shuffle, Repeat, Mic, ListMusic, PictureInPicture2, Heart, PanelRight, Music, Maximize2, Share2
} from 'lucide-react';
import { usePlayerStore, hydrateVolume, hydratePlayMode } from '@/stores/playerStore';
import { usePlayerBarStore } from '@/stores/playerBarStore';
import { createClient } from '@/lib/supabase/client';
import { MiniPlayerPip } from './MiniPlayerPip';
import { ImmersivePlayer } from './ImmersivePlayer';
import { ShortcutHelp } from './ShortcutHelp';
import { handlePlayerShortcut } from './playerShortcuts';
import { attachSpectrumTap, getSpectrumTap } from '@/lib/audio/spectrumTap';
import { resolveStudioAudioUrl } from '@/lib/studio/audioUrl';
import { withCorsCacheKey, bustCorsCacheKey } from '@/lib/audio/corsUrl';
import { LpDisc } from './LpDisc';
import { VolumeHud, ModeToast } from './VolumeControl';
import { withBase } from '@/lib/basePath'
import { useMediaSession } from '@/lib/audio/useMediaSession'
import { shareTrack } from '@/lib/share/track'
import { ShareTrackButton } from '@/components/common/ShareTrackButton'

// hasMobileNav — 이 화면에 모바일 하단 내비(md:hidden, h-24)가 있으면 true.
// 스트리밍 셸만 해당하고, 스튜디오·관리자 화면은 내비가 없어 종전대로 bottom-0 에 붙는다.
// hasSidePanel — 오른쪽 「지금 재생 중」 패널(NowPlayingPanel)이 이 화면에 실제로 있으면 true.
// 없는 화면(스튜디오·관리자)에서 패널 토글을 누르면 아무 반응이 없었으므로, 대신 전체 화면 「지금 재생」을 연다.
export function PersistentPlayer({ hasMobileNav = false, hasSidePanel = false }: { hasMobileNav?: boolean; hasSidePanel?: boolean }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const seekRef = useRef<HTMLInputElement>(null);

  const {
    currentTrack, isPlaying, progress, currentTime, duration,
    volume, isMuted, hasLoggedPlay, isNowPlayingOpen,
    isShuffle, repeatMode, seekTrigger,
    setImmersiveOpen,
    playTrack, togglePlay, next, prev, seek, setVolume, toggleMute, setNowPlayingOpen,
    toggleShuffle, toggleRepeatMode,
    _setIsPlaying, _setProgress, _markPlayLogged,
    _setGetFrequencyData,
  } = usePlayerStore();

  // 듣기용이 아닌 작업 화면에서는 바만 감춘다(오디오·상태는 유지). 감춘 동안 소리가 계속 나면
  // 끌 방법이 없으므로, 감추는 순간 재생 중이던 곡은 일시정지한다(곡·위치는 보존).
  const barHidden = usePlayerBarStore((s) => s.hidden);
  useEffect(() => { if (barHidden && usePlayerStore.getState().isPlaying) _setIsPlaying(false); }, [barHidden]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggleInfo = () => { if (hasSidePanel) setNowPlayingOpen(!isNowPlayingOpen); else setImmersiveOpen(true); };
  useEffect(() => { hydrateVolume(); hydratePlayMode(); }, []);
  const [isLiked, setIsLiked] = useState(false);
  const [isPipOpen, setIsPipOpen] = useState(false);
  const [shareMsg, setShareMsg] = useState('');
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const playbackErrorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showPlaybackError = (message: string) => {
    setPlaybackError(message);
    if (playbackErrorTimerRef.current) clearTimeout(playbackErrorTimerRef.current);
    playbackErrorTimerRef.current = setTimeout(() => setPlaybackError(null), 2500);
  };

  const queueRef = useRef<HTMLDivElement>(null);

  const [lang, setLang] = useState('KO');
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const storedLang = localStorage.getItem('language') || 'KO';
    setLang(storedLang.toUpperCase());
    const handleLangChange = (e: any) => {
      setLang(e.detail.toUpperCase());
    };
    window.addEventListener('languageChange', handleLangChange);
    return () => window.removeEventListener('languageChange', handleLangChange);
  }, []);

  const getShuffleTooltip = () => {
    if (lang === 'KO') return isShuffle ? '셔플: 켬' : '셔플: 끔';
    if (lang === 'JA') return isShuffle ? 'シャッフル: オン' : 'シャッフル: オフ';
    return isShuffle ? 'Shuffle: On' : 'Shuffle: Off';
  };

  const getRepeatTooltip = () => {
    if (lang === 'KO') {
      return repeatMode === 'all' ? '전체 반복' : repeatMode === 'one' ? '한 곡 반복' : '반복 안함';
    }
    if (lang === 'JA') {
      return repeatMode === 'all' ? 'すべてリピート' : repeatMode === 'one' ? '1曲リピート' : 'リピートオフ';
    }
    return repeatMode === 'all' ? 'Repeat All' : repeatMode === 'one' ? 'Repeat One' : 'Repeat Off';
  };

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (queueRef.current && !queueRef.current.contains(event.target as Node)) {
        setIsQueueOpen(false);
      }
    }
    if (isQueueOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isQueueOpen]);

  // Sync liked state when current track changes
  useEffect(() => {
    if (!currentTrack || currentTrack.id === 'dummy-1') {
      setIsLiked(false);
      return;
    }
    
    setIsLiked(false);
    let isCurrent = true;
    const trackId = currentTrack.id;
    const checkLikedStatus = async () => {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !isCurrent) return;

      const { data, error } = await supabase
        .from('song_history')
        .select('liked')
        .eq('id', trackId)
        .maybeSingle();

      // Ignore a stale response if the track changed while this was in flight.
      if (isCurrent && !error && data) {
        setIsLiked(!!data.liked);
      }
    };
    checkLikedStatus();
    return () => { isCurrent = false; };
  }, [currentTrack?.id]);

  // Listen to likeStateChanged custom events from other components
  useEffect(() => {
    const handleLikeChange = (e: any) => {
      if (currentTrack && e.detail.trackId === currentTrack.id) {
        setIsLiked(e.detail.liked);
      }
    };
    window.addEventListener('likeStateChanged', handleLikeChange);
    return () => window.removeEventListener('likeStateChanged', handleLikeChange);
  }, [currentTrack?.id]);

  const handleLikeClick = async () => {
    if (!currentTrack || currentTrack.id === 'dummy-1') return;

    try {
      const prevLiked = isLiked;
      setIsLiked(!prevLiked);

      const res = await fetch('/api/likes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ track_id: currentTrack.id })
      });

      if (!res.ok) {
        setIsLiked(prevLiked);
      } else {
        const data = await res.json();
        setIsLiked(!!data.liked);
        // Dispatch custom event to notify other listeners (like NowPlayingPanel or lists)
        window.dispatchEvent(new CustomEvent('likeStateChanged', {
          detail: { trackId: currentTrack.id, liked: !!data.liked, likeCount: data.like_count }
        }));
      }
    } catch (e) {
      console.error('Error toggling like in player:', e);
    }
  };

  // 트랙 변경 시 src 변경 + 자동 재생
  /*
   * 새로 재생할 때 항상 재서명을 먼저 기다리게 했더니(await 후 src/load/play)
   * 브라우저의 "제스처와 동기적으로 이어진 play() 만 자동재생 허용" 규칙을
   * 깨서 일반 재생까지 자주 끊기고 재생/정지가 빠르게 반복됐다(대표 보고
   * 2026-08-30). 그래서 기존처럼 http 로 시작하는 URL은 기다리지 않고 바로
   * 재생을 시도하는 걸 되살리고, 그 시도가 실패했을 때만(만료된 서명
   * URL이었을 가능성) raw_file_url 로 딱 한 번 다시 서명해 재시도한다 —
   * 정상 케이스는 예전처럼 즉시 재생되고, 오래된 캐시만 재시도를 탄다.
   */
  const resignedRef = useRef(false);
  // 새 곡의 src 가 실제로 붙은 곡 id. 서명(비동기) 동안 이전 src 로 play() 를 부르지 않게 한다.
  const loadedTrackIdRef = useRef<string | null>(null);
  // 곡 전환 중 우리가 낸 pause 는 사용자의 정지가 아니다 — onPause 가 isPlaying 을 끄지 못하게 한다.
  const switchingRef = useRef(false);
  // 스펙트럼 분석용 crossOrigin 로 불러오다 실패하면 한 번만 분석 없이 다시 불러온다(소리 유지가 우선).
  const corsFallbackRef = useRef(false);

  useEffect(() => {
    if (!audioRef.current || !currentTrack) return;
    resignedRef.current = false;
    corsFallbackRef.current = false;

    let isCurrent = true;
    // 이전 곡이 새 src 가 붙을 때까지 계속 울리거나 되살아나지 않게 먼저 멈춘다.
    if (loadedTrackIdRef.current !== currentTrack.id) {
      switchingRef.current = true;
      audioRef.current.pause();
    }
    const play = (u: string) => {
      if (!isCurrent || !audioRef.current) return;
      loadedTrackIdRef.current = currentTrack.id;
      // 실제 스펙트럼 분석은 CORS 로 불러온 음원에서만 가능하다. 이미 분석 노드가 붙은 요소는 항상 CORS 로 불러야 무음이 안 된다.
      // 주소에는 cors=1 을 붙여, CORS 없이 받아 둔 immutable 캐시(CDN)와 섞이지 않게 한다.
      if (/^https?:/.test(u)) audioRef.current.crossOrigin = 'anonymous';
      else if (!getSpectrumTap(audioRef.current)) audioRef.current.removeAttribute('crossorigin');
      audioRef.current.src = audioRef.current.crossOrigin === 'anonymous' ? withCorsCacheKey(u) : u;
      audioRef.current.load();
      if (isPlaying) {
        audioRef.current.play().catch((err) => {
          // CORS 로 못 불러 실패한 경우는 onError 의 폴백(분석 없이 재생)이 이어받는다.
          if ((err as Error)?.name === 'NotSupportedError' && audioRef.current?.crossOrigin === 'anonymous' && !corsFallbackRef.current) return;
          // 자동재생 정책으로 소리 재생이 막힌 것 — 오류 없이 곡만 올려 두고 재생 버튼을 기다린다.
          if ((err as Error)?.name === 'NotAllowedError') { switchingRef.current = false; _setIsPlaying(false); return; }
          console.error('Autoplay blocked:', err);
          void retryWithFreshSign();
        });
      }
    };

    const retryWithFreshSign = async () => {
      if (resignedRef.current || !currentTrack.raw_file_url || !isCurrent) {
        if (!currentTrack.raw_file_url) {
          switchingRef.current = false; _setIsPlaying(false);
          showPlaybackError(lang === 'KO' ? '음원 재생에 실패했습니다.' : lang === 'JA' ? '再生に失敗しました。' : 'Playback failed.');
        }
        return;
      }
      resignedRef.current = true;
      try {
        const supabase = createClient();
        const { data, error } = await supabase.storage
          .from('tracks')
          .createSignedUrl(currentTrack.raw_file_url, 3600);
        if (error) throw error;
        if (data?.signedUrl) play(data.signedUrl);
      } catch (e) {
        console.error('Error re-signing URL in player:', e);
        switchingRef.current = false; _setIsPlaying(false);
        showPlaybackError(lang === 'KO' ? '음원 재생에 실패했습니다.' : lang === 'JA' ? '再生に失敗しました。' : 'Playback failed.');
      }
    };

    const loadAndPlay = async () => {
      let url = currentTrack.file_url;

      // 절대 http(s) URL이면 기다리지 않고 곧장 재생 — 이용자 클릭과
      // 동기적으로 이어져야 자동재생이 막히지 않는다.
      if (url && url.startsWith('http')) {
        play(url);
        return;
      }

      // 스토리지 경로 그대로면(옛 캐시·대기열의 다음 곡) 서명부터 한다 — 서버 서명 라우트가 먼저, 안 되면 예전 방식.
      if (url) {
        const served = await resolveStudioAudioUrl(url);
        if (!isCurrent) return;
        if (served) { play(served); return; }
        try {
          const supabase = createClient();
          const { data, error } = await supabase.storage
            .from('tracks')
            .createSignedUrl(url, 3600);
          if (error) throw error;
          if (data?.signedUrl) url = data.signedUrl;
        } catch (e) {
          console.error('Error signing URL in player:', e);
        }
      }

      play(url);
    };

    loadAndPlay();

    return () => {
      isCurrent = false;
    };
  }, [currentTrack?.id]);

  // 재생/일시정지 상태 동기화
  useEffect(() => {
    if (!audioRef.current) return;
    if (isPlaying) {
      // 새 곡의 src 가 아직 안 붙었으면 곡 로드 쪽이 재생한다(빈 src·이전 곡 재생 → 실패 → 정지 깜박임 방지)
      if (currentTrack && loadedTrackIdRef.current !== currentTrack.id) return;
      audioRef.current.play().catch(() => _setIsPlaying(false));
    } else {
      audioRef.current.pause();
    }
  }, [isPlaying]);

  // 볼륨 동기화
  useEffect(() => {
    if (!audioRef.current) return;
    audioRef.current.volume = isMuted ? 0 : volume;
  }, [volume, isMuted]);

  // 외부(예: 미니플레이어 PiP 또는 prev로 시간만 리셋할 때)에서 시킹한 타임 동기화
  useEffect(() => {
    if (seekTrigger !== null && audioRef.current) {
      audioRef.current.currentTime = currentTime;
    }
  }, [seekTrigger]);

  // 전역 단축키 (유튜브·스포티파이 관례) — 키 목록은 playerShortcuts.ts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (usePlayerBarStore.getState().hidden) return; // 바를 감춘 작업 화면에서는 스페이스 등이 마스터링 재생과 겹치지 않게
      handlePlayerShortcut(e, audioRef);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // 실제로 들은 시간(건너뛴 구간·음소거·일시정지 제외) — 유효 재생(정산 기준) 확인용
  const listenedRef = useRef<{ id: string | null; sec: number; sent: boolean; last?: number; session?: string | null }>({ id: null, sec: 0, sent: false });
  const trackListening = (el: HTMLAudioElement, id: string | undefined) => {
    const L = listenedRef.current;
    if (L.id !== (id ?? null)) {
      L.id = id ?? null; L.sec = 0; L.sent = false; L.last = el.currentTime; L.session = null
      // 서버 서명 재생 세션 — 유효 재생 확인 때 함께 보낸다(서버 시계로 경과를 잰다)
      if (id) {
        fetch(withBase('/api/play/start'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ track_id: id }) })
          .then((r) => (r.ok ? r.json() : null)).then((d) => { if (L.id === id) L.session = d?.session ?? null }).catch(() => {})
      }
    }
    const delta = el.currentTime - (L.last ?? el.currentTime);
    L.last = el.currentTime;
    // 정상 재생이 만드는 시간 변화(0~1.5초)만 센다 — 건너뛰기·음소거·볼륨 0 은 세지 않는다
    if (!el.paused && !el.muted && el.volume > 0 && delta > 0 && delta < 1.5) L.sec += delta;
    const need = Math.max(30, (el.duration || 0) * 0.5);
    if (id && !L.sent && L.sec >= need && Number.isFinite(need)) {
      L.sent = true;
      fetch(withBase('/api/play'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ track_id: id, duration_played: Math.floor(L.sec), qualify: true, session: L.session ?? undefined, track_duration: Math.floor(el.duration || 0) || undefined }),
      }).catch(() => {});
    }
  };

  // 30초 이상 재생 시 /api/play 호출
  useEffect(() => {
    if (!currentTrack || hasLoggedPlay) return;
    if (currentTime >= 30) {
      fetch('/api/play', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          track_id: currentTrack.id,
          duration_played: Math.floor(currentTime),
          track_duration: Math.floor(duration || 0) || undefined,
        }),
      }).catch(() => {});
      _markPlayLogged();
    }
  }, [currentTime, currentTrack?.id, hasLoggedPlay]);

  // 시킹 핸들러
  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!currentTrack) return;
    const newTime = parseFloat(e.target.value);
    if (audioRef.current) {
      audioRef.current.currentTime = newTime;
    }
    seek(newTime);
  };

  const displayTrack = currentTrack as any;
  const displayCoverUrl = displayTrack?.album?.cover_url || displayTrack?.image_url || withBase('/default-album.png');
  const displayCurrentTime = currentTrack ? currentTime : 0;

  // 잠금 화면·알림창·블루투스 컨트롤 — 라이트 재생기와 같은 공용 훅
  useMediaSession(
    audioRef,
    currentTrack && currentTrack.id !== 'dummy-1'
      ? { title: currentTrack.title, artist: displayTrack?.album?.artist?.name || 'Suno AI', album: displayTrack?.album?.title, cover: displayCoverUrl }
      : null,
    { next: () => usePlayerStore.getState().next(), prev: () => usePlayerStore.getState().prev() },
    currentTrack?.id,
  );
  const displayDuration = currentTrack ? duration || displayTrack.duration_sec : 0;

  // 재생/일시정지 핸들러
  const handlePlayClick = () => {
    if (!currentTrack) return;
    togglePlay();
  };

  return (
    <>
      {/* 실제 audio element — 화면에 보이지 않음 */}
      <audio
        ref={audioRef}
        onPlay={() => _setIsPlaying(true)}
        onPlaying={(e) => {
          const el = e.currentTarget;
          const tap = getSpectrumTap(el);
          if (tap) { tap.resume(); return; }
          void attachSpectrumTap(el).then((t) => { if (t) _setGetFrequencyData(t.getFrequencyData); });
        }}
        onLoadStart={() => { switchingRef.current = false; }}
        onPause={() => { if (!switchingRef.current) _setIsPlaying(false); }}
        onError={(e) => {
          const el = e.currentTarget;
          // CORS 거부(또는 캐시된 비-CORS 응답) 때문에 실패한 것이면 한 번 다시 — 분석 노드가 없으면 crossOrigin 을 끄고(분석만 포기, 재생 우선),
          // 이미 붙어 있으면(끌 수 없다) cors 값을 바꿔 캐시를 한 번 더 피한다.
          if (el.crossOrigin === 'anonymous' && !corsFallbackRef.current && el.src) {
            corsFallbackRef.current = true;
            const at = el.currentTime || 0;
            const resumePlay = usePlayerStore.getState().isPlaying;
            if (getSpectrumTap(el)) el.src = bustCorsCacheKey(el.src);
            else { el.removeAttribute('crossorigin'); el.src = el.src; }
            el.load();
            if (at > 0) el.addEventListener('loadedmetadata', () => { el.currentTime = at; }, { once: true });
            if (resumePlay) el.play().catch(() => _setIsPlaying(false));
            return;
          }
          switchingRef.current = false;
          _setIsPlaying(false);
          showPlaybackError(lang === 'KO' ? '음원 재생에 실패했습니다.' : lang === 'JA' ? '再生に失敗しました。' : 'Playback failed.');
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          _setProgress(el.currentTime, el.duration || 0);
          trackListening(el, currentTrack?.id);
        }}
        onEnded={() => {
          const { repeatMode, next, _setIsPlaying } = usePlayerStore.getState();
          if (repeatMode === 'one') {
            listenedRef.current = { id: null, sec: 0, sent: false }; // 한 곡 반복 — 새 세션을 받는다
            if (audioRef.current) {
              audioRef.current.currentTime = 0;
              audioRef.current.play().catch(() => _setIsPlaying(false));
            }
            usePlayerStore.setState({ progress: 0, currentTime: 0, playStartTime: Date.now(), hasLoggedPlay: false });
          } else {
            const autoplay = localStorage.getItem('pref-autoplay') !== 'false';
            if (autoplay) {
              next();
            } else {
              _setIsPlaying(false);
            }
          }
        }}
        preload="metadata"
      />

      {/* 하단 고정 플레이어 UI */}
      {/* 모바일에선 하단 내비(h-24)가 bottom-0 을 차지하므로 플레이어를 그 바로 위에 얹는다. md+ 는 내비가 없어 종전대로 bottom-0. */}
      <footer data-player-bar aria-hidden={barHidden || undefined} style={barHidden ? { display: 'none' } : undefined} className={`fixed left-0 w-full z-50 flex items-center justify-between px-[32px] h-24 glass-panel border-t border-outline-variant/10 ${
        hasMobileNav ? 'bottom-24 md:bottom-0' : 'bottom-0'
      }`}>
        
        {/* 좌: 트랙 정보 */}
        <div className="flex items-center gap-[16px] w-1/4 min-w-0">
          {!currentTrack && (
            <>
              <div className="w-14 h-14 rounded-lg shrink-0 border border-outline-variant/10 bg-surface-container flex items-center justify-center">
                <Music className="w-5 h-5 text-on-surface-variant/50" />
              </div>
              <div className="hidden sm:block min-w-0">
                <p className="font-semibold text-[14px] leading-[20px] text-on-surface-variant truncate">
                  {lang === 'KO' ? '재생 중인 곡 없음' : lang === 'JA' ? '再生中の曲はありません' : 'Nothing playing'}
                </p>
                <p className="font-medium text-[12px] leading-[16px] text-on-surface-variant/60 truncate mt-0.5">
                  {lang === 'KO' ? '곡을 골라 주세요' : lang === 'JA' ? '曲を選んでください' : 'Pick a track'}
                </p>
              </div>
            </>
          )}
          {currentTrack && (
            <button
              type="button"
              onClick={() => toggleInfo()}
              className="group relative isolate mr-2 block h-14 w-14 shrink-0 cursor-pointer overflow-visible text-left active:scale-95 transition-transform"
              title={isNowPlayingOpen ? "닫기" : "곡 정보 보기"}
              aria-label={`${displayTrack.title} ${isNowPlayingOpen ? '곡 정보 닫기' : '곡 정보 보기'}`}
            >
              <LpDisc playing={isPlaying} label={displayCoverUrl} out={0.36} />
              <span className="relative z-10 block h-full w-full overflow-hidden rounded-lg border border-outline-variant/10 bg-surface-container shadow-lg transition-opacity group-hover:opacity-90">
                <CoverImg
                  src={displayCoverUrl}
                  alt=""
                  className="h-full w-full object-cover"
                />
              </span>
            </button>
          )}
          {currentTrack && (
            <div className="relative z-10 hidden sm:block min-w-0">
              <button
                onClick={() => toggleInfo()}
                className="block font-semibold text-[14px] leading-[20px] text-on-surface hover:underline truncate text-left w-full focus:outline-none"
                title={isNowPlayingOpen ? "닫기" : "곡 정보 보기"}
              >
                {displayTrack.title}
              </button>
              <Link
                href={`/artists/${displayTrack.album?.artist?.slug ?? ''}`}
                className="block font-medium text-[12px] leading-[16px] text-on-surface-variant hover:underline truncate mt-0.5"
              >
                {displayTrack.album?.artist?.name ?? 'Unknown Artist'}
              </Link>
            </div>
          )}
          <button 
            onClick={handleLikeClick}
            disabled={!currentTrack}
            className={`transition-colors ml-[8px] cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-default ${
              isLiked ? 'text-primary' : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <Heart className={`w-5 h-5 ${isLiked ? 'fill-current' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setImmersiveOpen(true)}
            disabled={!currentTrack}
            className="text-on-surface-variant hover:text-on-surface transition-colors ml-[4px] cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-default"
            title={lang === 'KO' ? '크게 보기' : lang === 'JA' ? '拡大表示' : 'Expand'}
            aria-label={lang === 'KO' ? '크게 보기' : lang === 'JA' ? '拡大表示' : 'Expand'}
          >
            <Maximize2 className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => { if (currentTrack) void shareTrack(currentTrack, (m) => { setShareMsg(m); setTimeout(() => setShareMsg(''), 2000) }) }}
            disabled={!currentTrack}
            className="hidden sm:flex w-11 h-11 -my-2 items-center justify-center text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-default"
            title="공유"
            aria-label="공유"
          >
            <Share2 className="w-5 h-5" />
          </button>
          {shareMsg && (
            <div role="status" aria-live="polite" className="fixed bottom-[104px] left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-full bg-surface-container-high text-on-surface text-[13px] shadow-lg pointer-events-none">
              {shareMsg}
            </div>
          )}
        </div>

        {/* 중: 컨트롤 + 진행바 */}
        <div className="flex flex-col items-center gap-[4px] flex-1 max-w-xl">
          <div className="flex items-center gap-[24px]">
            {/* 셔플 */}
            <div className="relative group flex items-center justify-center">
              <button 
                onClick={toggleShuffle}
                className={`hover:text-on-surface cursor-pointer flex items-center justify-center transition-colors ${
                  isShuffle ? 'text-primary' : 'text-on-surface-variant'
                }`}
              >
                <Shuffle className="w-5 h-5" />
              </button>
              <div className="absolute bottom-full mb-2.5 px-2.5 py-1.5 bg-[#18181b] border border-outline-variant/10 text-on-surface text-[11px] font-black rounded-lg shadow-xl whitespace-nowrap opacity-0 group-hover:opacity-100 scale-95 group-hover:scale-100 transition-all duration-150 pointer-events-none z-50 flex items-center gap-1.5">
                {getShuffleTooltip()}
              </div>
            </div>

            {/* 이전곡 */}
            <div className="relative group flex items-center justify-center">
              <button
                onClick={prev}
                className="text-on-surface-variant hover:text-on-surface cursor-pointer flex items-center justify-center"
              >
                <SkipBack className="w-5 h-5" />
              </button>
              <div className="absolute bottom-full mb-2.5 px-2.5 py-1.5 bg-[#18181b] border border-outline-variant/10 text-on-surface text-[11px] font-black rounded-lg shadow-xl whitespace-nowrap opacity-0 group-hover:opacity-100 scale-95 group-hover:scale-100 transition-all duration-150 pointer-events-none z-50 flex items-center gap-1.5">
                {lang === 'KO' ? '이전 곡' : lang === 'JA' ? '前の曲' : 'Previous Song'}
              </div>
            </div>

            {/* 재생/일시정지 */}
            <div className="relative group flex items-center justify-center">
              <button
                onClick={handlePlayClick}
                className="w-10 h-10 rounded-full bg-on-surface text-surface flex items-center justify-center transition-transform active:scale-90 cursor-pointer"
              >
                {isPlaying && currentTrack ? (
                  <Pause className="w-5 h-5 text-surface fill-current" />
                ) : (
                  <Play className="w-5 h-5 text-surface fill-current ml-0.5" />
                )}
              </button>
              <div className="absolute bottom-full mb-2.5 px-2.5 py-1.5 bg-[#18181b] border border-outline-variant/10 text-on-surface text-[11px] font-black rounded-lg shadow-xl whitespace-nowrap opacity-0 group-hover:opacity-100 scale-95 group-hover:scale-100 transition-all duration-150 pointer-events-none z-50 flex items-center gap-1.5">
                {isPlaying && currentTrack 
                  ? (lang === 'KO' ? '일시 정지' : lang === 'JA' ? '一時停止' : 'Pause') 
                  : (lang === 'KO' ? '재생' : lang === 'JA' ? '再生' : 'Play')}
              </div>
            </div>

            {/* 다음곡 */}
            <div className="relative group flex items-center justify-center">
              <button
                onClick={next}
                className="text-on-surface-variant hover:text-on-surface cursor-pointer flex items-center justify-center"
              >
                <SkipForward className="w-5 h-5" />
              </button>
              <div className="absolute bottom-full mb-2.5 px-2.5 py-1.5 bg-[#18181b] border border-outline-variant/10 text-on-surface text-[11px] font-black rounded-lg shadow-xl whitespace-nowrap opacity-0 group-hover:opacity-100 scale-95 group-hover:scale-100 transition-all duration-150 pointer-events-none z-50 flex items-center gap-1.5">
                {lang === 'KO' ? '다음 곡' : lang === 'JA' ? '다음 곡' : 'Next Song'}
              </div>
            </div>

            {/* 반복 */}
            <div className="relative group flex items-center justify-center">
              <button 
                onClick={toggleRepeatMode}
                className={`hover:text-on-surface cursor-pointer flex items-center justify-center transition-colors relative ${
                  repeatMode !== 'off' ? 'text-primary' : 'text-on-surface-variant'
                }`}
              >
                <Repeat className="w-5 h-5" />
                {repeatMode === 'one' && (
                  <span className="absolute -top-1 -right-1 text-[8px] bg-primary text-[#090909] font-black rounded-full w-3.5 h-3.5 flex items-center justify-center scale-75 border border-[#090909]">
                    1
                  </span>
                )}
              </button>
              <div className="absolute bottom-full mb-2.5 px-2.5 py-1.5 bg-[#18181b] border border-outline-variant/10 text-on-surface text-[11px] font-black rounded-lg shadow-xl whitespace-nowrap opacity-0 group-hover:opacity-100 scale-95 group-hover:scale-100 transition-all duration-150 pointer-events-none z-50 flex items-center gap-1.5">
                {getRepeatTooltip()}
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-[8px] w-full">
            <span className="text-[10px] text-on-surface-variant font-mono w-10 text-right font-bold">
              {formatTime(displayCurrentTime)}
            </span>
            <input
              ref={seekRef}
              type="range"
              min={0}
              max={displayDuration || 0}
              value={displayCurrentTime}
              onChange={handleSeek}
              className="flex-1 h-1 bg-on-surface/10 accent-primary rounded-full cursor-pointer transition-all"
            />
            <span className="text-[10px] text-on-surface-variant font-mono w-10 font-bold">
              {formatTime(displayDuration)}
            </span>
          </div>
        </div>

        {/* 우: 볼륨 및 기능 */}
        <div className="flex items-center justify-end gap-[16px] w-1/4">
          {/* 오른쪽 패널이 있는 쿠키뮤직에서만 보인다. 패널이 없는 화면(스튜디오)에서는 같은 동작인 ⤢ 「크게 보기」 하나로 통일한다. */}
          {hasSidePanel && (
          <button
            onClick={() => toggleInfo()}
            aria-expanded={hasSidePanel ? isNowPlayingOpen : undefined}
            aria-controls={hasSidePanel ? 'now-playing-panel' : undefined}
            className={`hover:text-on-surface cursor-pointer flex items-center justify-center transition-colors ${hasSidePanel && isNowPlayingOpen ? 'text-primary' : 'text-on-surface-variant'}`}
            title={hasSidePanel && isNowPlayingOpen
              ? (lang === 'KO' ? '지금 재생 중 닫기' : lang === 'JA' ? '再生中を閉じる' : 'Hide now playing')
              : (lang === 'KO' ? '지금 재생 중 열기' : lang === 'JA' ? '再生中を開く' : 'Show now playing')}
          >
            <PanelRight className="w-5 h-5" />
          </button>
          )}

          <div className="relative" ref={queueRef}>
            <button 
              onClick={() => setIsQueueOpen(!isQueueOpen)}
              className={`hover:text-on-surface cursor-pointer flex items-center justify-center transition-colors ${isQueueOpen ? 'text-primary' : 'text-on-surface-variant'}`}
              title="재생 목록"
            >
              <ListMusic className="w-5 h-5" />
            </button>
            
            {/* Queue Popup */}
            {isQueueOpen && (
              <div className="absolute bottom-12 right-0 w-[320px] max-h-[400px] bg-[#282828] border border-outline-variant/10 shadow-2xl rounded-xl z-50 flex flex-col overflow-hidden animate-fade-in">
                <div className="flex items-center justify-between p-4 border-b border-outline-variant/5 bg-[#18181b]">
                  <h3 className="text-sm font-bold text-on-surface">현재 재생 목록</h3>
                  <span className="text-[10px] font-bold text-on-surface-variant bg-on-surface-variant/10 px-2 py-0.5 rounded-full">
                    {usePlayerStore.getState().queue.length}곡
                  </span>
                </div>
                <div className="flex-1 overflow-y-auto custom-scrollbar p-2 flex flex-col gap-1">
                  {usePlayerStore.getState().queue.map((track, idx) => {
                    const isCurrent = currentTrack?.id === track.id;
                    return (
                      <div 
                        key={`${track.id}-${idx}`}
                        onClick={() => {
                          playTrack(track, usePlayerStore.getState().queue);
                        }}
                        className={`flex items-center gap-3 p-2 rounded-lg cursor-pointer transition-all ${
                          isCurrent 
                            ? 'bg-primary/10 border border-primary/20' 
                            : 'hover:bg-white/[0.04] border border-transparent'
                        }`}
                      >
                        <div className="w-10 h-10 rounded overflow-hidden bg-[#18181b] shrink-0">
                          <CoverImg src={track.album?.cover_url || track.image_url || withBase('/default-album.png')} alt="" className="w-full h-full object-cover" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className={`text-xs font-bold truncate ${isCurrent ? 'text-primary' : 'text-on-surface'}`}>
                            {track.title}
                          </p>
                          <p className="text-[10px] text-on-surface-variant truncate">
                            {track.album?.artist?.name || 'Suno AI'}
                          </p>
                        </div>
                        {isCurrent && (
                          <div className="w-3 h-3 rounded-full bg-primary animate-pulse shrink-0" />
                        )}
                        <ShareTrackButton track={{ id: track.id, title: track.title, artist: track.album?.artist?.name }} className="inline-flex h-11 w-11 -my-2 -mr-2 shrink-0 cursor-pointer items-center justify-center rounded-lg text-on-surface-variant hover:text-primary" />
                      </div>
                    );
                  })}
                  {usePlayerStore.getState().queue.length === 0 && (
                    <div className="p-4 text-center text-xs text-on-surface-variant">
                      대기열이 비어있습니다.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
          <div className="flex items-center gap-[8px] group">
            <button 
              onClick={toggleMute}
              className="text-on-surface-variant hover:text-on-surface cursor-pointer flex items-center justify-center"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="w-5 h-5" />
              ) : (
                <Volume2 className="w-5 h-5" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={isMuted ? 0 : volume}
              onChange={(e) => setVolume(parseFloat(e.target.value))}
              className="w-24 h-1 bg-on-surface/10 accent-primary rounded-full cursor-pointer transition-all"
            />
          </div>
          <button 
            onClick={() => setIsPipOpen(true)} 
            className="text-on-surface-variant hover:text-on-surface cursor-pointer flex items-center justify-center"
            title={lang === 'KO' ? '미니 플레이어 열기' : lang === 'JA' ? 'ミニプレイヤーを開く' : 'Open Mini Player'}
          >
            <PictureInPicture2 className="w-5 h-5" />
          </button>
        </div>
      </footer>

      {/* 재생 실패 토스트 */}
      {playbackError && !barHidden && (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 bg-[#18181b] border border-outline-variant/10 text-on-surface text-[12px] font-black rounded-lg shadow-xl">
          <span role="status">{playbackError}</span>
        </div>
      )}

      {/* Mini Player PiP Window */}
      <MiniPlayerPip isOpen={isPipOpen} onClose={() => setIsPipOpen(false)} />
      <ImmersivePlayer />
      <ShortcutHelp />
      <VolumeHud />
      <ModeToast />
    </>
  );
}

function formatTime(sec: number): string {
  if (!isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}
