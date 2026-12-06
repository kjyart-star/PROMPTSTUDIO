import { createPublicClient } from '@/lib/supabase/public'
import { loadChart, type ChartItem, type ChartPeriod } from '@/lib/lite/data'
import { ChartView } from '@/components/lite/ChartView'

export const CHART_PERIODS: ChartPeriod[] = ['daily', 'weekly', 'monthly', 'rising', 'realtime']

/** /m/chart 와 /m/chart/[period] 가 같이 쓰는 본문 — 로그인과 무관한 공개 데이터라 쿠키 없이 읽어 ISR 로 캐시한다 */
export async function ChartPage({ period }: { period: ChartPeriod }) {
  let items: ChartItem[] = []
  let date: string | null = null
  try {
    ;({ items, date } = await loadChart(createPublicClient(), period))
  } catch {
    /* 조회 실패는 빈 차트로 — 다음 갱신(60초)에 다시 채워진다 */
  }
  return (
    <>
      <h1 className="text-[22px] font-extrabold text-on-surface mb-4">차트</h1>
      <ChartView items={items} period={period} date={date} />
    </>
  )
}
