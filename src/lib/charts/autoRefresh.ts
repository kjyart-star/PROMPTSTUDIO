/**
 * 차트 자동 갱신(1시간) — 예약 서버·크론 없이, 차트를 읽는 요청이 "스냅샷이 1시간 넘게 묵었다"를
 * 발견하면 응답을 막지 않고 백그라운드로 한 번 집계한다.
 *
 * 같은 인스턴스에서는 진행 중 플래그 + 직전 실행 시각으로 1시간에 한 번 수준을 지킨다.
 * 같은 (period_type, period_date) 는 aggregate 가 교체(delete 후 insert)하므로 행이 늘지 않는다.
 */
export const REFRESH_INTERVAL_MS = 60 * 60 * 1000

export interface RefresherDeps {
  now: () => number
  /** 응답 뒤에 돌릴 작업을 예약한다(Next after) */
  schedule: (task: () => Promise<void>) => void
  /** 일·주·월 집계 실행 */
  run: () => Promise<void>
}

export function createChartRefresher(deps: RefresherDeps) {
  let running = false
  let lastRunAt = 0

  return {
    /** 최근 실행 직후라 확인할 필요 없는 상태인가 */
    cooling(): boolean {
      return running || deps.now() - lastRunAt < REFRESH_INTERVAL_MS
    },
    /** 최신 스냅샷 생성 시각을 받아, 묵었으면 백그라운드 집계를 예약한다. 예약했으면 true. */
    maybeRefresh(latestCreatedAt: string | null | undefined): boolean {
      if (this.cooling()) return false
      const created = latestCreatedAt ? new Date(latestCreatedAt).getTime() : NaN
      const stale = !isFinite(created) || deps.now() - created >= REFRESH_INTERVAL_MS
      if (!stale) return false
      running = true
      lastRunAt = deps.now()
      deps.schedule(async () => {
        try {
          await deps.run()
        } catch (e) {
          console.warn('[Chart Auto Refresh] failed', e)
        } finally {
          running = false
        }
      })
      return true
    },
  }
}
