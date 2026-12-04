// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, cleanup, fireEvent, waitFor } from '@testing-library/react'

const push = vi.fn(); const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh, back: vi.fn() }) }))
vi.mock('next/form', () => ({ default: ({ children, action, ...r }: any) => <form action={action} {...r}>{children}</form> }))
vi.mock('@/stores/playerStore', () => ({ usePlayerStore: () => ({ currentTrack: null, isPlaying: false, playTrack: vi.fn(), togglePlay: vi.fn(), setNowPlayingOpen: vi.fn() }) }))
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({ storage: { from: () => ({ createSignedUrl: async () => ({ data: { signedUrl: 'x' }, error: null }) }) } }) }))
import { CategoryTabs, SortAndSearch, PostTable, EmptyState, Sidebar, HotCard } from './CommunityParts'
import { PostForm } from './PostForm'
import { PostDetailClient } from './PostDetailClient'

const author = { id: 'u1', name: '작성자', handle: 'w', avatarUrl: null, isAdmin: false }
const item = (o: any = {}) => ({ id: 'p1', category: 'free', title: '첫 글', author, createdAt: new Date().toISOString(), likeCount: 2, commentCount: 3, viewCount: 9, wantsFeedback: false, song: null, ...o })

const fetchMock = vi.fn()
beforeEach(() => { fetchMock.mockReset(); push.mockClear(); refresh.mockClear(); vi.stubGlobal('fetch', fetchMock); vi.stubGlobal('confirm', () => true); window.confirm = () => true })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('목록 화면 부품', () => {
  it('말머리 탭: 전체·소식·질문·수다·내 곡 들어봐요·만드는 법, 현재 선택 표시, 개수', () => {
    const { getByLabelText } = render(<CategoryTabs query={{ category: 'promo' }} counts={{ all: 9, promo: 4 }} />)
    const links = Array.from(getByLabelText('말머리').querySelectorAll('a'))
    expect(links.map((a) => a.textContent)).toEqual(['전체9', '소식', '질문', '수다', '내 곡 들어봐요4', '만드는 법'])
    expect(links.find((a) => a.getAttribute('aria-current'))?.textContent).toBe('내 곡 들어봐요4')
    expect(links[4].getAttribute('href')).toBe('/community?category=promo')
    expect(getByLabelText('말머리').innerHTML).not.toMatch(/rounded-full/)
  })
  it('정렬·검색(2자 이상 입력칸)', () => {
    const { getByLabelText, getByRole } = render(<SortAndSearch query={{ sort: 'hot', category: 'tips' }} />)
    expect(Array.from(getByLabelText('정렬').querySelectorAll('a')).map((a) => a.textContent)).toEqual(['새 글', '반응 좋은', '이야기 많은'])
    const input = getByRole('search').querySelector('input[name="q"]') as HTMLInputElement
    expect(input.minLength).toBe(2)
    expect(getByRole('search').querySelector('input[name="category"]')?.getAttribute('value')).toBe('tips')
  })
  it('목록 표: 공지 위·곡 홍보 커버·댓글 수·피드백 표시·가로 스크롤 클래스 없음', () => {
    const { container, getByText } = render(<PostTable notices={[item({ id: 'n', category: 'notice', title: '공지글' })]} posts={[item({ id: 'p', category: 'promo', title: '내 곡', commentCount: 4, wantsFeedback: true, song: { id: 's', title: '곡', coverUrl: 'https://c/x.jpg', fileUrl: '' } })]} />)
    const titles = Array.from(container.querySelectorAll('li a')).map((a) => a.textContent)
    expect(titles).toEqual(['공지글', '내 곡'])
    expect(container.querySelector('img')?.getAttribute('src')).toBe('https://c/x.jpg')
    expect(getByText('[4]')).toBeTruthy()
    expect(getByText('피드백 원해요')).toBeTruthy()
    expect(container.innerHTML).not.toMatch(/overflow-x-auto|overflow-x-scroll/)
  })
  it('빈 상태는 첫 글 쓰기를 안내', () => {
    const { getByText } = render(<EmptyState filtered={false} writeHref="/community/write" />)
    expect(getByText('아직 글이 없어요')).toBeTruthy()
    expect(getByText('첫 글 쓰기').getAttribute('href')).toBe('/community/write')
  })
  it('오른쪽 열: 글쓰기·처음 오셨나요·약속, 인기 데이터 없으면 카드 숨김, 로그인 시 내 활동', () => {
    const { getByLabelText, queryByLabelText, getByText, rerender } = render(<Sidebar writeHref="/community/write" signedIn={false} hot={[]} />)
    expect(getByText('글쓰기')).toBeTruthy()
    expect(getByLabelText('처음 오셨나요')).toBeTruthy()
    expect(getByLabelText('함께 지키는 약속').textContent).toContain('24시간에 1번')
    expect(queryByLabelText('요즘 많이 본 글')).toBeNull()
    expect(queryByLabelText('내 활동')).toBeNull()
    rerender(<Sidebar writeHref="/community/write" signedIn hot={[{ id: 'h', title: '인기 글', commentCount: 2, likeCount: 1 }]} />)
    expect(getByText('내 활동').getAttribute('href')).toBe('/community/me')
    expect(getByLabelText('요즘 많이 본 글').querySelectorAll('li').length).toBe(1)
  })
  it('HotCard 빈 배열이면 렌더 없음', () => { expect(render(<HotCard items={[]} />).container.innerHTML).toBe('') })
})

