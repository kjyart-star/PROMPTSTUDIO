import { createClient } from '@/lib/supabase/server'
import { newCutoffIso, HOT_MIN_SCORE } from '@/lib/trackBadges'
import { PublicLayoutClient } from '@/components/layout/PublicLayoutClient'

export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  // 프로필과 공지사항을 병렬 로드 (공지는 최신 20개로 제한)
  const cutoff = newCutoffIso()
  const [profileRes, announcementsRes, newSongsRes, newTracksRes, hotRes] = await Promise.all([
    user
      ? supabase.from('profiles').select('is_admin, avatar_url').eq('id', user.id).single()
      : Promise.resolve({ data: null as { is_admin: boolean; avatar_url: string | null } | null }),
    supabase
      .from('announcements')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(20),
    // 메뉴 배지: 기준일 안에 공개된 곡이 실제로 있을 때만 NEW (head 조회, 행을 읽지 않는다)
    supabase.from('song_history').select('id', { count: 'exact', head: true })
      .eq('status', 'completed').eq('is_published', true).gte('created_at', cutoff),
    supabase.from('tracks').select('id', { count: 'exact', head: true })
      .eq('status', 'published').gte('created_at', cutoff),
    // HOT: 재생·좋아요가 있는 공개 곡이 실제로 있을 때만
    supabase.from('tracks').select('id', { count: 'exact', head: true })
      .eq('status', 'published').gte('play_count', HOT_MIN_SCORE),
  ])

  const isAdmin = !!profileRes.data?.is_admin
  const serverAvatarUrl = profileRes.data?.avatar_url ?? null
  const initialAnnouncements = announcementsRes.data || []
  const hasNew = (newSongsRes.count ?? 0) + (newTracksRes.count ?? 0) > 0
  const hasHot = (hotRes.count ?? 0) > 0

  return (
    <PublicLayoutClient
      user={user}
      isAdmin={isAdmin}
      serverAvatarUrl={serverAvatarUrl}
      initialAnnouncements={initialAnnouncements}
      hasHot={hasHot}
      hasNew={hasNew}
    >
      {children}
    </PublicLayoutClient>
  )
}


