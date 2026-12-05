'use client';

/**
 * 공개(퍼블리싱) 단계의 가사 싱크 — 가사가 있는 곡은 시간표 없이는 공개되지 않는다(2026-12-05 의무화).
 * 정렬은 공개하는 사람의 브라우저가 한다(우리 서버 비용 0). 공개 요청은 먼저 서버에 「공개 대기」로 기록되고,
 * 정렬 결과가 검증을 통과해 저장되면 서버가 그때 공개한다. 탭을 닫으면 대기가 유지되고 다시 열 때 이어서 정렬한다.
 *   none  : 싱크가 필요 없음(경음악·가사 없음·시간 표시 가사) 또는 시간표가 이미 있음
 *   ready : 이 기기가 정렬해 검증·저장까지 마침 → 서버가 공개함
 *   failed: 정렬·검증·저장 중 하나가 실패 → 공개되지 않음(다시 시도)
 */
import { resolveStudioAudioUrl } from '@/lib/studio/audioUrl';
import { historyAudioPath } from '@/lib/studio/playQueue';
import { withCorsCacheKey } from '@/lib/audio/corsUrl';
import { LRC_AUTO_VERSION, lyricsOfItem } from '@/lib/studio/lyricsOf';
import { alignLineTexts, validateAutoLrc } from '@/lib/player/lrcValidate';
import { autoAlign, canAlignForPublish, type AlignOutcome } from '@/lib/player/lyricSyncClient';
import { saveOwnLrc } from '@/lib/player/lrcShareClient';
import { runAlignJob, watchAlignJob } from '@/lib/player/alignJobs';
import { hasSyncedLrc, needsSync } from './publishGate';

export type PublishSyncPrep = { status: 'none' } | { status: 'ready' } | { status: 'failed' };

/** 저장 응답에서 서버가 실제로 시간표를 받아 갔는지 확인한다(검증에 걸리면 서버는 조용히 저장하지 않는다) */
async function savedOk(res: Response): Promise<boolean> {
  if (!res.ok) return false;
  const row = typeof (res as any).json === 'function' ? await res.json().catch(() => null) : null;
  return !!row && hasSyncedLrc(row.form);
}

export async function prepareSyncForPublish(item: any, all: any[], onPct?: (pct: number) => void, signal?: AbortSignal): Promise<PublishSyncPrep> {
  if (!needsSync(item, all)) return { status: 'none' };
  const f = item?.form ?? {};
  if (hasSyncedLrc(f)) return { status: 'none' };
  const failed = { status: 'failed' as const };
  // 생성 직후 백그라운드 계산이 아직 돌고 있으면 그것을 기다리며 남은 진행률만 보여 준다
  const running = watchAlignJob(item.id, (p) => onPct?.(p));
  if (running) {
    const lrc = await running.catch(() => null);
    if (lrc) return { status: 'ready' };
  }
  if (!canAlignForPublish()) return failed;
  const lrc = await runAlignJob(item.id, async (onJob) => {
    const base = await resolveStudioAudioUrl(historyAudioPath(item)).catch(() => null);
    if (!base) return null;
    const url = withCorsCacheKey(base);
    const lines = alignLineTexts(lyricsOfItem(item, all));
    const run = async (forceWasm: boolean): Promise<AlignOutcome | null> => {
      try {
        return await autoAlign(url, lines, 0, null, (phase, pct) => {
          const v = phase === 'listen' ? Math.min(99, Math.round(20 + pct * 0.8)) : phase === 'download' ? Math.round(2 + pct * 0.18) : 1;
          onPct?.(v); onJob(v);
        }, signal, { forceWasm });
      } catch {
        if (signal?.aborted) throw new Error('aborted');
        return null; // 메모리 부족(모델·WebGPU 버퍼) 등 — 아래에서 WASM q8 로 다시
      }
    };
    onPct?.(1);
    let out = await run(false);
    if (!out?.ok) out = await run(true); // 재시도: WebGPU 를 끄고 가장 가벼운 WASM q8(77MB)로 30초 창씩
    if (!out?.ok || !out.lrc) return null;
    // 저장 전 검증 — 줄 수·글·시간 순서·곡 길이가 맞아야 한다
    if (!validateAutoLrc(out.lrc, { expectedTexts: lines }).ok) return null;
    // 저장하면 서버가 같은 검증을 하고, 공개 대기 중이면 이때 공개한다
    const res = await saveOwnLrc(item.id, out.lrc, !!out.lowConfidence).catch(() => null);
    return res && (await savedOk(res)) ? out.lrc : null;
  }).catch((e) => { if (signal?.aborted) throw e; return null; });
  return lrc ? { status: 'ready' } : failed;
}
