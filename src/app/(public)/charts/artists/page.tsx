import { createClient } from '@/lib/supabase/server'
import { ArtistChartClient } from '@/components/chart/ArtistChartClient'
import { loadArtistChart } from '@/lib/charts/artistChart'

export const revalidate = 0
export const dynamic = 'force-dynamic'
export const fetchCache = 'force-no-store'

export default async function PublicArtistChartPage({
  searchParams
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const supabase = await createClient()
  const resolvedSearchParams = await searchParams
  const periodType = (resolvedSearchParams?.type as 'daily' | 'weekly' | 'monthly') || 'daily'

  // 1. Get logged in user info
  const { data: { user } } = await supabase.auth.getUser()

  // 2~6. 프로필+채널 팔로워 순 100명 — 라이트 차트와 공용 함수
  const top100Artists = await loadArtistChart(supabase)

  return (
    <ArtistChartClient 
      initialArtists={top100Artists}
      currentUserId={user?.id || null}
      periodType={periodType}
    />
  )
}
