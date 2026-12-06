import { createClient } from '@/lib/supabase/server'
import { ChartClient } from '@/components/chart/ChartClient'
import { loadPcChartItems } from '@/lib/charts/pcChart'
import type { PeriodType } from '@/lib/charts/periodRanking'

interface PageProps {
  searchParams: Promise<{
    type?: string
    genre?: string
  }>
}

export const revalidate = 0

export default async function PublicChartPage({ searchParams }: PageProps) {
  const { type = 'daily', genre = 'All' } = await searchParams
  const periodType: PeriodType | 'realtime' = (type === 'daily' || type === 'weekly' || type === 'monthly' || type === 'rising' || type === 'realtime') ? type : 'daily'

  const supabase = await createClient()

  // 1. 로그인 유저 정보 및 권한(어드민) 체크
  const { data: { user } } = await supabase.auth.getUser()
  
  let isAdmin = false
  if (user) {
    const { data: profileData } = await supabase
      .from('profiles')
      .select('is_admin')
      .eq('id', user.id)
      .single()
    isAdmin = !!profileData?.is_admin
  }

  // 로컬 개발 환경일 경우 테스트 목적으로 관리자 버튼 활성화 지원
  const isLocal = process.env.NODE_ENV === 'development'
  if (isLocal) {
    isAdmin = true
  }

  // 2~4. 차트 조회 — 라이트(/m/chart)와 공용 함수
  const { chartItems, latestDateStr, realtimeLabel } = await loadPcChartItems(supabase, periodType)

  // 5. 로그인 사용자 좋아요 목록 로드
  let initialUserLikes: string[] = []
  if (user) {
    const { data: userLikedSongs } = await supabase
      .from('song_history')
      .select('id')
      .eq('user_id', user.id)
      .eq('liked', true)
    initialUserLikes = userLikedSongs?.map((l) => l.id) || []
  }

  return (
    <ChartClient
      initialChartItems={chartItems}
      periodType={periodType}
      periodDate={realtimeLabel || latestDateStr || new Date().toISOString().split('T')[0]}
      initialUserLikes={initialUserLikes}
      isAdmin={isAdmin}
    />
  )
}
