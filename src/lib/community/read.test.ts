import { describe, it, expect, vi } from 'vitest'
vi.mock('next/cache', () => ({ unstable_cache: (fn: any) => fn }))
import { FakeDb } from './fakeDb'
import { listPosts, computeCategoryCounts, computeHot, getPostDetail, listComments } from './read'

const NOW = Date.parse('2026-12-04T12:00:00Z')
const iso = (msAgo: number) => new Date(NOW - msAgo).toISOString()
const post = (o: any) => ({ id: o.id, author_id: 'u1', category: 'free', title: '제목', body: '본문', status: 'visible', like_count: 0, comment_count: 0, view_count: 0, wants_feedback: false, song_id: null, created_at: iso(1000), ...o })
const mk = () => new FakeDb({
  public_profiles: [{ id: 'u1', display_name: '작성자', handle: 'w', is_admin: false }],
  song_history: [{ id: 's1', title: '곡', image_url: 'https://c/x.jpg', audio_url: 'a', is_published: true, status: 'completed', trashed_at: null }],
  community_posts: [
    post({ id: 'n1', category: 'notice', title: '공지 하나' }),
    post({ id: 'p1', title: '재즈 질문', body: '재즈 코드', created_at: iso(5000), like_count: 5 }),
    post({ id: 'p2', title: '시티팝 홍보', category: 'promo', song_id: 's1', wants_feedback: true, comment_count: 7, created_at: iso(4000) }),
    post({ id: 'p3', title: '숨김 글', status: 'hidden' }),
    post({ id: 'p4', title: '삭제 글', status: 'deleted' }),
    post({ id: 'p5', title: '오래된 인기글', like_count: 100, created_at: iso(10 * 86_400_000) }),
  ],
})

describe('listPosts', () => {
  it('전체: 공지는 상단 고정, 숨김·삭제 글은 제외, 최신순', async () => {
    const r = await listPosts(mk() as any, {})
    expect(r.notices.map((p) => p.id)).toEqual(['n1'])
    expect(r.posts.map((p) => p.id)).toEqual(['p2', 'p1', 'p5'])
  })
  it('말머리 필터·곡 홍보 정보', async () => {
    const r = await listPosts(mk() as any, { category: 'promo' })
    expect(r.posts).toHaveLength(1)
    expect(r.posts[0]).toMatchObject({ wantsFeedback: true, commentCount: 7, song: { id: 's1', coverUrl: 'https://c/x.jpg' } })
    expect(r.notices).toHaveLength(0)
  })
  it('검색은 제목+내용, 2자 미만은 무시', async () => {
    expect((await listPosts(mk() as any, { q: '코드' })).posts.map((p) => p.id)).toEqual(['p1'])
    expect((await listPosts(mk() as any, { q: '시티' })).posts.map((p) => p.id)).toEqual(['p2'])
    expect((await listPosts(mk() as any, { q: '재' })).posts.length).toBe(3)
  })
  it('댓글 많은 순·인기순 정렬', async () => {
    expect((await listPosts(mk() as any, { sort: 'comments' })).posts[0].id).toBe('p2')
    expect((await listPosts(mk() as any, { sort: 'hot' })).posts[0].id).toBe('p5')
  })
  it('쪽 나누기: 21번째 글이 있으면 다음 쪽 있음', async () => {
    const rows = Array.from({ length: 25 }, (_, i) => post({ id: `x${i}`, title: `글 ${i}`, created_at: iso(i * 1000) }))
    const db = new FakeDb({ community_posts: rows, public_profiles: [] })
    const r1 = await listPosts(db as any, { page: 1 })
    expect(r1.posts.length).toBe(20); expect(r1.hasNext).toBe(true)
    const r2 = await listPosts(db as any, { page: 2 })
    expect(r2.posts.length).toBe(5); expect(r2.hasNext).toBe(false)
  })
})

describe('지금 인기', () => {
  it('최근 7일 글만, 좋아요·댓글·조회 가중, 점수 0 은 제외, 5개까지', async () => {
    const rows = [
      post({ id: 'a', like_count: 1, created_at: iso(1000) }),                       // 3
      post({ id: 'b', comment_count: 3, created_at: iso(1000) }),                    // 6
      post({ id: 'c', view_count: 100, created_at: iso(1000) }),                     // 20
      post({ id: 'd', like_count: 50, created_at: iso(9 * 86_400_000) }),            // 기간 밖
      post({ id: 'e', created_at: iso(1000) }),                                      // 0
      post({ id: 'n', category: 'notice', like_count: 99, created_at: iso(1000) }),  // 공지 제외
      ...['f', 'g', 'h', 'i'].map((id) => post({ id, like_count: 1, created_at: iso(1000) })),
    ]
    const hot = await computeHot(new FakeDb({ community_posts: rows }) as any, NOW)
    expect(hot.map((h) => h.id).slice(0, 2)).toEqual(['c', 'b'])
    expect(hot.length).toBe(5)
    expect(hot.some((h) => ['d', 'e', 'n'].includes(h.id))).toBe(false)
  })
})

describe('글 상세 접근', () => {
  it('숨김 글은 작성자·관리자만, 삭제 글은 아무도 못 본다', async () => {
    const db = mk() as any
    expect(await getPostDetail(db, 'p3', null)).toBeNull()
    expect(await getPostDetail(db, 'p3', { id: 'other', isAdmin: false })).toBeNull()
    expect((await getPostDetail(db, 'p3', { id: 'u1', isAdmin: false }))?.canSeeHidden).toBe(true)
    expect((await getPostDetail(db, 'p3', { id: 'x', isAdmin: true }))?.canSeeHidden).toBe(true)
    expect(await getPostDetail(db, 'p4', { id: 'u1', isAdmin: true })).toBeNull()
  })
  it('곡이 비공개로 바뀌면 songGone, 댓글은 보이는 것만', async () => {
    const db = mk() as any
    db.t('song_history')[0].is_published = false
    expect((await getPostDetail(db, 'p2', null))?.songGone).toBe(true)
    db.t('community_comments').push({ id: 'c1', post_id: 'p1', author_id: 'u1', body: 'a', status: 'visible', created_at: iso(10) }, { id: 'c2', post_id: 'p1', author_id: 'u1', body: 'b', status: 'hidden', created_at: iso(5) })
    expect((await listComments(db, 'p1')).map((c) => c.id)).toEqual(['c1'])
  })
})

describe('말머리별 개수', () => {
  it('보이는 글만 말머리별·전체로 센다(숨김·삭제 제외)', async () => {
    expect(await computeCategoryCounts(mk() as any)).toEqual({ all: 4, notice: 1, free: 2, promo: 1 })
  })
})
