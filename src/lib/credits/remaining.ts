/**
 * 크레딧 잔량 비율 — 「가장 최근에 크레딧이 들어온 직후의 잔액」을 100% 로 본 남은 비율.
 * 기준(baselineMilli)은 쿠키플레이 서버가 원장에서 구해 `/v1/me` 의 `wallet.baselineMilli` 로 준다.
 * 정본은 COOKIELAB `src/lib/credits/remaining.ts` — 같은 규칙을 이 저장소에 옮겨 적은 것이다.
 */
export const LOW_CREDIT_PERCENT = 20

/** 0~100 의 정수. 기준을 모르거나(없음·0 이하) 값이 이상하면 null → 막대를 그리지 않는다. */
export function remainingPercent(balanceMilli: unknown, baselineMilli: unknown): number | null {
  if (typeof balanceMilli !== 'number' || typeof baselineMilli !== 'number') return null
  if (!Number.isFinite(balanceMilli) || !Number.isFinite(baselineMilli) || baselineMilli <= 0) return null
  const pct = (Math.max(0, balanceMilli) / baselineMilli) * 100
  return Math.min(100, Math.max(0, Math.round(pct)))
}