describe('글쓰기 폼', () => {
  it('곡 홍보를 고르면 내 공개 곡 목록을 불러와 붙이고 전송한다', async () => {
    fetchMock.mockImplementation(async (url: string, init?: any) => {
      if (String(url).endsWith('/my-songs')) return { ok: true, json: async () => ({ songs: [{ id: 's1', title: '내 첫 곡', coverUrl: null }] }) }
      return { ok: true, json: async () => ({ id: 'newpost' }) }
    })
    const { getByText, getByPlaceholderText, findByText, getByLabelText } = render(<PostForm />)
    fireEvent.click(getByText('내 곡 들어봐요'))
    fireEvent.click(await findByText('내 첫 곡'))
    fireEvent.click(getByLabelText('피드백 원해요'))
    fireEvent.change(getByPlaceholderText('제목을 입력하세요'), { target: { value: '신곡 들어 주세요' } })
    fireEvent.change(getByPlaceholderText(/내용을 입력하세요/), { target: { value: '시티팝이에요' } })
    fireEvent.click(getByText('올리기'))
    await waitFor(() => expect(push).toHaveBeenCalledWith('/community/newpost'))
    const call = fetchMock.mock.calls.find((c) => c[1]?.method === 'POST')!
    expect(call[0]).toContain('/api/community/posts')
    expect(JSON.parse(call[1].body)).toMatchObject({ category: 'promo', songId: 's1', wantsFeedback: true, title: '신곡 들어 주세요' })
  })
  it('소식 말머리는 일반 글쓰기에 없다 · 서버 거절 사유를 그대로 보여 준다', async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({ error: '「내 곡 들어봐요」는 24시간에 1번만 올릴 수 있어요.' }) })
    const { queryByText, getByText, getByPlaceholderText, findByRole } = render(<PostForm />)
    expect(queryByText('소식')).toBeNull()
    fireEvent.change(getByPlaceholderText('제목을 입력하세요'), { target: { value: '제목이에요' } })
    fireEvent.change(getByPlaceholderText(/내용을 입력하세요/), { target: { value: '내용' } })
    fireEvent.click(getByText('올리기'))
    expect((await findByRole('alert')).textContent).toContain('24시간에 1번')
    expect(push).not.toHaveBeenCalled()
  })
  it('공개 곡이 없으면 안내', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ songs: [] }) })
    const { getByText, findByText } = render(<PostForm />)
    fireEvent.click(getByText('내 곡 들어봐요'))
    expect(await findByText(/공개된 내 곡이 없어요/)).toBeTruthy()
  })
})

