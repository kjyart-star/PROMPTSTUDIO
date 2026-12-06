import { notFound } from 'next/navigation'
import { CHART_PERIODS, ChartPage } from '@/components/lite/ChartPage'
import type { ChartPeriod } from '@/lib/lite/data'

export const revalidate = 60

export function generateStaticParams() {
  return []
}

export default async function LiteChartPeriod({ params }: { params: Promise<{ period: string }> }) {
  const { period } = await params
  if (!CHART_PERIODS.includes(period as ChartPeriod)) notFound()
  return <ChartPage period={period as ChartPeriod} />
}
