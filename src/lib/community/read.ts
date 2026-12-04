import { unstable_cache } from 'next/cache'
import { LIMITS, HOT_WEIGHTS, HOT_WINDOW_MS, CATEGORY_IDS, type SortId } from './constants'
import { serviceDb, type Db } from './db'

/** 서버 화면에서 쓰는 읽기 함수 모음(전부 서비스 키 경유, 보이는 글·댓글만). */
export interface SongRef { id: string; title: string; coverUrl: string | null; fileUrl: string }
export interface Author { id: string; name: string; handle: string | null; avatarUrl: string | null; isAdmin: boolean }
export interface PostItem {
  id: string
  category: string
  title: string
  author: Author
  createdAt: string
  likeCount: number
  commentCount: number
  viewCount: number
  wantsFeedback: boolean
  song: SongRef | null
}
export interface PostDetail extends PostItem {
  body: string
  status: string
  authorId: string
  /** 곡 홍보 글인데 곡이 비공개로 바뀌었거나 지워진 경우 */
  songGone: boolean
}
export interface CommentItem { id: string; body: string; createdAt: string; author: Author; status: string }

const POST_COLS = 'id, author_id, category, title, wants_feedback, song_id, like_count, comment_count, view_count, created_at'

/** PostgREST or() 문자열을 깨는 문자 제거 */
export function sanitizeSearch(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  const q = raw.normalize('NFC').replace(/[,()%_*\\"'`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40)
  return q.length >= LIMITS.searchMin ? q : ''
}

export async function loadAuthors(db: Db, ids: string[]): Promise<Map<string, Author>> {
  const map = new Map<string, Author>()
  const uniq = [...new Set(ids)].filter(Boolean)
  if (uniq.length === 0) return map
  const { data } = await db.from('public_profiles').select('id, display_name, handle, avatar_url, is_admin').in('id', uniq)
  for (const p of (data ?? []) as any[]) {
    map.set(p.id, { id: p.id, name: p.display_name || p.handle || '익명', handle: p.handle ?? null, avatarUrl: p.avatar_url ?? null, isAdmin: !!p.is_admin })
  }
  return map
}
const unknownAuthor = (id: string): Author => ({ id, name: '탈퇴한 사용자', handle: null, avatarUrl: null, isAdmin: false })

/** 지금도 공개 중인 곡만 */
export async function loadSongs(db: Db, ids: string[]): Promise<Map<string, SongRef>> {
  const map = new Map<string, SongRef>()
  const uniq = [...new Set(ids)].filter(Boolean)
  if (uniq.length === 0) return map
  const { data } = await db.from('song_history').select('id, title, image_url, audio_url')
    .in('id', uniq).eq('is_published', true).eq('status', 'completed').is('trashed_at', null)
  for (const s of (data ?? []) as any[]) map.set(s.id, { id: s.id, title: s.title || '제목 없음', coverUrl: s.image_url || null, fileUrl: s.audio_url || '' })
  return map
}

async function toItems(db: Db, rows: any[]): Promise<PostItem[]> {
  const [authors, songs] = await Promise.all([
    loadAuthors(db, rows.map((r) => r.author_id)),
    loadSongs(db, rows.map((r) => r.song_id).filter(Boolean)),
  ])
  return rows.map((r) => ({
    id: r.id, category: r.category, title: r.title,
    author: authors.get(r.author_id) ?? unknownAuthor(r.author_id),
    createdAt: r.created_at, likeCount: r.like_count ?? 0, commentCount: r.comment_count ?? 0, viewCount: r.view_count ?? 0,
    wantsFeedback: !!r.wants_feedback,
    song: r.song_id ? songs.get(r.song_id) ?? null : null,
  }))
}

export interface ListParams { category?: string; sort?: string; q?: string; page?: number }
export interface ListResult { notices: PostItem[]; posts: PostItem[]; page: number; hasNext: boolean; category: string; sort: SortId; q: string }

export async function listPosts(db: Db, params: ListParams): Promise<ListResult> {
  const category = params.category && CATEGORY_IDS.includes(params.category) ? params.category : 'all'
  const sort: SortId = params.sort === 'hot' || params.sort === 'comments' ? params.sort : 'new'
  const q = sanitizeSearch(params.q)
  const page = Math.max(1, Math.min(500, Math.floor(Number(params.page) || 1)))

  let noticeRows: any[] = []
  if (category === 'all' && page === 1 && !q) {
    const r = await db.from('community_posts').select(POST_COLS).eq('status', 'visible').eq('category', 'notice').order('created_at', { ascending: false }).limit(3)
    noticeRows = r.data ?? []
  }

  let query = db.from('community_posts').select(POST_COLS).eq('status', 'visible')
  if (category !== 'all') query = query.eq('category', category)
  else if (!q) query = query.neq('category', 'notice')
  if (q) query = query.or(`title.ilike.%${q}%,body.ilike.%${q}%`)
  if (sort === 'hot') query = query.order('like_count', { ascending: false }).order('comment_count', { ascending: false }).order('view_count', { ascending: false })
  else if (sort === 'comments') query = query.order('comment_count', { ascending: false })
  query = query.order('created_at', { ascending: false })
  const from = (page - 1) * LIMITS.pageSize
  const { data } = await query.range(from, from + LIMITS.pageSize)
  const rows = (data ?? []) as any[]
  const hasNext = rows.length > LIMITS.pageSize
  const [notices, posts] = await Promise.all([toItems(db, noticeRows), toItems(db, rows.slice(0, LIMITS.pageSize))])
  return { notices, posts, page, hasNext, category, sort, q }
}

export async function getPostDetail(db: Db, id: string, viewer: { id: string; isAdmin: boolean } | null): Promise<(PostDetail & { liked: boolean; canSeeHidden: boolean }) | null> {
  const { data: r } = await db.from('community_posts').select(POST_COLS + ', body, status').eq('id', id).maybeSingle()
  if (!r || r.status === 'deleted') return null
  const mine = !!viewer && viewer.id === r.author_id
  if (r.status === 'hidden' && !mine && !viewer?.isAdmin) return null
  const [item] = await toItems(db, [r])
  let liked = false
  if (viewer) {
    const l = await db.from('community_post_likes').select('post_id').eq('post_id', id).eq('user_id', viewer.id).maybeSingle()
    liked = !!l.data
  }
  return { ...item, body: r.body, status: r.status, authorId: r.author_id, songGone: !!r.song_id && !item.song, liked, canSeeHidden: r.status === 'hidden' }
}

export async function listComments(db: Db, postId: string): Promise<CommentItem[]> {
  const { data } = await db.from('community_comments').select('id, author_id, body, status, created_at')
    .eq('post_id', postId).eq('status', 'visible').order('created_at', { ascending: true }).limit(300)
  const rows = (data ?? []) as any[]
  const authors = await loadAuthors(db, rows.map((r) => r.author_id))
  return rows.map((r) => ({ id: r.id, body: r.body, status: r.status, createdAt: r.created_at, author: authors.get(r.author_id) ?? unknownAuthor(r.author_id) }))
}

export interface HotItem { id: string; title: string; commentCount: number; likeCount: number }
export function hotScore(r: { like_count?: number; comment_count?: number; view_count?: number }) {
  return (r.like_count ?? 0) * HOT_WEIGHTS.like + (r.comment_count ?? 0) * HOT_WEIGHTS.comment + (r.view_count ?? 0) * HOT_WEIGHTS.view
}

/** 지금 인기 5개 — 최근 7일 글의 좋아요·댓글·조회 가중 점수, 5분 캐시. 점수가 0 이면 올리지 않는다. */
export async function computeHot(db: Db, now = Date.now()): Promise<HotItem[]> {
  const { data } = await db.from('community_posts').select('id, title, like_count, comment_count, view_count')
    .eq('status', 'visible').neq('category', 'notice').gte('created_at', new Date(now - HOT_WINDOW_MS).toISOString()).limit(300)
  return ((data ?? []) as any[])
    .map((r) => ({ r, s: hotScore(r) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, 5)
    .map(({ r }) => ({ id: r.id, title: r.title, commentCount: r.comment_count ?? 0, likeCount: r.like_count ?? 0 }))
}
export const getHotPosts = unstable_cache(async (): Promise<HotItem[]> => {
  const db = serviceDb()
  return db ? computeHot(db).catch(() => []) : []
}, ['community-hot-v1'], { revalidate: 300 })

/** 말머리별 보이는 글 수(전체 포함) — 1분 캐시. */
export async function computeCategoryCounts(db: Db): Promise<Record<string, number>> {
  const { data } = await db.from('community_posts').select('category').eq('status', 'visible').limit(5000)
  const out: Record<string, number> = { all: 0 }
  for (const r of (data ?? []) as any[]) { out[r.category] = (out[r.category] ?? 0) + 1; out.all += 1 }
  return out
}
export const getCategoryCounts = unstable_cache(async (): Promise<Record<string, number>> => {
  const db = serviceDb()
  return db ? computeCategoryCounts(db).catch(() => ({})) : {}
}, ['community-counts-v1'], { revalidate: 60 })

export interface MyActivity { posts: PostItem[]; comments: { id: string; body: string; createdAt: string; postId: string; postTitle: string }[]; liked: PostItem[] }
export async function loadMyActivity(db: Db, userId: string): Promise<MyActivity> {
  const [pr, cr, lr] = await Promise.all([
    db.from('community_posts').select(POST_COLS).eq('author_id', userId).neq('status', 'deleted').order('created_at', { ascending: false }).limit(50),
    db.from('community_comments').select('id, post_id, body, created_at').eq('author_id', userId).eq('status', 'visible').order('created_at', { ascending: false }).limit(50),
    db.from('community_post_likes').select('post_id').eq('user_id', userId).order('created_at', { ascending: false }).limit(50),
  ])
  const commentRows = (cr.data ?? []) as any[]
  const likedIds = ((lr.data ?? []) as any[]).map((r) => r.post_id)
  const extraIds = [...new Set([...commentRows.map((c) => c.post_id), ...likedIds])]
  const { data: extra } = extraIds.length
    ? await db.from('community_posts').select(POST_COLS).in('id', extraIds).eq('status', 'visible')
    : { data: [] as any[] }
  const extraRows = (extra ?? []) as any[]
  const titleOf = new Map(extraRows.map((r) => [r.id, r.title as string]))
  const [posts, liked] = await Promise.all([
    toItems(db, (pr.data ?? []) as any[]),
    toItems(db, likedIds.map((id) => extraRows.find((r) => r.id === id)).filter(Boolean)),
  ])
  return {
    posts,
    liked,
    comments: commentRows.filter((c) => titleOf.has(c.post_id)).map((c) => ({ id: c.id, body: c.body, createdAt: c.created_at, postId: c.post_id, postTitle: titleOf.get(c.post_id)! })),
  }
}
