import { describe, expect, it, vi } from 'vitest'
import { createChartRefresher, REFRESH_INTERVAL_MS } from './autoRefresh'

function setup() {
  let t = 1_000_000_000_000
  const tasks: (() => Promise<void>)[] = []
  const run = vi.fn(async () => {})
  const r = createChartRefresher({ now: () => t, schedule: (fn) => tasks.push(fn), run })
  return { r, run, tasks, advance: (ms: number) => (t += ms), iso: (ago: number) => new Date(t - ago).toISOString() }
}

describe('차트 자동 갱신(1시간)', () => {
  it('1시간이 안 지났으면 예약하지 않는다', () => {
    const s = setup()
    expect(s.r.maybeRefresh(s.iso(30 * 60 * 1000))).toBe(false)
    expect(s.tasks).toHaveLength(0)
  })

  it('1시간 넘게 묵었으면 한 번만 예약하고, 동시에 여러 요청이 와도 중복 실행하지 않는다', async () => {
    const s = setup()
    const old = s.iso(REFRESH_INTERVAL_MS + 1000)
    expect([1, 2, 3, 4, 5].map(() => s.r.maybeRefresh(old)).filter(Boolean)).toHaveLength(1)
    expect(s.tasks).toHaveLength(1)
    await s.tasks[0]()
    expect(s.run).toHaveBeenCalledTimes(1)
    // 끝난 직후에도 1시간 안에는 다시 예약하지 않는다
    expect(s.r.maybeRefresh(old)).toBe(false)
  })

  it('1시간이 지나면 다시 한 번 예약한다', async () => {
    const s = setup()
    s.r.maybeRefresh(s.iso(REFRESH_INTERVAL_MS * 2))
    await s.tasks[0]()
    s.advance(REFRESH_INTERVAL_MS + 1)
    expect(s.r.maybeRefresh(s.iso(REFRESH_INTERVAL_MS * 2))).toBe(true)
  })

  it('스냅샷이 하나도 없으면 묵은 것으로 본다', () => {
    const s = setup()
    expect(s.r.maybeRefresh(null)).toBe(true)
  })

  it('집계가 실패해도 진행 중 플래그가 풀린다', async () => {
    const s = setup()
    s.run.mockRejectedValueOnce(new Error('boom'))
    s.r.maybeRefresh(null)
    await s.tasks[0]()
    expect(s.r.cooling()).toBe(true) // 직전 실행 시각 때문에 1시간 대기
    s.advance(REFRESH_INTERVAL_MS + 1)
    expect(s.r.cooling()).toBe(false)
  })
})
