import { lyricsOfItem, lrcOfItem } from '@/lib/studio/lyricsOf'
import { createClient } from '@/lib/supabase/server'
import { ChartClient } from '@/components/chart/ChartClient'
import { realFirst } from '@/lib/dummyTracks'
import { withBase } from '@/lib/basePath'
import { rankPeriod, rankRealtime, WINDOW_DAYS, type PeriodType } from '@/lib/charts/periodRanking'
import { getWindowCounts, getHourlyCounts, HOUR_MS } from '@/lib/charts/cachedCounts'
import { sanitizeCategories } from '@/lib/charts/categories'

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

  // 2. 해당 period_type에서 가장 최신의 period_date를 찾음
  // 급상승은 스냅샷이 없는 실시간 계산 차트라 건너뛴다
  const { data: latestSnapshot } = (periodType === 'rising' || periodType === 'realtime') ? { data: null } : await supabase
    .from('chart_snapshots')
    .select('period_date')
    .eq('period_type', periodType)
    .order('period_date', { ascending: false })
    .limit(1)
    .maybeSingle()

  const latestDateStr = latestSnapshot?.period_date || null

  let chartItems: any[] = []
  let realtimeLabel = ''

  // 3. 최신 날짜가 있다면 해당 날짜의 랭킹 스냅샷 100위까지 로드
  if (latestDateStr) {
    const { data: chartData, error } = await supabase
      .from('chart_snapshots')
      .select('*, tracks(*, albums(*, artists(*)))')
      .eq('period_type', periodType)
      .eq('period_date', latestDateStr)
      .order('rank', { ascending: true })

    if (!error && chartData) {
      chartItems = chartData.map((item: any) => {
        // PostgREST 관계 조인 결과(tracks)를 어플리케이션 타입에 맞게 매핑
        const rawTrack = item.tracks
        const rawAlbum = rawTrack?.albums
        const rawArtist = rawAlbum?.artists

        return {
          id: item.id,
          period_type: item.period_type,
          period_date: item.period_date,
          track_id: item.track_id,
          rank: item.rank,
          play_count: item.play_count,
          rank_change: item.rank_change,
          track: rawTrack ? {
            ...rawTrack,
            album: rawAlbum ? {
              ...rawAlbum,
              artist: rawArtist
            } : undefined
          } : undefined
        }
      }).filter((item: any) => item.track)
    }
  }

  // 4. If no DB chart data exists, fill with 20 premium mock items
  if (chartItems.length === 0) {
    // 4.0. Fetch real completed songs from song_history (up to 100)
    const { data: realSongs } = await supabase
      .from('song_history')
      .select('*')
      .eq('status', 'completed')
      .eq('is_published', true)
      .order('created_at', { ascending: false })
      .limit(100)

    // 4.1. Fetch corresponding profiles / channels / playlists in parallel
    const userIds = Array.from(new Set(realSongs?.map((song: any) => song.user_id).filter(Boolean) || []))
    const channelIds = [...new Set((realSongs || []).map((s: any) => s.channel_id).filter(Boolean))]
    const playlistIds = [...new Set((realSongs || []).map((s: any) => s.playlist_id).filter(Boolean))]

    const [profilesRes, channelsRes, playlistsRes] = await Promise.all([
      userIds.length > 0
        ? supabase.from('public_profiles').select('*').in('id', userIds)
        : Promise.resolve({ data: [] as any[] }),
      channelIds.length > 0
        ? supabase.from('artists').select('*').in('id', channelIds)
        : Promise.resolve({ data: [] as any[] }),
      playlistIds.length > 0
        ? supabase.from('user_playlists').select('*').in('id', playlistIds)
        : Promise.resolve({ data: [] as any[] })
    ])

    const profilesData: any[] = profilesRes.data || []
    const channelsData: any[] = channelsRes.data || []
    const playlistsData: any[] = playlistsRes.data || []

    const mappedRealSongs = realFirst(realSongs || []).map((song: any, idx: number) => {
      const formGenre = song.genre || song.form?.genre || 'Pop'
      const dbLikeCount = Number(song.form?.like_count || (song.liked ? 1 : 0))
      const dbPlayCount = Number(song.form?.play_count || 0)
      const songChannel = channelsData.find((c: any) => c.id === song.channel_id)
      const songProfile = profilesData.find((p: any) => p.id === song.user_id)
      const playlist = playlistsData.find((p: any) => p.id === song.playlist_id && !p.description?.startsWith('[folder]'))

      const finalArtistId = songChannel ? songChannel.id : (songProfile ? songProfile.id : `suno-artist-${song.id}`)
      const finalArtistName = songChannel ? songChannel.name : (songProfile ? (songProfile.display_name || songProfile.handle) : 'Suno AI')
      const finalArtistSlug = songChannel ? songChannel.slug : (songProfile ? songProfile.handle : 'suno-ai')
      const finalAvatarUrl = songChannel ? (songChannel.avatar_url || withBase('/default-album.png')) : (songProfile ? (songProfile.avatar_url || withBase('/default-album.png')) : withBase('/default-album.png'))
      const finalBio = songChannel ? (songChannel.bio || '') : (songProfile ? (songProfile.is_admin ? 'Admin Creator' : 'AI Creator') : 'Suno AI generator')

      return {
        id: song.id,
        period_type: periodType,
        period_date: new Date().toISOString().split('T')[0],
        track_id: song.id,
        rank: idx + 1,
        play_count: dbPlayCount,
        rank_change: null, // "NEW"
        track: {
          id: song.id,
          title: song.title,
          file_url: song.audio_url || '',
          duration_sec: song.form?.duration_sec || null,
          like_count: dbLikeCount,
          play_count: dbPlayCount,
          album_id: song.playlist_id || 'loose',
          created_at: song.created_at,
          categories: sanitizeCategories(song.form?.categories),
          lyricist: song.form?.lyricist || '',
          composer: song.form?.composer || '',
          arranger: song.form?.arranger || '',
          lyrics: lyricsOfItem(song),
          lrc: lrcOfItem(song),
          style_prompt: song.prompt || song.form?.prompt || '',
          album: playlist ? {
            id: playlist.id,
            slug: playlist.id,
            title: playlist.title,
            cover_url: song.image_url || playlist.cover_url || withBase('/default-album.png'),
            release_type: 'playlist',
            status: 'published',
            created_at: playlist.created_at,
            artist_id: finalArtistId,
            genres: [formGenre],
            artist: {
              id: finalArtistId,
              name: finalArtistName,
              slug: finalArtistSlug,
              avatar_url: finalAvatarUrl,
              bio: finalBio,
              created_at: song.created_at
            }
          } : {
            id: `suno-album-${song.id}`,
            slug: 'loose',
            title: song.form?.styleDesc || song.title,
            cover_url: song.image_url || withBase('/default-album.png'),
            artist_id: finalArtistId,
            genres: [formGenre],
            artist: {
              id: finalArtistId,
              name: finalArtistName,
              slug: finalArtistSlug,
              avatar_url: finalAvatarUrl,
              bio: finalBio
            }
          }
        }
      }
    })

    // 기간별 순위 — 최근 N일(일간 1·주간 7·월간 30)에 30초 이상 들은 서로 다른 사람 수 순.
    // 직전 같은 길이 기간과 비교해 등락을 내고, 급상승은 늘어난 곡만 보여 준다. 기록이 없는 곡은 누적 재생수 순으로 뒤에 붙는다.
    const dayMs = 86_400_000
    const songsForRank = mappedRealSongs.map((m: any) => ({ id: m.track_id, total: m.play_count, createdAt: m.track.created_at }))
    const byId = new Map(mappedRealSongs.map((m: any) => [m.track_id, m]))
    // 집계는 서버 캐시(요청마다 DB 를 훑지 않는다): 일간·주간·월간·급상승 5분, 실시간 1시간(정각 기준)
    if (periodType === 'realtime') {
      const [h24, h1, p24, p1] = await Promise.all([
        getHourlyCounts(dayMs), getHourlyCounts(HOUR_MS), getHourlyCounts(dayMs, HOUR_MS), getHourlyCounts(HOUR_MS, HOUR_MS),
      ])
      chartItems = rankRealtime(songsForRank, { h24, h1 }, { h24: p24, h1: p1 }).map((r) => ({
        ...byId.get(r.id), rank: r.rank, rank_change: r.change, period_listeners: r.listeners,
      }))
      realtimeLabel = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: 'numeric', hour12: false }).format(new Date(Math.floor(Date.now() / HOUR_MS) * HOUR_MS)) + '시 기준'
    } else {
      const days = WINDOW_DAYS[periodType]
      const [cur, prev] = await Promise.all([getWindowCounts(days * dayMs), getWindowCounts(days * dayMs, days * dayMs)])
      const ranked = rankPeriod(songsForRank, cur, prev, periodType)
      chartItems = ranked.map((r) => ({
        ...byId.get(r.id),
        rank: r.rank,
        rank_change: r.change,
        period_listeners: r.listeners,
        rising_gain: periodType === 'rising' ? r.listeners - (prev[r.id] ?? 0) : undefined,
      }))
    }

  }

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
