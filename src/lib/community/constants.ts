/** 커뮤니티 공통 상수 — 말머리·한도·자동 규칙 숫자를 한곳에 둔다(화면 문구와 서버 검사가 같은 값을 쓴다). */
export const CATEGORIES = [
  { id: 'notice', label: '소식', writable: false },
  { id: 'question', label: '질문', writable: true },
  { id: 'free', label: '수다', writable: true },
  { id: 'promo', label: '내 곡 들어봐요', writable: true },
  { id: 'tips', label: '만드는 법', writable: true },
] as const
export type CategoryId = (typeof CATEGORIES)[number]['id']
export const CATEGORY_IDS: readonly string[] = CATEGORIES.map((c) => c.id)
export const categoryLabel = (id: string) => CATEGORIES.find((c) => c.id === id)?.label ?? '수다'

export const SORTS = [
  { id: 'new', label: '새 글' },
  { id: 'hot', label: '반응 좋은' },
  { id: 'comments', label: '이야기 많은' },
] as const
export type SortId = (typeof SORTS)[number]['id']

export const LIMITS = {
  titleMin: 2,
  titleMax: 80,
  bodyMax: 5000,
  commentMax: 1000,
  searchMin: 2,
  pageSize: 20,
  /** 신고가 서로 다른 사람 N명 이상 쌓이면 자동 숨김 */
  reportHideAt: 3,
  /** 곡 홍보: 계정당 24시간 1회, 같은 곡은 7일 1회 */
  promoPerAccountMs: 24 * 3_600_000,
  promoPerSongMs: 7 * 86_400_000,
  /** 작성 속도: 글 — 1분에 3개·하루 10개, 댓글 — 1분에 5개·하루 100개 */
  postPerMinute: 3,
  postPerDay: 10,
  commentPerMinute: 5,
  commentPerDay: 100,
  /** 같은 사람이 같은 글을 1시간에 한 번만 조회로 센다 */
  viewDedupeMs: 3_600_000,
} as const

export const HOT_WINDOW_MS = 7 * 86_400_000
export const HOT_WEIGHTS = { like: 3, comment: 2, view: 0.2 } as const

export const RULES = [
  '「내 곡 들어봐요」에는 내가 올린 공개 곡만 붙일 수 있고, 계정마다 24시간에 1번, 같은 곡은 7일에 1번까지예요.',
  '서로 재생 수를 올려 주자는 모집은 받지 않아요.',
  '욕설과 도배, 광고 링크는 올릴 수 없어요.',
  '전화번호·이메일·집 주소 같은 개인정보는 적지 말아 주세요.',
  '여러 사람이 신고한 글은 자동으로 가려져요.',
] as const

export const FIRST_TIME_FAQ = [
  { q: '누가 쓸 수 있나요?', a: '로그인한 사람은 누구나 글과 댓글을 쓸 수 있어요. 보는 건 로그인 없이도 돼요.' },
  { q: '내 곡은 어떻게 알리나요?', a: '글쓰기에서 「내 곡 들어봐요」를 고르고 내 공개 곡을 붙이세요. 「피드백 원해요」를 켜면 들어 본 사람이 의견을 남겨 줘요.' },
  { q: '곡이 목록에 안 보여요.', a: '공개로 올린 곡만 붙일 수 있어요. 내 채널의 음원 관리에서 곡을 공개로 바꿔 주세요.' },
  { q: '글을 고치거나 지우고 싶어요.', a: '내 글 화면에서 수정·삭제할 수 있어요. 「내 활동」에서 내가 쓴 글과 댓글을 한눈에 볼 수 있어요.' },
] as const
