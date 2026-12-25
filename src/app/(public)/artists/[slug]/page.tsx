import { lyricsOfItem, lrcOfItem } from '@/lib/studio/lyricsOf'
import { createClient } from '@/lib/supabase/server'
import { ArtistClient } from '@/components/artist/ArtistClient'
import { Artist, Album, Track } from '@/types/music'
import { notFound, redirect, permanentRedirect } from 'next/navigation'
import { legacySlugToHandle } from '@/lib/artistSlug'
import { withBase } from '@/lib/basePath'
import { parsePlaylistDescription } from '@/lib/utils'
import { channelForPlaylist } from '@/lib/channels/channelForPlaylist'
import { isProfileSong, isProfileList, songPlays, songLikes, songDuration } from '@/lib/channels/profileContent'

interface PageProps {
  params: Promise<{
    slug: string
  }>
}

export const revalidate = 0

export default async function PublicArtistDetailPage({ params }: PageProps) {
  const { slug } = await params
  const supabase = await createClient()

  // 1. 아티스트 정보 로드
  let artistData = null
  let isUserProfile = false

  const { data: dbArtist } = await supabase
    .from('artists')
    .select('*')
    .eq('slug', slug)
    .maybeSingle()

  if (dbArtist) {
    artistData = dbArtist
  } else {
    // 사용자 프로필은 handle 주소로 찾는다(이메일 앞부분은 공개하지 않는다).
    const escapedSlug = slug.replace(/[\\%_]/g, (ch: string) => `\\${ch}`)
    const { data: profiles } = await supabase
      .from('public_profiles')
      .select('*')
      .ilike('handle', escapedSlug)
      .limit(1)

    const matchingProfile = (profiles || [])[0]

    if (matchingProfile) {
      isUserProfile = true
      artistData = {
        id: matchingProfile.id,
        name: matchingProfile.display_name || matchingProfile.handle,
        slug: matchingProfile.handle,
        bio: matchingProfile.is_admin ? 'Admin Creator & Producer' : 'AI Creator',
        avatar_url: matchingProfile.avatar_url || '',
        banner_url: null,
        is_ai_generated: false,
        created_at: matchingProfile.created_at,
        updated_at: matchingProfile.updated_at,
        is_user: true
      }
    } else {
      // 옛 주소(이메일 앞부분)로 들어왔으면 새 handle 주소로 영구 이동 — 링크가 깨지지 않게
      const handle = await legacySlugToHandle(slug)
      if (handle) permanentRedirect(`/artists/${encodeURIComponent(handle)}`)
    }
  }

  if (!artistData) {
    return notFound()
  }

  // 1.5. 로그인 사용자 정보 조회 및 본인 크리에이터 채널 리다이렉트 처리
  const { data: { user } } = await supabase.auth.getUser()
  if (isUserProfile && user && user.id === artistData.id) {
    redirect('/profile?tab=public')
  }

  const artist: Artist = artistData as Artist

  // 2. 아티스트 앨범 목록 로드 (공개된 앨범만)
  let albums: Album[] = []
  let initialTracks: Track[] = []

  if (isUserProfile) {
    // Fetch completed songs from song_history for this user
    const { data: userSongs } = await supabase
      .from('song_history')
      .select('*')
      .eq('user_id', artist.id)
      .eq('status', 'completed')
      .eq('is_published', true)
      .order('created_at', { ascending: false })

    const profileSongs = (userSongs || []).filter(isProfileSong)
    const playlistIds = Array.from(new Set(profileSongs.map((song: any) => song.playlist_id).filter(Boolean)))
    let playlistsData: any[] = []
    if (playlistIds.length > 0) {
      const { data } = await supabase
        .from('user_playlists')
        .select('*')
        .in('id', playlistIds)
      playlistsData = data || []
    }

    initialTracks = profileSongs.map((song: any) => {
      const playlist = playlistsData.find((p: any) => p.id === song.playlist_id && !p.description?.startsWith('[folder]'))

      return {
        id: song.id,
        title: song.title,
        file_url: song.audio_url || '',
        duration_sec: songDuration(song),
        like_count: songLikes(song),
        play_count: songPlays(song),
        album_id: song.playlist_id || 'loose',
        created_at: song.created_at,
        status: 'published',
        album: playlist ? {
          id: playlist.id,
          slug: playlist.id,
          title: playlist.title,
          cover_url: song.image_url || playlist.cover_url || withBase('/default-album.png'),
          release_type: 'playlist',
          status: 'published',
          created_at: playlist.created_at,
          artist_id: artist.id,
          artist: artist
        } : {
          id: `user-album-${song.id}`,
          slug: 'loose',
          title: song.form?.styleDesc || song.title,
          cover_url: song.image_url || withBase('/default-album.png'),
          release_type: 'single',
          status: 'published',
          created_at: song.created_at,
          artist_id: artist.id,
          artist: artist
        }
      }
    }) as unknown as Track[]
  } else {
    const { data: albumsData } = await supabase
      .from('albums')
      .select('*')
      .eq('artist_id', artist.id)
      .eq('status', 'published')
      .order('release_date', { ascending: false })

    albums = (albumsData || []).map((album: any) => ({
      ...album,
      artist: artist
    }))

    const albumIds = albums.map(a => a.id)

    // 3. 아티스트의 인기 트랙 상위 10곡 로드 (플레이 수 기준)
    if (albumIds.length > 0) {
      const { data: tracksData } = await supabase
        .from('tracks')
        .select('*, albums(*)')
        .in('album_id', albumIds)
        .eq('status', 'published')
        .order('play_count', { ascending: false })
        .limit(10)

      initialTracks = (tracksData || []).map((t: any) => ({
        ...t,
        album: t.albums ? {
          ...t.albums,
          artist: artist
        } : undefined
      }))
    }
  }

  // 사용자가 만든 앨범·플레이리스트는 계정(user_id)에 붙어 있다 — 채널 화면에서는 채널 주인의 것을 찾는다
  const ownerId = isUserProfile ? artist.id : artist.owner_user_id

  // 3.5. UGC tracks / 아티스트 플레이리스트 / 좋아요 목록을 병렬로 로드
  const [ugcTracksRes, artistPlaylistsRes, likesRes, ownerChannelsRes] = await Promise.all([
    supabase
      .from('song_history')
      .select('*')
      .eq('channel_id', artist.id)
      .eq('is_published', true)
      .order('created_at', { ascending: false }),
    ownerId
      ? supabase
          .from('user_playlists')
          .select('*')
          .eq('user_id', ownerId)
          .eq('is_published', true)
          .order('created_at', { ascending: false })
          .limit(200)
      : Promise.resolve({ data: null as any[] | null }),
    user
      ? supabase.from('likes').select('track_id').eq('user_id', user.id)
      : Promise.resolve({ data: null as { track_id: string }[] | null }),
    ownerId && !isUserProfile
      ? supabase.from('artists').select('id, owner_user_id, created_at').eq('owner_user_id', ownerId)
      : Promise.resolve({ data: null as { id: string; owner_user_id: string; created_at: string }[] | null })
  ])

  const ugcTracksData = ugcTracksRes.data

  const ugcPlaylistIds = Array.from(new Set(ugcTracksData?.map((song: any) => song.playlist_id).filter(Boolean) || []))
  let ugcPlaylistsData: any[] = []
  if (ugcPlaylistIds.length > 0) {
    const { data } = await supabase
      .from('user_playlists')
      .select('*')
      .in('id', ugcPlaylistIds)
    ugcPlaylistsData = data || []
  }

  const ugcTracks = (ugcTracksData || []).map((song: any) => {
    const playlist = ugcPlaylistsData.find((p: any) => p.id === song.playlist_id && !p.description?.startsWith('[folder]'))

    return {
      id: song.id,
      title: song.title,
      file_url: song.audio_url || '',
      duration_sec: songDuration(song),
      like_count: songLikes(song),
      play_count: songPlays(song),
      album_id: song.playlist_id || 'loose',
      created_at: song.created_at,
      status: 'published',
      lyrics: lyricsOfItem(song),
      lrc: lrcOfItem(song),
      image_url: song.image_url || '',
      lyricist: song.form?.lyricist || song.lyricist || '',
      composer: song.form?.composer || song.composer || '',
      arranger: song.form?.arranger || song.arranger || '',
      album: playlist ? {
        id: playlist.id,
        slug: playlist.id,
        title: playlist.title,
        cover_url: song.image_url || playlist.cover_url || withBase('/default-album.png'),
        release_type: 'playlist',
        status: 'published',
        created_at: playlist.created_at,
        artist_id: artist.id,
        artist: artist
      } : {
        id: `ugc-${song.id}`,
        slug: 'loose',
        title: 'Single',
        cover_url: song.image_url || withBase('/default-album.png'),
        release_type: 'single',
        status: 'published',
        created_at: song.created_at,
        artist_id: artist.id,
        artist: artist
      }
    }
  }) as unknown as Track[]

  if (ugcTracks.length > 0) {
    initialTracks = [...initialTracks, ...ugcTracks]
  }

  // 4. 아티스트의 앨범·플레이리스트 (위에서 병렬 조회한 결과 사용)
  // 채널 화면에는 이 채널에 속한 것만(홈·검색과 같은 규칙: channelForPlaylist). 폴더는 뺀다.
  const ownedLists = (artistPlaylistsRes.data || [])
    .map((p: any) => ({ p, desc: parsePlaylistDescription(p.description) }))
    .filter(({ p, desc }) => isUserProfile ? isProfileList(p) : channelForPlaylist(ownerChannelsRes.data || [], desc.channelId, ownerId)?.id === artist.id)
  const playlists: any[] = ownedLists.filter(({ desc }) => desc.type === 'playlist').map(({ p }) => p)
  albums = [
    ...albums,
    ...ownedLists.filter(({ desc }) => desc.type === 'album').map(({ p, desc }) => ({
      id: p.id,
      slug: p.id,
      artist_id: artist.id,
      title: p.title,
      release_type: 'lp' as const,
      cover_url: p.cover_url || withBase('/default-album.png'),
      release_date: p.created_at,
      genres: p.genre ? [p.genre] : [],
      moods: [],
      description: desc.text || null,
      status: 'published' as const,
      generation_tool: null,
      total_plays: p.plays || 0,
      total_likes: 0,
      created_at: p.created_at,
      updated_at: p.created_at,
      artist,
    })),
  ]

  // 5. 로그인 사용자의 좋아요 목록 (위에서 병렬 조회한 결과 사용)
  const initialUserLikes: string[] = likesRes.data?.map((l) => l.track_id) || []

  return (
    <ArtistClient
      artist={artist}
      albums={albums}
      initialTracks={initialTracks}
      initialUserLikes={initialUserLikes}
      playlists={playlists}
      currentUserId={user?.id || null}
    />
  )
}
