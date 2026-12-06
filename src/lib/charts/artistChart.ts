import type { Artist } from '@/types/music'

/** 아티스트 차트 조회 — 쿠키뮤직(/charts/artists) 과 라이트(/m/chart/artists) 공용 */
export async function loadArtistChart(supabase: any): Promise<Artist[]> {
  // 2. Fetch profiles and system artists
  const [profilesRes, artistsRes] = await Promise.all([
    supabase.from('public_profiles')
      .select('*')
      .order('followers', { ascending: false })
      .limit(100),
    supabase.from('artists')
      .select('*')
      .order('followers', { ascending: false })
      .limit(100)
  ])

  const dbProfiles = profilesRes.data || []
  const dbArtists = artistsRes.data || []

  // 3. Map profiles to Artist type
  const profileArtists: Artist[] = dbProfiles.map((p: any) => ({
    id: p.id,
    name: p.display_name || p.handle || 'Unknown Creator',
    slug: p.handle || p.id,
    avatar_url: p.avatar_url || '',
    bio: p.bio || (p.is_admin ? 'Admin Creator' : 'AI Creator'),
    created_at: p.created_at,
    followers: p.followers || 0,
    is_user: true
  } as any))

  // 4. Map system artists to Artist type
  const systemArtists: Artist[] = dbArtists.map((a: any) => ({
    id: a.id,
    name: a.name,
    slug: a.slug || a.id,
    avatar_url: a.avatar_url || '',
    bio: a.bio || 'AI Generated Artist',
    created_at: a.created_at,
    followers: a.followers || 0,
    is_user: false
  } as any))

  // 5. Merge and sort by followers descending
  // (In a real scenario, artist charting might use a different logic per period. 
  // For now, we use standard followers count as requested)
  const combined = [...profileArtists, ...systemArtists].sort((a, b) => {
    return (b.followers || 0) - (a.followers || 0)
  })

  // 6. Sliced to top 100
  const top100Artists = combined.slice(0, 100)

  return top100Artists
}
