import { trackLevel, LIKE_WEIGHT } from '@/lib/tracks/level'

/** 곡 카드용 작은 표시 — 단계 이름만 */
export function TrackLevelBadge({ plays, likes }: { plays: unknown; likes: unknown }) {
  const { level, score } = trackLevel(plays, likes)
  if (score <= 0) return null
  return (
    <span
      data-testid="track-level-badge"
      title={`재생 1점 + 좋아요 ${LIKE_WEIGHT}점 = ${score.toLocaleString('ko-KR')}점`}
      className="inline-flex items-center rounded-full border border-primary/25 bg-primary/10 px-1.5 py-px text-[9px] font-bold text-primary"
    >
      {level.ko}
    </span>
  )
}

/** 곡 상세용 게이지 — 현재 단계, 점수, 다음 단계까지 */
export function TrackLevelGauge({ plays, likes }: { plays: unknown; likes: unknown }) {
  const { level, next, score, progress } = trackLevel(plays, likes)
  return (
    <div data-testid="track-level-gauge" className="rounded-xl border border-outline-variant/10 bg-surface-container-low p-4">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-bold text-on-surface">곡 레벨 · {level.ko}</span>
        <span className="font-mono text-xs text-on-surface-variant">
          {score.toLocaleString('ko-KR')}{next ? ` / ${next.min.toLocaleString('ko-KR')}` : ''}점
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
        className="mt-3 h-2 w-full overflow-hidden rounded-full bg-surface-container-lowest"
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round(progress * 100)}%` }} />
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-on-surface-variant/80">
        {next ? `${next.ko}까지 ${(next.min - score).toLocaleString('ko-KR')}점. ` : '가장 높은 단계예요. '}
        점수는 재생 1회 1점, 좋아요 1개 {LIKE_WEIGHT}점으로 계산해요.
      </p>
    </div>
  )
}