describe('글 상세', () => {
  const post = (o: any = {}) => ({ ...item({ id: 'p1', title: '상세 글' }), body: '<b>굵게</b>\n본문', status: 'visible', authorId: 'u1', songGone: false, ...o })
  const comments = [{ id: 'c1', body: '좋아요', createdAt: new Date().toISOString(), author: { ...author, id: 'u2', name: '댓글러' }, status: 'visible' }]

  it('본문은 일반 텍스트로만 그려진다(HTML 해석 없음)', () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({}) })
    const { container } = render(<PostDetailClient post={post()} comments={[]} viewer={null} liked={false} />)
    expect(container.querySelector('b')).toBeNull()
    expect(container.textContent).toContain('<b>굵게</b>')
  })
  it('열릴 때 조회 1회 요청', () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({}) })
    render(<PostDetailClient post={post()} comments={[]} viewer={null} liked={false} />)
    expect(fetchMock.mock.calls[0][0]).toContain('/api/community/posts/p1/view')
  })
  it('비로그인은 좋아요에서 로그인 안내, 댓글 입력은 막힌다', () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({}) })
    const { getByText, getByLabelText } = render(<PostDetailClient post={post()} comments={comments} viewer={null} liked={false} />)
    fireEvent.click(getByText(/좋아요 2/))
    expect(getByText(/로그인하면 쓸 수 있어요/)).toBeTruthy()
    expect((getByLabelText('댓글 쓰기') as HTMLTextAreaElement).disabled).toBe(true)
  })
  it('남의 글엔 신고, 내 글엔 수정·삭제가 보인다', () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({}) })
    const other = render(<PostDetailClient post={post()} comments={[]} viewer={{ id: 'u9' }} liked={false} />)
    expect(other.queryByText('신고')).toBeTruthy(); expect(other.queryByText('수정')).toBeNull()
    cleanup()
    const own = render(<PostDetailClient post={post()} comments={[]} viewer={{ id: 'u1' }} liked={false} />)
    expect(own.queryByText('신고')).toBeNull(); expect(own.getByText('수정').getAttribute('href')).toBe('/community/write?edit=p1'); expect(own.getByText('삭제')).toBeTruthy()
  })
  it('좋아요 토글 결과를 반영하고, 신고는 서버 응답 문구를 보여 준다', async () => {
    fetchMock.mockImplementation(async (url: string) => String(url).endsWith('/like') ? { ok: true, json: async () => ({ liked: true, likeCount: 3 }) } : { ok: true, json: async () => ({ reported: true, hidden: false }) })
    const { getByText, getAllByText, findByText } = render(<PostDetailClient post={post()} comments={comments} viewer={{ id: 'u9' }} liked={false} />)
    fireEvent.click(getByText(/좋아요 2/))
    expect(await findByText(/좋아요 3/)).toBeTruthy()
    fireEvent.click(getAllByText('신고')[0])
    expect(await findByText(/신고를 접수했어요/)).toBeTruthy()
  })
  it('곡 홍보 글은 커버·재생·곡 상세 링크를 보여 준다', () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({}) })
    const { getByText, container } = render(<PostDetailClient post={post({ category: 'promo', song: { id: 's1', title: '내 곡', coverUrl: 'https://c/x.jpg', fileUrl: 'https://a/x.mp3' } })} comments={[]} viewer={null} liked={false} />)
    expect(container.querySelector('img')?.getAttribute('src')).toBe('https://c/x.jpg')
    expect(getByText('재생')).toBeTruthy()
    expect(getByText('곡 상세 보기').getAttribute('href')).toBe('/tracks/s1')
  })
})
