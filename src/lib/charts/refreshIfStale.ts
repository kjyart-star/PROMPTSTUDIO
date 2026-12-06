import 'server-only'
import { after } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { aggregateCharts } from '@/lib/charts/aggregate'
import { createChartRefresher } from '@/lib/charts/autoRefresh'

const refresher = createChartRefresher({
  now: () => Date.now(),
  schedule: (task) => after(task),
  run: async () => {
    const admin = createAdminClient()
    const today = new Date()
    for (const p of ['daily', 'weekly', 'monthly'] as const) {
      await aggregateCharts(p, today, admin)
    }
  },
})

/** 차트를 읽는 서버 코드에서 부른다. latestCreatedAt 을 이미 알면 넘기고, 모르면 한 줄만 조회한다. */
export async function refreshChartsIfStale(sb: any, latestCreatedAt?: string | null): Promise<void> {
  try {
    // 검증·로컬에서 운영 DB 에 집계가 쓰이지 않게 끄는 스위치
    if (process.env.CHART_AUTO_REFRESH === '0') return
    if (refresher.cooling()) return
    let created = latestCreatedAt
    if (created === undefined) {
      const { data } = await sb
        .from('chart_snapshots').select('created_at')
        .order('created_at', { ascending: false }).limit(1).maybeSingle()
      created = data?.created_at ?? null
    }
    refresher.maybeRefresh(created)
  } catch {
    /* 자동 갱신 실패가 화면을 막으면 안 된다 */
  }
}
