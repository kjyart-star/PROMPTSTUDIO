import { createClient } from '@/lib/supabase/server'
import { loadChart, type ChartPeriod } from '@/lib/lite/data'
import { ChartView } from '@/components/lite/ChartView'

export const dynamic = 'force-dynamic'

export default async function LiteChart({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams
  const period: ChartPeriod = type === 'weekly' || type === 'monthly' || type === 'rising' || type === 'realtime' ? type : 'daily'
  const sb = await createClient()
  const { items, date } = await loadChart(sb, period)
  return (
    <>
      <h1 className="text-[22px] font-extrabold text-on-surface mb-4">차트</h1>
      <ChartView items={items} period={period} date={date} />
    </>
  )
}
