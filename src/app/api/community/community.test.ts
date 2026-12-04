import { describe, it, expect, vi, beforeEach } from 'vitest'
import { FakeDb } from '@/lib/community/fakeDb'

let db: FakeDb
let user: { id: string } | null
vi.mock('@/lib/community/db', () => ({ serviceDb: () => db }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { getUser: async () => ({ data: { user } }) } }) }))
let adminVerified = false
vi.mock('@/lib/auth/adminSecond', () => ({ hasAdminSecondFactor: async () => adminVerified }))

import { POST as createPost } from './posts/route'
import { PATCH as editPost, DELETE as deletePost } from './posts/[id]/route'
import { POST as like } from './posts/[id]/like/route'
import { POST as reportPost } from './posts/[id]/report/route'
import { POST as addComment } from './posts/[id]/comments/route'
import { DELETE as deleteComment } from './comments/[id]/route'
import { POST as reportComment } from './comments/[id]/report/route'
import { POST as view } from './posts/[id]/view/route'
import { GET as mySongs } from './my-songs/route'
import { GET as adminList, POST as adminAct } from './admin/route'
import { resetBuckets } from '@/lib/rateLimit'
import { _resetViewsForTest, _pendingForTest } from '@/lib/community/views'

const U1 = '11111111-1111-4111-8111-111111111111'
const U2 = '22222222-2222-4222-8222-222222222222'
const SONG = '33333333-3333-4333-8333-333333333333'
const SONG2 = '44444444-4444-4444-8444-444444444444'
const req = (b?: any, ip = '9.9.9.9') => new Request('https://x.test/api/community', { method: 'POST', body: b === undefined ? undefined : typeof b === 'string' ? b : JSON.stringify(b), headers: { 'x-forwarded-for': ip } })
const ctx = (id: string) => ({ params: Promise.resolve({ id }) })

