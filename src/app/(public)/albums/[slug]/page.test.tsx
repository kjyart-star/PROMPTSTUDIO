import { beforeEach, describe, expect, it, vi } from 'vitest'

const ALBUM = '11111111-1111-4111-8111-111111111111'
let user: { id: string } | null
let tables: Record<string, any[]>

/** DB 규칙이 없다고 가정한 가짜 DB — 화면 코드가 스스로 거르는지 본다 */
const from = (table: string) => {
  let rows = tables[table] ?? []
  const q: any = {
    select: () => q,
    order: () => q,
    limit: () => q,
    eq: (k: string, v: unknown) => { rows = rows.filter((r) => r[k] === v); return q },
    neq: (k: string, v: unknown) => { rows = rows.filter((r) => r[k] !== v); return q },
    single: async () => ({ data: rows[0] ?? null, error: rows[0] ? null : { message: 'none' } }),
    then: (ok: any) => Promise.resolve({ data: rows, error: null }).then(ok),
  }
  return q
}
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user } }) }, from }) }))
vi.mock('@/lib/lite/data', () => ({ loadLikedIds: async () => [] }))
vi.mock('@/components/album/AlbumClient', () => ({ AlbumClient: () => null }))
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NOT_FOUND') } }))

import Page from './page'

const open = async (slug = ALBUM) => (await Page({ params: Promise.resolve({ slug }) }) as any).props
const song = (id: string, extra: any = {}) => ({
  id, playlist_id: ALBUM, title: id, audio_url: `${id}.mp3`, status: 'completed', is_published: true, trashed_at: null,
  created_at: '2026-12-25T00:00:00Z', form: { duration_sec: '201', play_count: 3, like_count: 2 }, ...extra,
})
const list = (id: string, extra: any = {}) => ({
  id, user_id: 'owner', title: id, is_published: true, description: '[album]{"text":"","channel_id":"c1"}', created_at: '2026-12-25T00:00:00Z', ...extra,
})

beforeEach(() => {
  user = null
  tables = {
    user_playlists: [list(ALBUM)],
    artists: [
      { id: 'c0', owner_user_id: 'owner', name: '옛 채널', slug: 'old', created_at: '2026-01-01' },
      { id: 'c1', owner_user_id: 'owner', name: '듀스X', slug: 'deux-x', created_at: '2026-02-01' },
    ],
    public_profiles: [{ id: 'owner', display_name: 'neo', handle: 'neo' }],
    song_history: [
      song('b', { created_at: '2026-12-25T02:00:00Z' }),
      song('a', { created_at: '2026-12-25T01:00:00Z' }),
      song('private', { is_published: false }),
      song('trashed', { trashed_at: '2026-12-25T03:00:00Z' }),
    ],
  }
})

describe('공개 앨범 페이지 데이터', () => {
  it('남에게는 비공개 곡·휴지통 곡을 넘기지 않는다', async () => {
    expect((await open()).initialTracks.map((t: any) => t.id)).toEqual(['a', 'b'])
    user = { id: 'someone' }
    expect((await open()).initialTracks.map((t: any) => t.id)).toEqual(['a', 'b'])
  })

  it('주인은 자기 비공개 곡도 본다', async () => {
    user = { id: 'owner' }
    expect((await open()).initialTracks.map((t: any) => t.id).sort()).toEqual(['a', 'b', 'private'])
  })

  it('비공개 앨범은 남에게 열리지 않고, 주인에게는 공유 주소 없이 열린다', async () => {
    tables.user_playlists = [list(ALBUM, { is_published: false })]
    await expect(open()).rejects.toThrow('NOT_FOUND')
    user = { id: 'owner' }
    expect((await open()).sharePath).toBeNull()
  })

  it('번호·길이·재생수·좋아요·종류·가수는 저장된 실제 값', async () => {
    const props = await open()
    expect(props.initialTracks[1]).toMatchObject({ track_number: 2, duration_sec: 201, play_count: 3, like_count: 2 })
    tables.song_history = [song('a', { lyrics: '가사', form: { lrc_by: 'user', lrc: [{ t: 0, text: '가' }, { t: 1, text: '사' }] } })]
    expect((await open()).initialTracks[0]).toMatchObject({ lyrics: '가사', lrc: [{ t: 0 }, { t: 1 }] })
    expect(props.album).toMatchObject({ release_type: 'lp', artist: { name: '듀스X', slug: 'deux-x' } })
    tables.user_playlists = [list(ALBUM, { description: '[playlist]모음' })]
    expect((await open()).album.release_type).toBe('playlist')
  })

  it('곡 순번(playlist_order)이 있으면 그 순서가 먼저다', async () => {
    tables.song_history = [song('a', { created_at: '2026-12-25T01:00:00Z' }), song('b', { created_at: '2026-12-25T02:00:00Z', playlist_order: 0 })]
    expect((await open()).initialTracks.map((t: any) => t.id)).toEqual(['b', 'a'])
  })

  it('다른 앨범은 같은 채널의 공개 앨범만(현재·비공개·폴더·플레이리스트·다른 채널 제외)', async () => {
    tables.user_playlists.push(
      list('same'),
      list('hidden', { is_published: false }),
      list('folder', { description: '[folder]{"text":"","channel_id":"c1"}' }),
      list('playlist', { description: '[playlist]{"text":"","channel_id":"c1"}' }),
      list('other-channel', { description: '[album]{"text":"","channel_id":"c0"}' })
    )
    expect((await open()).otherAlbums.map((a: any) => a.id)).toEqual(['same'])
  })

  it('정규 앨범(albums 테이블)도 같은 모양의 값을 넘긴다', async () => {
    const row = { id: 'r1', slug: 'first', title: '첫 앨범', artist_id: 'c1', status: 'published', release_type: 'ep', release_date: '2026-03-01', generation_tool: 'Suno', artists: { name: '듀스X', slug: 'deux-x' } }
    tables.albums = [row, { ...row, id: 'r2', slug: 'second', title: '둘째 앨범' }, { ...row, id: 'r3', slug: 'draft', status: 'draft' }]
    tables.tracks = [{ id: 't1', album_id: 'r1', track_number: 1, title: '곡', duration_sec: 200, lyricist: '홍길동' }]
    const props = await open('first')
    expect(props.album.artist.name).toBe('듀스X')
    expect(props.initialTracks).toHaveLength(1)
    expect(props.otherAlbums).toEqual([{ id: 'r2', slug: 'second', title: '둘째 앨범', coverUrl: undefined, year: 2026 }])
    expect(props.credits).toMatchObject({ tools: ['Suno'], lyricist: '홍길동' })
    expect(props.sharePath).toBe('/albums/first')
  })
})
