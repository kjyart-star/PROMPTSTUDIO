import 'server-only'
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import { createPublicClient } from '@/lib/supabase/public'
import { parsePlaylistDescription } from '@/lib/utils'
import { DEFAULT_COVER } from '@/lib/lite/format'
import { loadPcChartItems } from '@/lib/charts/pcChart'
import { lyricsOfItem, lrcOfItem } from '@/lib/studio/lyricsOf'
import type { Track } from '@/types/music'

/**
 * 쿠키뮤직 라이트(/m) 서버 데이터 층.
 * 곡은 `song_history`(사용자 생성)와 `tracks`(채널 앨범) 두 군데에 나뉘어 있다 —
 * 기존 PC 화면과 같은 방식으로 둘 다 읽어 같은 모양(Track)으로 맞춘다.
 */

export type Sb = Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createPublicClient>

/**
 * 목록용 곡 — 가사·시간 맞춤 가사(lrc)를 뺀다. 곡마다 수 KB 라 차트 100곡이면 HTML 이 400KB 를 넘는다.
 * 재생이 시작되면 클라이언트가 /api/lite/lyrics 로 그 곡 것만 받아 채운다(LiteShell 의 LyricsHydrator).
 * `lyrics === undefined` 가 「아직 안 받음」 표시다 — 곡 페이지(TrackHero)는 전체 곡을 쓰므로 이걸 쓰지 않는다.
 */
export function withoutLyrics(t: Track): Track {
  const { lyrics: _l, lrc: _r, ...rest } = t as any
  return rest as Track
}

const uniq = <T,>(arr: (T | null | undefined)[]): T[] => [...new Set(arr.filter(Boolean) as T[])]

/** song_history 행들 → Track (작성자·채널·플레이리스트를 한꺼번에 조회) */
export async function hydrateSongs(sb: Sb, rows: any[]): Promise<Track[]> {
  if (!rows.length) return []
  const userIds = uniq<string>(rows.map((r) => r.user_id))
  const channelIds = uniq<string>(rows.map((r) => r.channel_id))
  const playlistIds = uniq<string>(rows.map((r) => r.playlist_id))

  const [profilesRes, channelsRes, playlistsRes] = await Promise.all([
    userIds.length
      ? sb.from('public_profiles').select('id, handle, display_name, avatar_url').in('id', userIds)
      : Promise.resolve({ data: [] as any[] }),
    channelIds.length
      ? sb.from('artists').select('id, name, slug, avatar_url').in('id', channelIds)
      : Promise.resolve({ data: [] as any[] }),
    playlistIds.length
      ? sb.from('user_playlists').select('id, title, cover_url, description').in('id', playlistIds)
      : Promise.resolve({ data: [] as any[] }),
  ])
  const profiles: any[] = profilesRes.data || []
  const channels: any[] = channelsRes.data || []
  const playlists: any[] = playlistsRes.data || []

  return rows.map((song) => {
    const ch = channels.find((c) => c.id === song.channel_id)
    const pr = profiles.find((p) => p.id === song.user_id)
    const pl = playlists.find((p) => p.id === song.playlist_id && !p.description?.startsWith('[folder]'))
    const artist = ch
      ? { id: ch.id, name: ch.name, slug: ch.slug, avatar_url: ch.avatar_url }
      : pr
        ? { id: pr.id, name: pr.display_name || pr.handle || 'Suno AI', slug: pr.handle || '', avatar_url: pr.avatar_url }
        : { id: `suno-artist-${song.id}`, name: 'Suno AI', slug: 'suno-ai', avatar_url: null }
    return {
      id: song.id,
      title: song.title,
      file_url: song.audio_url || '',
      duration_sec: song.form?.duration_sec || null,
      like_count: Number(song.form?.like_count || (song.liked ? 1 : 0)),
      play_count: Number(song.form?.play_count || 0),
      album_id: song.playlist_id || 'loose',
      created_at: song.created_at,
      lyrics: lyricsOfItem(song),
      lrc: lrcOfItem(song),
      image_url: song.image_url || '',
      album: {
        id: pl ? pl.id : `suno-album-${song.id}`,
        title: pl ? pl.title : song.form?.styleDesc || song.title,
        cover_url: song.image_url || pl?.cover_url || DEFAULT_COVER,
        artist,
      },
    } as unknown as Track
  })
}