function seed() {
  db = new FakeDb({
    profiles: [{ id: U1, is_admin: false, is_banned: false }, { id: U2, is_admin: false, is_banned: false }, { id: 'adm', is_admin: true, is_banned: false }, { id: 'ban', is_admin: false, is_banned: true }],
    song_history: [
      { id: SONG, user_id: U1, title: '내 곡', is_published: true, status: 'completed', trashed_at: null },
      { id: SONG2, user_id: U1, title: '비공개 곡', is_published: false, status: 'completed', trashed_at: null },
      { id: '55555555-5555-4555-8555-555555555555', user_id: U2, title: '남의 곡', is_published: true, status: 'completed', trashed_at: null },
    ],
  })
}
const OTHERS_SONG = '55555555-5555-4555-8555-555555555555'
beforeEach(() => { seed(); user = { id: U1 }; adminVerified = false; resetBuckets(); _resetViewsForTest(); process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://x.supabase.co'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'svc' })

const free = (o: any = {}) => ({ category: 'free', title: '안녕하세요', body: '첫 글이에요', ...o })
async function makePost(o: any = {}) { const r = await createPost(req(free(o))); return (await r.json()).id as string }

describe('인증·권한', () => {
  it('비로그인 쓰기는 전부 401', async () => {
    user = null
    const id = '66666666-6666-4666-8666-666666666666'
    expect((await createPost(req(free()))).status).toBe(401)
    expect((await editPost(req(free()), ctx(id))).status).toBe(401)
    expect((await deletePost(req(), ctx(id))).status).toBe(401)
    expect((await like(req(), ctx(id))).status).toBe(401)
    expect((await reportPost(req({}), ctx(id))).status).toBe(401)
    expect((await addComment(req({ body: '댓글' }), ctx(id))).status).toBe(401)
    expect((await deleteComment(req(), ctx(id))).status).toBe(401)
    expect((await reportComment(req({}), ctx(id))).status).toBe(401)
    expect((await mySongs()).status).toBe(401)
    expect((await adminAct(req({}))).status).toBe(401)
    expect(db.t('community_posts').length).toBe(0)
  })
  it('정지 계정은 글·댓글을 쓸 수 없다(403)', async () => {
    user = { id: 'ban' }
    expect((await createPost(req(free()))).status).toBe(403)
    expect((await addComment(req({ body: '댓글' }), ctx('66666666-6666-4666-8666-666666666666'))).status).toBe(403)
  })
  it('새 말머리 「질문」으로 글을 쓸 수 있다', async () => {
    expect((await createPost(req(free({ category: 'question' })))).status).toBe(201)
    expect(db.t('community_posts')[0].category).toBe('question')
  })
  it('타인 글 수정·삭제는 403, 본인은 수정되고 삭제는 소프트 삭제', async () => {
    const id = await makePost()
    user = { id: U2 }
    expect((await editPost(req(free({ title: '남이 고침' })), ctx(id))).status).toBe(403)
    expect((await deletePost(req(), ctx(id))).status).toBe(403)
    expect(db.t('community_posts')[0].title).toBe('안녕하세요')
    user = { id: U1 }
    expect((await editPost(req(free({ title: '내가 고침' })), ctx(id))).status).toBe(200)
    expect(db.t('community_posts')[0].title).toBe('내가 고침')
    expect((await deletePost(req(), ctx(id))).status).toBe(200)
    expect(db.t('community_posts')[0].status).toBe('deleted')
    expect(db.t('community_posts').length).toBe(1)
  })
  it('타인 댓글 삭제는 403', async () => {
    const id = await makePost()
    const c = await (await addComment(req({ body: '댓글이에요' }), ctx(id))).json()
    user = { id: U2 }
    expect((await deleteComment(req(), ctx(c.id))).status).toBe(403)
    user = { id: U1 }
    expect((await deleteComment(req(), ctx(c.id))).status).toBe(200)
  })
  it('공지는 인증을 마친 관리자만', async () => {
    expect((await createPost(req(free({ category: 'notice' })))).status).toBe(403)
    user = { id: 'adm' }
    expect((await createPost(req(free({ category: 'notice' })))).status).toBe(403) // 2차 인증 전
    adminVerified = true
    expect((await createPost(req(free({ category: 'notice' })))).status).toBe(201)
  })
  it('관리자 API 는 일반 사용자 403, 복구하면 신고 초기화', async () => {
    const id = await makePost()
    expect((await adminAct(req({ action: 'hide', type: 'post', id }))).status).toBe(403)
    user = { id: 'adm' }; adminVerified = true
    expect((await adminAct(req({ action: 'hide', type: 'post', id }))).status).toBe(200)
    expect(db.t('community_posts')[0].status).toBe('hidden')
    expect(((await (await adminList()).json()).posts).length).toBe(1)
    expect((await adminAct(req({ action: 'restore', type: 'post', id }))).status).toBe(200)
    expect(db.t('community_posts')[0].status).toBe('visible')
  })
})

describe('글쓰기 규칙', () => {
  it('제목·본문·말머리 검사', async () => {
    expect((await createPost(req(free({ title: '가' })))).status).toBe(400)
    expect((await createPost(req(free({ body: '  ' })))).status).toBe(400)
    expect((await createPost(req(free({ category: 'hack' })))).status).toBe(400)
    expect((await createPost(req('not json'))).status).toBe(400)
  })
  it('욕설·개인정보·외부 링크·맞스밍은 422', async () => {
    for (const body of ['씨발 뭐야', '연락처 010-1234-5678', 'a@b.com 으로 연락', '여기 https://spam.com 가세요', 'www.bad.co 구경', '맞스밍 하실 분 모집해요']) {
      resetBuckets()
      expect((await createPost(req(free({ body })))).status, body).toBe(422)
    }
    resetBuckets()
    expect((await createPost(req(free({ body: '내 곡 https://cookieplay.app/music/tracks/abc 들어 봐요' })))).status).toBe(201)
  })
  it('HTML 은 일반 텍스트로만 저장한다(제어문자 제거, 길이 제한)', async () => {
    await createPost(req(free({ body: '<script>alert(1)</script>\u0000끝' })))
    expect(db.t('community_posts')[0].body).toBe('<script>alert(1)</script>끝')
    resetBuckets()
    await createPost(req(free({ title: '긴 본문', body: Array.from({ length: 1500 }, (_, i) => `단어${i}`).join(' ') })))
    expect(db.t('community_posts')[1].body.length).toBe(5000)
  })
  it('글 작성 속도 제한(1분 3개) · 같은 글 중복 거절', async () => {
    expect((await createPost(req(free({ title: '글 하나' })))).status).toBe(201)
    resetBuckets()
    expect((await createPost(req(free({ title: '글 하나' })))).status).toBe(409)
    resetBuckets()
    expect((await createPost(req(free({ title: '글 둘' })))).status).toBe(201)
    expect((await createPost(req(free({ title: '글 셋' })))).status).toBe(201)
    expect((await createPost(req(free({ title: '글 넷' })))).status).toBe(201)
    expect((await createPost(req(free({ title: '글 다섯' })))).status).toBe(429)
  })
  it('하루 10개 제한', async () => {
    for (let i = 0; i < 10; i++) { resetBuckets(); expect((await createPost(req(free({ title: `글 ${i}번`, body: `내용 ${i}` })))).status).toBe(201) }
    resetBuckets()
    expect((await createPost(req(free({ title: '열한 번째', body: '내용 11' })))).status).toBe(429)
  })
})

describe('곡 홍보 규칙', () => {
  const promo = (o: any = {}) => free({ category: 'promo', songId: SONG, wantsFeedback: true, ...o })
  it('내 공개 곡만: 남의 곡·비공개 곡·곡 없음 거절', async () => {
    expect((await createPost(req(promo({ songId: OTHERS_SONG })))).status).toBe(403)
    expect((await createPost(req(promo({ songId: SONG2 })))).status).toBe(403)
    expect((await createPost(req(promo({ songId: undefined })))).status).toBe(400)
    expect(db.t('community_posts').length).toBe(0)
  })
  it('정상 홍보는 곡·피드백 표시를 저장', async () => {
    expect((await createPost(req(promo()))).status).toBe(201)
    const p = db.t('community_posts')[0]
    expect(p.song_id).toBe(SONG); expect(p.wants_feedback).toBe(true)
  })
  it('계정당 24시간 1회, 같은 곡 7일 1회(삭제해도 우회 불가)', async () => {
    expect((await createPost(req(promo()))).status).toBe(201)
    resetBuckets()
    const second = await createPost(req(promo({ title: '다른 제목' })))
    expect(second.status).toBe(429)
    expect((await second.json()).error).toContain('24시간')
    db.t('community_posts')[0].status = 'deleted'
    resetBuckets()
    expect((await createPost(req(promo({ title: '삭제 후 다시' })))).status).toBe(429)
    // 24시간이 지나도 같은 곡은 7일 안에 다시 못 올린다
    db.t('community_posts')[0].created_at = new Date(Date.now() - 2 * 86_400_000).toISOString()
    resetBuckets()
    const again = await createPost(req(promo({ title: '이틀 뒤' })))
    expect(again.status).toBe(429)
    expect((await again.json()).error).toContain('7일')
    // 7일이 지나면 가능
    db.t('community_posts')[0].created_at = new Date(Date.now() - 8 * 86_400_000).toISOString()
    resetBuckets()
    expect((await createPost(req(promo({ title: '8일 뒤' })))).status).toBe(201)
  })
  it('홍보 아닌 말머리는 곡·피드백 값을 무시', async () => {
    await createPost(req(free({ songId: SONG, wantsFeedback: true })))
    const p = db.t('community_posts')[0]
    expect(p.song_id).toBeNull(); expect(p.wants_feedback).toBe(false)
  })
  it('내 곡 목록은 본인 공개 곡만', async () => {
    const r = await (await mySongs()).json()
    expect(r.songs.map((s: any) => s.id)).toEqual([SONG])
  })
})

describe('댓글·좋아요·신고', () => {
  it('댓글 쓰기: 길이·필터·속도·중복·없는 글', async () => {
    const id = await makePost()
    expect((await addComment(req({ body: '' }), ctx(id))).status).toBe(400)
    expect((await addComment(req({ body: '010-1234-5678 연락' }), ctx(id))).status).toBe(422)
    expect((await addComment(req({ body: '좋은 곡이네요' }), ctx('77777777-7777-4777-8777-777777777777'))).status).toBe(404)
    resetBuckets()
    expect((await addComment(req({ body: '좋은 글이에요' }), ctx(id))).status).toBe(201)
    resetBuckets()
    expect((await addComment(req({ body: '좋은 글이에요' }), ctx(id))).status).toBe(409)
    resetBuckets()
    for (let i = 0; i < 5; i++) expect((await addComment(req({ body: `댓글 ${i}` }), ctx(id))).status).toBe(201)
    expect((await addComment(req({ body: '여섯 번째' }), ctx(id))).status).toBe(429)
    expect(db.t('community_posts')[0].comment_count).toBe(6)
  })
  it('좋아요는 토글, 숨김 글에는 불가', async () => {
    const id = await makePost()
    expect(await (await like(req(), ctx(id))).json()).toEqual({ liked: true, likeCount: 1 })
    expect(await (await like(req(), ctx(id))).json()).toEqual({ liked: false, likeCount: 0 })
    db.t('community_posts')[0].status = 'hidden'
    expect((await like(req(), ctx(id))).status).toBe(404)
  })
  it('신고: 내 글 불가, 같은 사람 중복은 1번만 세고, 서로 다른 3명이면 자동 숨김', async () => {
    const id = await makePost()
    expect((await reportPost(req({}), ctx(id))).status).toBe(400)
    const post = () => db.t('community_posts')[0]
    for (const u of ['a1', 'a2']) { user = { id: u }; db.t('profiles').push({ id: u, is_banned: false }); await reportPost(req({ reason: '광고' }), ctx(id)) }
    expect(post().status).toBe('visible')
    expect((await (await reportPost(req({}), ctx(id))).json()).already).toBe(true)
    expect(post().report_count).toBe(2)
    user = { id: 'a3' }; db.t('profiles').push({ id: 'a3', is_banned: false })
    const r = await (await reportPost(req({}), ctx(id))).json()
    expect(r.hidden).toBe(true)
    expect(post().status).toBe('hidden'); expect(post().hidden_reason).toBe('reports')
    user = { id: 'adm' }; adminVerified = true
    await adminAct(req({ action: 'restore', type: 'post', id }))
    expect(post().status).toBe('visible')
    expect(db.t('community_reports').length).toBe(0)
  })
  it('댓글 신고도 3명이면 숨김, 댓글 수가 줄지는 DB 트리거 몫', async () => {
    const id = await makePost()
    const c = await (await addComment(req({ body: '문제 댓글이에요' }), ctx(id))).json()
    for (const u of ['b1', 'b2', 'b3']) { user = { id: u }; db.t('profiles').push({ id: u, is_banned: false }); await reportComment(req({}), ctx(c.id)) }
    expect(db.t('community_comments')[0].status).toBe('hidden')
  })
})

describe('조회수', () => {
  it('같은 사람은 1시간에 한 번만, 요청마다 DB 를 쓰지 않고 묶어서 올린다', async () => {
    const id = '88888888-8888-4888-8888-888888888888'
    for (let i = 0; i < 5; i++) await view(req(), ctx(id))
    expect(_pendingForTest().get(id)).toBe(1)
    expect(db.rpcCalls.length).toBe(0)
    for (let i = 0; i < 25; i++) { user = { id: `v${i}` }; await view(req(undefined, `1.1.1.${i}`), ctx(id)) }
    expect(db.rpcCalls.length).toBe(1)
    expect(db.rpcCalls[0].fn).toBe('community_add_views')
    expect(db.rpcCalls[0].args.p_ids).toEqual([id])
  })
  it('잘못된 id 는 400', async () => { expect((await view(req(), ctx('x'))).status).toBe(400) })
})
