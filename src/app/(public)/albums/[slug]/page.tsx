import { createClient } from '@/lib/supabase/server'
import { AlbumClient } from '@/components/album/AlbumClient'
import { Album, Track } from '@/types/music'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { withBase } from '@/lib/basePath'
import { parsePlaylistDescription } from '@/lib/utils'
import { channelForPlaylist } from '@/lib/channels/channelForPlaylist'
import { loadLikedIds } from '@/lib/lite/data'
import { albumCredits, orderSongs, otherAlbums, visibleSongs, yearOf } from '@/lib/albums/albumPage'
import { songDuration, songLikes, songPlays } from '@/lib/channels/profileContent'
import { lrcOfItem, lyricsOfItem } from '@/lib/studio/lyricsOf'

interface PageProps {
  params: Promise<{
    slug: string
  }>
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>
}

export const revalidate = 0

export default async function PublicAlbumDetailPage({ params, searchParams }: PageProps) {
  const { slug } = await params
  const resolvedSearchParams = await searchParams;
  const artistSlug = resolvedSearchParams?.artist as string | undefined;

  const supabase = await createClient()

  // 1. 로그인 사용자 좋아요 목록 로드
  const { data: { user } } = await supabase.auth.getUser()
  const initialUserLikes = user ? await loadLikedIds(supabase, user.id) : []

  const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slug);

  if (isUUID) {
    // 2. 미니 앨범 (플레이리스트) 정보 로드
    const { data: playlistData, error: playlistError } = await supabase
      .from('user_playlists')
      .select('*')
      .eq('id', slug)
      .single()

      if (playlistError || !playlistData) {
        console.error('Playlist not found:', playlistError)
        return notFound()
      }

      // 폴더는 앨범/플레이리스트 페이지로 렌더링하지 않음
      if (playlistData.description?.startsWith('[folder]')) {
        return notFound()
      }

      // 비공개 앨범은 주인만 연다(DB 규칙과 같은 조건을 화면에서도 한 번 더 확인)
      const isOwner = !!user && user.id === playlistData.user_id
      if (!playlistData.is_published && !isOwner) {
        return notFound()
      }

      // 3. 제작자·채널·수록곡·같은 주인의 공개 앨범을 한꺼번에 로드
      const [{ data: profileData }, { data: channelsData }, { data: songsData }, { data: ownerLists }] = await Promise.all([
        supabase.from('public_profiles').select('*').eq('id', playlistData.user_id).single(),
        supabase.from('artists').select('*').eq('owner_user_id', playlistData.user_id),
        supabase
          .from('song_history')
          .select('*')
          .eq('playlist_id', playlistData.id)
          .order('created_at', { ascending: true }),
        supabase
          .from('user_playlists')
          .select('id, title, cover_url, description, is_published, created_at')
          .eq('user_id', playlistData.user_id)
          .eq('is_published', true)
          .order('created_at', { ascending: false })
          .limit(200)
      ])

      const desc = parsePlaylistDescription(playlistData.description)
      const mainChannel: any = channelForPlaylist<any>(channelsData || [], desc.channelId, playlistData.user_id)
      const artistName = mainChannel?.name || profileData?.display_name || profileData?.handle || '이름 없는 아티스트'
      const artistSlug = mainChannel?.slug || profileData?.handle || ''
      const artistAvatar = mainChannel?.avatar_url || profileData?.avatar_url || null

      const album: Album = {
        id: playlistData.id,
        slug: playlistData.id,
        artist_id: playlistData.user_id,
        title: playlistData.title,
        release_type: desc.type === 'playlist' ? 'playlist' : 'lp',
        cover_url: playlistData.cover_url || withBase('/default-album.png'),
        release_date: playlistData.created_at,
        genres: playlistData.genre ? [playlistData.genre] : [],
        moods: [],
        description: playlistData.description,
        status: 'published',
        generation_tool: null,
        total_plays: 0,
        total_likes: 0,
        created_at: playlistData.created_at,
        updated_at: playlistData.created_at,
        artist: {
          id: playlistData.user_id,
          slug: artistSlug,
          name: artistName,
          bio: mainChannel?.bio || '',
          avatar_url: artistAvatar,
          banner_url: mainChannel?.banner_url || null,
          links: null,
          is_ai_generated: true,
          owner_user_id: playlistData.user_id,
          created_at: playlistData.created_at,
          updated_at: playlistData.created_at,
          is_user: true
        }
      }

      // 4. 수록곡 (주인이 아니면 공개된 곡만)
      const songs: any[] = orderSongs(visibleSongs<any>(songsData || [], isOwner))

      const initialTracks: Track[] = songs.map((song: any, idx: number) => ({
        id: song.id,
        album_id: playlistData.id,
        track_number: idx + 1,
        title: song.title,
        duration_sec: songDuration(song),
        file_url: song.audio_url || '',
        file_size: null,
        waveform_data: null,
        lyrics: lyricsOfItem(song),
        lrc: lrcOfItem(song),
        style_prompt: song.style_desc || null,
        bpm: null,
        song_key: null,
        prompt_meta: null,
        lyricist: song.form?.lyricist || '',
        composer: song.form?.composer || '',
        arranger: song.form?.arranger || '',
        play_count: songPlays(song),
        like_count: songLikes(song),
        status: 'published',
        created_at: song.created_at,
        updated_at: song.created_at,
        album: { ...album },
        image_url: song.image_url || ''
      }))

      return (
        <AlbumClient
          album={album}
          initialTracks={initialTracks}
          initialUserLikes={initialUserLikes}
          sharePath={playlistData.is_published ? `/m/a/${playlistData.id}` : null}
          otherAlbums={otherAlbums(ownerLists || [], channelsData || [], {
            id: playlistData.id,
            ownerId: playlistData.user_id,
            channelId: mainChannel?.id
          })}
          credits={albumCredits(songs)}
        />
      )
  }

  // 2. 정규 앨범 (albums 테이블) 정보 로드
  const { data: albumData, error: albumError } = await supabase
    .from('albums')
    .select('*, artists(*)')
    .eq('slug', slug)
    .single()

  if (albumError || !albumData) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[400px] text-center px-4">
        <h2 className="text-2xl font-bold text-on-surface mb-2">앨범을 찾을 수 없습니다.</h2>
        <p className="text-on-surface-variant mb-6">존재하지 않거나 삭제된 앨범입니다.</p>
        <div className="flex items-center justify-center gap-4">
          <Link 
            href="/" 
            className="px-6 py-2 bg-primary text-black rounded-full font-bold hover:bg-primary/90 transition-colors"
          >
            홈으로 돌아가기
          </Link>
          {artistSlug && (
            <Link 
              href={`/artists/${artistSlug}`} 
              className="px-6 py-2 bg-surface-container-highest text-on-surface rounded-full font-bold hover:bg-surface-container-highest/80 transition-colors"
            >
              제작자 채널로 이동
            </Link>
          )}
        </div>
      </div>
    )
  }

  const album: Album = {
    ...albumData,
    artist: albumData.artists
  }

  // 3. 수록 트랙과 같은 채널의 다른 공개 앨범 로드
  const [{ data: tracksData }, { data: siblings }] = await Promise.all([
    supabase.from('tracks').select('*').eq('album_id', album.id).order('track_number'),
    supabase
      .from('albums')
      .select('id, slug, title, cover_url, release_date')
      .eq('artist_id', album.artist_id)
      .eq('status', 'published')
      .neq('id', album.id)
      .order('release_date', { ascending: false })
      .limit(10)
  ])

  const initialTracks: Track[] = (tracksData || []).map((t: any) => ({
    ...t,
    album: { ...album }
  }))
  const credits = albumCredits((tracksData || []).map((t: any) => ({ form: t })))

  return (
    <AlbumClient
      album={album}
      initialTracks={initialTracks}
      initialUserLikes={initialUserLikes}
      sharePath={album.status === 'published' ? `/albums/${album.slug}` : null}
      otherAlbums={(siblings || []).map((a: any) => ({
        id: a.id, slug: a.slug, title: a.title, coverUrl: a.cover_url, year: yearOf(a.release_date)
      }))}
      credits={{ ...credits, tools: album.generation_tool ? [album.generation_tool] : credits.tools }}
    />
  )
}
