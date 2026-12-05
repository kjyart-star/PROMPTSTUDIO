'use client';

import { useEffect, useMemo, useRef } from 'react';
import type { Track } from '@/types/music';
import { usePlayerStore } from '@/stores/playerStore';
import { buildTimedLyrics, activePartialIndex, lyricState } from '@/lib/player/lyricTiming';
import { useLyricSync } from './useLyricSync';
import { useLyricClock } from './useLyricClock';

const USER_SCROLL_HOLD_MS = 4000;

/**
 * 오른쪽 「지금 재생 중」 패널의 가사 상자 — 시간표(track.lrc → 서버 조회 결과)가 있으면 재생 위치에 맞춰
 * 현재 줄 강조·지나간 줄 흐림·가운데 자동 스크롤·줄 클릭 이동. 시간표가 없으면 종전 그대로 정적 가사.
 * 전체 화면 플레이어(ImmersivePlayer)와 같은 useLyricSync·lyricTiming 을 쓴다(새 정렬 호출 없음).
 */
export function PanelLyrics({ track, empty }: { track: Track; empty: React.ReactNode }) {
  const { isPlaying, currentTime, duration, seek } = usePlayerStore();
  const dur = duration || track.duration_sec || 0;
  const sync = useLyricSync(track, isPlaying);
  const timed = useMemo(() => buildTimedLyrics(track.lyrics, dur, { lrc: sync.lrc }), [track.lyrics, dur, sync.lrc]);
  const lineAt = useMemo(() => timed.lines.map((l, i) => (l.kind === 'line' ? i : -1)).filter((i) => i >= 0), [timed.lines]);
  const partial = timed.mode !== 'exact' && sync.partial && sync.partial.length === lineAt.length ? sync.partial : null;
  const now = useLyricClock(
    isPlaying,
    currentTime,
    (t) => {
      if (timed.mode === 'exact') { const st = lyricState(timed.lines, t); return { active: st.active, focus: st.current }; }
      if (partial) { const p = activePartialIndex(partial, t); return { active: p >= 0 ? lineAt[p] : -1, focus: -1 }; }
      return { active: -1, focus: -1 };
    },
    (a, b) => a.active === b.active && a.focus === b.focus,
  );
  const active = now.active;
  const synced = timed.mode === 'exact' || active >= 0;
  const focus = now.focus < 0 ? active : now.focus;
  const startOf = (i: number) => (timed.mode === 'exact' ? timed.lines[i].start : partial ? (partial[lineAt.indexOf(i)] ?? NaN) : NaN);

  const boxRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<(HTMLElement | null)[]>([]);
  const holdUntil = useRef(0);
  useEffect(() => {
    if (!synced || focus < 0 || Date.now() < holdUntil.current) return;
    const box = boxRef.current;
    const el = lineRefs.current[focus];
    if (!box || !el || typeof box.scrollTo !== 'function') return;
    box.scrollTo({ top: el.offsetTop - box.offsetTop - box.clientHeight / 2 + el.clientHeight / 2, behavior: 'smooth' });
  }, [focus, synced, track.id]);

  const hold = () => { holdUntil.current = Date.now() + USER_SCROLL_HOLD_MS; };
  const box = 'max-h-64 overflow-y-auto custom-scrollbar text-sm font-bold leading-relaxed pr-1 select-text relative';

  if (!track.lyrics) return <div className={`${box} text-zinc-300`}>{empty}</div>;
  if (!synced) return <div className={`${box} text-zinc-300 whitespace-pre-wrap`}>{track.lyrics}</div>;

  return (
    <div ref={boxRef} className={`${box} text-zinc-300`} onWheel={hold} onTouchMove={hold} data-testid="panel-lyrics-synced">
      {timed.lines.map((l, i) => {
        if (l.kind === 'section') {
          return <p key={i} ref={(el) => { lineRefs.current[i] = el; }} className="mt-3 mb-1 text-[10px] font-black tracking-widest uppercase text-zinc-500">{l.text.replace(/^[[(]\s*|\s*[\])]$/g, '')}</p>;
        }
        const isActive = i === active;
        const past = focus >= 0 && i < focus;
        const st = startOf(i);
        return (
          <p
            key={i}
            ref={(el) => { lineRefs.current[i] = el; }}
            aria-current={isActive ? 'true' : undefined}
            onClick={!isNaN(st) ? () => seek(Math.max(0, st)) : undefined}
            className={`py-0.5 transition-colors ${!isNaN(st) ? 'cursor-pointer hover:text-zinc-100' : ''}`}
            style={isActive ? { color: 'var(--cm-brand)', opacity: 1 } : { opacity: past ? 0.4 : 0.75 }}
          >{l.text}</p>
        );
      })}
    </div>
  );
}