/** tracks 테이블 행(albums → artists 조인) → Track */
export function normalizeDbTrack(row: any): Track {
  const album = row.albums
    ? { id: row.albums.id, title: row.albums.title, cover_url: row.albums.cover_url, artist: row.albums.artists
        ? { id: row.albums.artists.id, name: row.albums.artists.name, slug: row.albums.artists.slug, avatar_url: row.albums.artists.avatar_url }
        : undefined }
    : undefined
  return {
    id: row.id,
    title: row.title,
    file_url: row.file_url || '',
    duration_sec: row.duration_sec ?? null,
    like_count: row.like_count || 0,
    play_count: row.play_count || 0,
    album_id: row.album_id,
    created_at: row.created_at,
    lyrics: row.lyrics || '',
    image_url: row.image_url || '',
    album,
  } as unknown as Track
}

const DB_TRACK_SELECT = '*, albums(*, artists(*))'

/** id 목록 순서를 지켜 곡을 가져온다(song_history 먼저, 나머지는 tracks) */
export async function fetchTracksByIds(sb: Sb, ids: string[], publishedOnly = true): Promise<Track[]> {
  const list = uniq<string>(ids)
  if (!list.length) return []
  let q = sb.from('song_history').select('*').in('id', list).eq('status', 'completed')
  if (publishedOnly) q = q.eq('is_published', true)
  const { data: songs } = await q
  const fromSongs = await hydrateSongs(sb, songs || [])
  const found = new Set(fromSongs.map((t) => t.id))
  const rest = list.filter((id) => !found.has(id))
  let fromTracks: Track[] = []
  if (rest.length) {
    const { data } = await sb.from('tracks').select(DB_TRACK_SELECT).in('id', rest)
    fromTracks = (data || []).map(normalizeDbTrack)
  }
  const map = new Map([...fromSongs, ...fromTracks].map((t) => [t.id, t]))
  return list.map((id) => map.get(id)).filter(Boolean) as Track[]
}

/** 최신 곡: song_history 와 tracks 를 합쳐 최신순 */
export async function loadLatestTracks(sb: Sb, limit = 12): Promise<Track[]> {
  const [songsRes, tracksRes] = await Promise.all([
    sb.from('song_history').select('*').eq('status', 'completed').eq('is_published', true)
      .order('created_at', { ascending: false }).limit(limit),
    sb.from('tracks').select(DB_TRACK_SELECT).eq('status', 'published')
      .order('created_at', { ascending: false }).limit(limit),
  ])
  const songs = await hydrateSongs(sb, songsRes.data || [])
  const dbTracks = (tracksRes.data || []).map(normalizeDbTrack)
  const seen = new Set<string>()
  return [...songs, ...dbTracks]
    .filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)))
    .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
    .slice(0, limit)
    .map(withoutLyrics)
}

export interface ChartItem {
  rank: number
  rank_change: number | null
  play_count: number
  listeners?: number
  rising_gain?: number
  track: Track
}

export type ChartPeriod = 'daily' | 'weekly' | 'monthly' | 'rising' | 'realtime'

/**
 * TOP100 — 쿠키뮤직 차트(/charts)와 같은 공용 함수(loadPcChartItems)를 그대로 부른다.
 * 순위·재생수·변동이 1:1 로 같고, 화면에 필요한 필드만 남겨 클라이언트로 보낸다(장르 필터용 genres 포함).
 */
export async function loadChart(sb: Sb, period: ChartPeriod): Promise<{ items: ChartItem[]; date: string | null }> {
  const { chartItems, latestDateStr, realtimeLabel } = await loadPcChartItems(sb, period)
  const items = chartItems.map((it: any) => {
    const t = it.track
    const al = t.album
    return {
      rank: it.rank,
      rank_change: it.rank_change,
      play_count: it.play_count,
      listeners: it.period_listeners as number | undefined,
      rising_gain: it.rising_gain as number | undefined,
      track: {
        id: t.id,
        title: t.title,
        file_url: t.file_url || '',
        duration_sec: t.duration_sec ?? null,
        like_count: t.like_count || 0,
        play_count: t.play_count || 0,
        created_at: t.created_at,
        image_url: t.image_url || '',
        album: al
          ? {
              id: al.id,
              title: al.title,
              cover_url: al.cover_url,
              genres: al.genres || [],
              artist: al.artist
                ? { id: al.artist.id, name: al.artist.name, slug: al.artist.slug, avatar_url: al.artist.avatar_url }
                : undefined,
            }
          : undefined,
      } as unknown as Track,
    }
  })
  return { items, date: realtimeLabel || latestDateStr }
}

export interface LiteAlbum {
  id: string
  title: string
  cover_url: string
  artistName: string
}

