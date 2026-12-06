import { ChartPage } from '@/components/lite/ChartPage'

export const revalidate = 60

/** 기본(일간) 차트. ?type=weekly|monthly|rising|realtime 은 next.config 의 rewrite 가 /m/chart/[period] 로 보낸다 */
export default function LiteChart() {
  return <ChartPage period="daily" />
}
