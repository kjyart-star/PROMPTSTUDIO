import { lyricsOfItem, lrcOfItem } from '@/lib/studio/lyricsOf'
import { realFirst } from '@/lib/dummyTracks'
import { withBase } from '@/lib/basePath'
import { rankPeriod, rankRealtime, periodScores, realtimeScores, WINDOW_DAYS, type PeriodType } from '@/lib/charts/periodRanking'
import { loadChartCandidates } from '@/lib/charts/candidates'
import { getWindowCounts, getHourlyCounts, HOUR_MS } from '@/lib/charts/cachedCounts'
import { sanitizeCategories } from '@/lib/charts/categories'
import { refreshChartsIfStale } from '@/lib/charts/refreshIfStale'

/**
 * 쿠키뮤직 차트(/charts) 와 라이트(/m/chart) 가 같이 쓰는 조회 로직.
 * 두 화면의 순위·재생수·변동이 1:1 로 같아야 해서 한 함수로 뺐다.
 */
export async function loadPcChartItems(
  supabase: any,
  periodType: PeriodType | 'realtime'
): Promise<{ chartItems: any[]; latestDateStr: string | null; realtimeLabel: string }> {
  // 2. 해당 period_type에서 가장 최신의 period_date를 찾음
  // 급상승은 스냅샷이 없는 실시간 계산 차트라 건너뛴다
  const { data: latestSnapshot } = (periodType === 'rising' || periodType === 'realtime') ? { data: null } : await supabase
    .from('chart_snapshots')
    .select('period_date, created_at')
    .eq('period_type', periodType)
    .order('period_date', { ascending: false })
    .limit(1)
    .maybeSingle()

  const latestDateStr = latestSnapshot?.period_date || null

  // 스냅샷이 1시간 넘게 묵었으면 응답 뒤에 백그라운드로 다시 집계(예약 서버 없음)
  if (periodType !== 'rising' && periodType !== 'realtime') {
    await refreshChartsIfStale(supabase, (latestSnapshot as any)?.created_at ?? null)
  }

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
    // 4.0. 기간 청취자 수를 먼저 읽고, 그걸로 후보 곡(최대 100)을 고른다.
    // 집계는 서버 캐시(요청마다 DB 를 훑지 않는다): 일간·주간·월간·급상승 5분, 실시간 1시간(정각 기준)
    const dayMs = 86_400_000
    let cur: Record<string, number> = {}
    let prev: Record<string, number> = {}
    let hourly: Record<string, number>[] = []
    // 바탕점수용 30일 청취자 수(현재·직전 시점). 월간·급상승은 쓰지 않는다
    let recent: Record<string, number> = {}
    let recentBefore: Record<string, number> = {}
    if (periodType === 'realtime') {
      ;[hourly, [recent, recentBefore]] = await Promise.all([
        Promise.all([
          getHourlyCounts(dayMs), getHourlyCounts(HOUR_MS), getHourlyCounts(dayMs, HOUR_MS), getHourlyCounts(HOUR_MS, HOUR_MS),
        ]),
        Promise.all([getHourlyCounts(30 * dayMs), getHourlyCounts(30 * dayMs, HOUR_MS)]),
      ])
    } else {
      const days = WINDOW_DAYS[periodType]
      ;[cur, prev] = await Promise.all([getWindowCounts(days * dayMs), getWindowCounts(days * dayMs, days * dayMs)])
      if (periodType === 'daily' || periodType === 'weekly') {
        ;[recent, recentBefore] = await Promise.all([getWindowCounts(30 * dayMs), getWindowCounts(30 * dayMs, days * dayMs)])
      }
    }
    // 후보 선정도 순위와 같은 점수를 따른다(30일 기록이 있는 곡이 후보에서 빠지지 않게)
    const realSongs = periodType === 'realtime'
      ? await loadChartCandidates(supabase, realtimeScores(hourly[0], hourly[1], recent), realtimeScores(hourly[2], hourly[3], recentBefore))
      : await loadChartCandidates(supabase, periodScores(cur, recent), periodScores(prev, recentBefore))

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

    // 기간별 순위 — 최근 N일(일간 1·주간 7·월간 30)에 30초 이상 들은 서로 다른 사람 수에, 일간·주간·실시간은 30일 바탕점수를 더한다(periodRanking).
    // 직전 시점과 비교해 등락을 내고, 급상승은 2명 이상이 들은 늘어난 곡만 보여 준다. 기록이 없는 곡은 누적 재생수 순으로 뒤에 붙는다.
    const songsForRank = mappedRealSongs.map((m: any) => ({ id: m.track_id, total: m.play_count, createdAt: m.track.created_at }))
    const byId = new Map(mappedRealSongs.map((m: any) => [m.track_id, m]))
    if (periodType === 'realtime') {
      const [h24, h1, p24, p1] = hourly
      chartItems = rankRealtime(songsForRank, { h24, h1 }, { h24: p24, h1: p1 }, { now: recent, before: recentBefore }).map((r) => ({
        ...byId.get(r.id), rank: r.rank, rank_change: r.change, period_listeners: r.listeners,
      }))
      realtimeLabel = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: 'numeric', hour12: false }).format(new Date(Math.floor(Date.now() / HOUR_MS) * HOUR_MS)) + '시 기준'
    } else {
      const ranked = rankPeriod(songsForRank, cur, prev, periodType, { cur: recent, prev: recentBefore })
      chartItems = ranked.map((r) => ({
        ...byId.get(r.id),
        rank: r.rank,
        rank_change: r.change,
        period_listeners: r.listeners,
        rising_gain: periodType === 'rising' ? r.listeners - (prev[r.id] ?? 0) : undefined,
      }))
    }

  }
  return { chartItems, latestDateStr, realtimeLabel }
}