export async function loadLatestAlbums(sb: Sb, limit = 8): Promise<LiteAlbum[]> {
  const { data } = await sb
    .from('user_playlists').select('id, title, cover_url, description, user_id')
    .eq('is_published', true).order('created_at', { ascending: false }).limit(40)
  const albums = (data || []).filter((p: any) => parsePlaylistDescription(p.description).type === 'album').slice(0, limit)
  if (!albums.length) return []
  const userIds = uniq<string>(albums.map((a: any) => a.user_id))
  const { data: profiles } = userIds.length
    ? await sb.from('public_profiles').select('id, handle, display_name').in('id', userIds)
    : { data: [] as any[] }
  return albums.map((a: any) => {
    const p = (profiles || []).find((x: any) => x.id === a.user_id)
    return {
      id: a.id,
      title: a.title,
      cover_url: a.cover_url || DEFAULT_COVER,
      artistName: p ? p.display_name || p.handle || 'Suno AI' : 'Suno AI',
    }
  })
}

/** 곡 하나 — 곡 페이지·OG 메타가 같은 요청 안에서 한 번만 조회되게 cache */
export const loadTrackById = cache(async (id: string): Promise<Track | null> => {
  const [track] = await fetchTracksByIds(createPublicClient(), [id])
  return track || null
})

/** 로그인 사용자가 좋아요한 곡 id (PC 화면과 같은 두 출처) */
export async function loadLikedIds(sb: Sb, userId: string): Promise<string[]> {
  const [likesRes, songLikesRes] = await Promise.all([
    sb.from('likes').select('track_id').eq('user_id', userId),
    sb.from('song_history').select('id').eq('user_id', userId).eq('liked', true),
  ])
  return uniq<string>([
    ...(likesRes.data || []).map((l: any) => l.track_id),
    ...(songLikesRes.data || []).map((l: any) => l.id),
  ])
}

/** ilike 에 넣어도 안전하도록 와일드카드·구분 문자를 걷어낸다 */
const clean = (q: string) => q.replace(/[%_,()\\]/g, ' ').trim().slice(0, 60)

export interface LiteArtist { id: string; name: string; slug: string; avatar_url: string | null }

/** 검색 — 곡(제목·채널명)·앨범·아티스트 */
export async function searchLite(sb: Sb, raw: string): Promise<{ tracks: Track[]; albums: LiteAlbum[]; artists: LiteArtist[] }> {
  const q = clean(raw)
  if (!q) return { tracks: [], albums: [], artists: [] }
  const like = `%${q}%`
  const [artistsRes, songsRes, dbTracksRes, albumsRes] = await Promise.all([
    sb.from('artists').select('id, name, slug, avatar_url').ilike('name', like).limit(10),
    sb.from('song_history').select('*').eq('status', 'completed').eq('is_published', true).ilike('title', like).order('created_at', { ascending: false }).limit(30),
    sb.from('tracks').select(DB_TRACK_SELECT).eq('status', 'published').ilike('title', like).order('created_at', { ascending: false }).limit(30),
    sb.from('user_playlists').select('id, title, cover_url, description, user_id').eq('is_published', true).ilike('title', like).limit(20),
  ])
  const artists = (artistsRes.data || []) as LiteArtist[]
  let songRows: any[] = songsRes.data || []
  if (artists.length) {
    const { data } = await sb.from('song_history').select('*').eq('status', 'completed').eq('is_published', true)
      .in('channel_id', artists.map((a) => a.id)).order('created_at', { ascending: false }).limit(30)
    const seen = new Set(songRows.map((r) => r.id))
    songRows = [...songRows, ...(data || []).filter((r: any) => !seen.has(r.id))]
  }
  const tracks = [...(await hydrateSongs(sb, songRows)), ...(dbTracksRes.data || []).map(normalizeDbTrack)].map(withoutLyrics)
  const albums = (albumsRes.data || [])
    .filter((p: any) => parsePlaylistDescription(p.description).type === 'album')
    .map((p: any) => ({ id: p.id, title: p.title, cover_url: p.cover_url || DEFAULT_COVER, artistName: '' }))
  return { tracks, albums, artists }
}

/** 앨범(미니 앨범) 하나와 수록곡 */
export async function loadAlbumWithTracks(sb: Sb, id: string): Promise<{ album: LiteAlbum; tracks: Track[] } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  const { data: pl } = await sb.from('user_playlists').select('id, title, cover_url, description, user_id').eq('id', id).maybeSingle()
  if (!pl || pl.description?.startsWith('[folder]')) return null
  const [{ data: songs }, { data: prof }] = await Promise.all([
    sb.from('song_history').select('*').eq('playlist_id', id).eq('status', 'completed').eq('is_published', true).order('created_at', { ascending: true }),
    sb.from('public_profiles').select('display_name, handle').eq('id', pl.user_id).maybeSingle(),
  ])
  return {
    album: { id: pl.id, title: pl.title, cover_url: pl.cover_url || DEFAULT_COVER, artistName: prof ? prof.display_name || prof.handle || 'Suno AI' : 'Suno AI' },
    tracks: (await hydrateSongs(sb, songs || [])).map(withoutLyrics),
  }
}
