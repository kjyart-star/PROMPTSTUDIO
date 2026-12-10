/**
 * 용도별 소개 페이지(/make/[slug]) 15개의 문구·연결 대상 — 이 파일 하나가 정본이다.
 * 페이지 컴포넌트는 하나(src/app/(make)/make/[slug]/page.tsx)이고 여기 데이터만 읽는다.
 *
 * 규칙: 수치·후기·이용자 수를 적지 않는다. 크레딧 값은 여기 적지 않고 공개 단가 API(fetchSuitePrices)에서 읽는다.
 * 이용 범위(상업 이용 등)는 단정하지 않고 이용약관 안내로 보낸다.
 */
import type { CreditAction } from '@/lib/credits/suite'

export const MAKE_ORIGIN = 'https://cookieplay.app/music'

/** 스튜디오 쪽 연결 대상. 곡 늘리기·스타일 바꾸기 같은 기능이 생기면 여기만 바꾼다. */
export interface StudioTarget {
  /** `/studio?tab=` 값(studioTabs.ts 의 STUDIO_TABS) */
  tab: 'easy' | 'studio' | 'suno' | 'library' | 'cover' | 'mastering' | 'cinema' | 'upload'
  /** true 면 입력한 글을 `style` 쿼리로 넘긴다(스튜디오 음악 프롬프트 탭이 받는 기존 방식). false 면 탭만 연다. */
  prefill: boolean
}

export const STUDIO_TARGETS: Record<string, StudioTarget> = {
  'make-song': { tab: 'studio', prefill: true },
  'lyrics-to-song': { tab: 'studio', prefill: true },
  'free-ai-music': { tab: 'studio', prefill: true },
  'piano-music': { tab: 'studio', prefill: true },
  lofi: { tab: 'studio', prefill: true },
  'background-music': { tab: 'studio', prefill: true },
  instrumental: { tab: 'studio', prefill: true },
  'ost-soundtrack': { tab: 'studio', prefill: true },
  'kpop-lyrics': { tab: 'studio', prefill: true },
  'worship-ccm': { tab: 'studio', prefill: true },
  'lyrics-generator': { tab: 'studio', prefill: true },
  'vocal-remover': { tab: 'library', prefill: false },
  'extend-song': { tab: 'studio', prefill: true },
  'remix-style': { tab: 'cover', prefill: false },
  'lyric-video': { tab: 'cinema', prefill: false },
}

/** 스튜디오 이동 주소(앱 안 경로 — next/link·router 가 basePath 를 붙인다). */
export function studioHref(slug: string, text?: string): string {
  const t = STUDIO_TARGETS[slug] ?? { tab: 'studio', prefill: true }
  const q = new URLSearchParams({ tab: t.tab })
  const v = (text ?? '').trim().slice(0, 500)
  if (t.prefill && v) q.set('style', v)
  return `/studio?${q.toString()}`
}

export interface MakeFaq { q: string; a: string }
export interface MakeExample { label: string; value: string }

export interface MakePage {
  slug: string
  /** 다른 용도 카드·사이트맵에 쓰는 짧은 이름 */
  label: string
  /** 카드에 한 줄로 */
  blurb: string
  metaTitle: string
  metaDescription: string
  h1: string
  lead: string
  /** 입력 칸 안내 */
  inputLabel: string
  placeholder: string
  examples: MakeExample[]
  /** 공개 곡 샘플을 찾는 낱말(스타일·장르 글에서 찾는다). 비어 있으면 샘플 구역을 숨긴다 */
  sampleKeywords: string[]
  steps: string[]
  /** 이 용도에서 크레딧이 드는 작업의 단가 action */
  priceAction: CreditAction
  priceWhat: string
  faqs: MakeFaq[]
}

/** 모든 페이지가 같이 쓰는 FAQ — 개별 문구 뒤에 붙는다 */
export const COMMON_FAQS: MakeFaq[] = [
  {
    q: '로그인 없이도 써 볼 수 있나요?',
    a: '스튜디오 화면을 둘러보는 것은 로그인 없이 가능해요. 곡을 실제로 만들 때는 로그인과 크레딧이 필요해요.',
  },
  {
    q: '만든 곡을 어디까지 쓸 수 있나요?',
    a: '곡의 이용 범위와 조건은 이용약관에 정리돼 있어요. 영상·매장·방송처럼 쓰임새가 정해져 있다면 약관을 먼저 확인해 주세요.',
  },
  {
    q: '만든 곡은 꼭 공개해야 하나요?',
    a: '아니요. 곡은 내 보관함에 두고 혼자 들을 수 있고, 공개는 원할 때 직접 올려요. 공개할 때는 업로드 기준을 따라요.',
  },
]

const ex = (label: string, value = label): MakeExample => ({ label, value })

export const MAKE_PAGES: MakePage[] = [
  {
    slug: 'make-song',
    label: '노래 만들기',
    blurb: '떠오르는 분위기를 적으면 노래가 돼요',
    metaTitle: 'AI로 노래 만들기 — 쿠키뮤직',
    metaDescription: '원하는 분위기와 장르를 적으면 AI가 노래를 만들어 줘요. 쿠키뮤직 스튜디오에서 바로 시작해 보세요.',
    h1: '말로 설명하면 노래가 돼요',
    lead: '장르, 분위기, 떠오르는 장면을 한두 줄로 적어 보세요. 스튜디오가 그 설명을 이어받아 노래 만들기를 준비해 줘요.',
    inputLabel: '어떤 노래를 만들고 싶나요?',
    placeholder: '예) 비 오는 밤에 어울리는 잔잔한 어쿠스틱 팝, 여성 보컬',
    examples: [ex('잔잔한 어쿠스틱 팝', 'calm acoustic pop, warm female vocal'), ex('신나는 여름 댄스', 'upbeat summer dance pop, catchy hook'), ex('새벽 감성 발라드', 'late-night ballad, soft piano, emotional')],
    sampleKeywords: [],
    steps: ['만들고 싶은 노래를 한두 줄로 적어요.', '스튜디오가 열리면 제목·스타일·가사를 다듬어요.', '만들기를 누르면 곡이 만들어져요.', '마음에 들면 보관함에 두거나 공개해요.'],
    priceAction: 'music.generate',
    priceWhat: '노래 한 곡 만들기',
    faqs: [
      { q: '노래 한 곡을 만드는 데 얼마나 걸리나요?', a: '곡마다 달라서 정해진 시간을 말씀드리기 어려워요. 만드는 동안 스튜디오에서 진행 상태를 볼 수 있어요.' },
      { q: '가사를 직접 써도 되나요?', a: '네. 스튜디오에서 내가 쓴 가사를 넣을 수 있고, 가사 없이 분위기만 정해도 돼요.' },
      { q: '마음에 안 들면 다시 만들 수 있나요?', a: '설명을 고쳐 다시 만들 수 있어요. 다시 만들 때도 만들기 단가가 새로 들어요.' },
      { q: '어떤 장르를 만들 수 있나요?', a: '팝, 발라드, 힙합, 록, 일렉트로닉, 재즈처럼 널리 쓰는 장르를 스타일 글로 정할 수 있어요.' },
    ],
  },
  {
    slug: 'lyrics-to-song',
    label: '가사로 노래 만들기',
    blurb: '내가 쓴 가사를 곡으로',
    metaTitle: '내 가사로 노래 만들기 — 쿠키뮤직',
    metaDescription: '직접 쓴 가사에 멜로디와 반주를 붙여 노래로 만들어 보세요. 쿠키뮤직 스튜디오에서 시작해요.',
    h1: '내가 쓴 가사에 곡을 입혀요',
    lead: '가사가 있다면 어울리는 장르와 분위기만 정해 주세요. 가사는 스튜디오에서 붙여 넣고 곡으로 만들어요.',
    inputLabel: '가사에 어울리는 장르와 분위기',
    placeholder: '예) 쓸쓸한 이별 가사라 느린 피아노 발라드가 어울려요',
    examples: [ex('느린 피아노 발라드', 'slow piano ballad, heartfelt'), ex('경쾌한 인디 팝', 'bright indie pop, light guitar'), ex('묵직한 힙합', 'boom bap hip hop, steady beat')],
    sampleKeywords: [],
    steps: ['가사에 어울리는 장르와 분위기를 적어요.', '스튜디오에서 가사를 붙여 넣어요.', '필요하면 후렴·구간 표시를 다듬어요.', '만들기를 누르면 가사가 노래로 만들어져요.'],
    priceAction: 'music.generate',
    priceWhat: '가사로 노래 한 곡 만들기',
    faqs: [
      { q: '가사는 몇 글자까지 넣을 수 있나요?', a: '입력 가능한 길이는 스튜디오 가사 칸에 안내돼요. 너무 길면 구간을 나눠 넣어 주세요.' },
      { q: '가사에 후렴·벌스 같은 구간 표시를 해도 되나요?', a: '네. 구간 이름을 대괄호로 적어 두면 곡의 구성을 잡는 데 도움이 돼요.' },
      { q: '내 가사가 그대로 불리나요?', a: '가사를 바탕으로 만들지만 발음이나 끊어 읽기는 결과마다 달라질 수 있어요. 들어 보고 다듬어 다시 만들 수 있어요.' },
      { q: '다른 사람의 가사를 넣어도 되나요?', a: '내가 쓰거나 사용 권리를 가진 가사만 넣어 주세요. 다른 사람의 저작물을 도용한 곡은 공개할 수 없어요.' },
    ],
  },
  {
    slug: 'free-ai-music',
    label: '무료 AI 작곡',
    blurb: '먼저 둘러보고, 만들 때만 크레딧',
    metaTitle: '무료로 둘러보는 AI 작곡 — 쿠키뮤직',
    metaDescription: '곡 듣기와 차트는 무료예요. 마음에 드는 분위기를 찾은 뒤 AI 작곡은 필요할 때만 크레딧으로 이용해요.',
    h1: 'AI 작곡, 먼저 무료로 둘러봐요',
    lead: '곡 듣기와 차트 구경에는 크레딧이 들지 않아요. 어떤 곡이 만들어지는지 들어 보고, 만들고 싶어지면 그때 시작하세요.',
    inputLabel: '만들어 보고 싶은 곡',
    placeholder: '예) 카페에서 틀어 두기 좋은 재즈풍 연주곡',
    examples: [ex('카페 재즈', 'cozy cafe jazz, soft piano, brushed drums'), ex('밝은 어쿠스틱', 'bright acoustic, sunny, ukulele'), ex('몽환적인 신스', 'dreamy synth pop, airy pads')],
    sampleKeywords: [],
    steps: ['곡 듣기·차트에서 마음에 드는 분위기를 찾아요.', '만들고 싶은 곡을 한 줄로 적어요.', '스튜디오에서 필요한 만큼만 만들어요.', '쓰는 크레딧은 만들기 전에 화면에서 확인해요.'],
    priceAction: 'music.generate',
    priceWhat: '곡 한 번 만들기',
    faqs: [
      { q: '정말 전부 무료인가요?', a: '아니요. 듣기·차트·보관함 정리는 크레딧이 들지 않지만, 곡을 새로 만드는 일은 크레딧이 들어요. 현재 단가는 이 페이지의 「무료와 유료」에서 볼 수 있어요.' },
      { q: '크레딧은 어떻게 채우나요?', a: '쿠키플레이 계정의 크레딧을 함께 써요. 충전과 유효기간 같은 조건은 요금 안내 페이지에서 확인해 주세요.' },
      { q: '만들기 전에 비용을 알 수 있나요?', a: '네. 스튜디오 화면의 안내에서 이번 작업에 드는 크레딧을 확인할 수 있어요.' },
      { q: '실패하면 크레딧은 어떻게 되나요?', a: '곡이 만들어지지 못한 경우의 처리는 이용 안내를 따라요. 궁금한 점은 고객센터로 문의해 주세요.' },
    ],
  },
  {
    slug: 'piano-music',
    label: '피아노곡',
    blurb: '잔잔한 솔로 피아노와 감성 연주',
    metaTitle: 'AI 피아노곡 만들기 — 쿠키뮤직',
    metaDescription: '잔잔한 솔로 피아노, 감성 연주곡을 AI로 만들어 보세요. 분위기만 적으면 쿠키뮤직 스튜디오에서 시작할 수 있어요.',
    h1: '피아노 한 대로 분위기를 만들어요',
    lead: '잔잔한 솔로 피아노, 영화 같은 서정 연주, 공부할 때 듣는 조용한 곡까지. 원하는 분위기를 적어 보세요.',
    inputLabel: '어떤 피아노곡이 필요한가요?',
    placeholder: '예) 비 오는 오후, 느리고 서정적인 솔로 피아노',
    examples: [ex('서정적인 솔로 피아노', 'solo piano, lyrical, slow tempo, no vocals'), ex('맑은 아침 피아노', 'bright morning piano, gentle, hopeful, instrumental'), ex('몰입용 잔잔한 피아노', 'minimal piano, calm focus, soft ambience')],
    sampleKeywords: ['piano', '피아노'],
    steps: ['곡의 분위기와 속도를 적어요.', '스튜디오에서 보컬 없이 연주곡으로 만들도록 정해요.', '만들기를 눌러 곡을 만들어요.', '들어 보고 마음에 들면 보관함에 저장해요.'],
    priceAction: 'music.generate',
    priceWhat: '피아노곡 한 곡 만들기',
    faqs: [
      { q: '보컬 없는 피아노만의 곡이 되나요?', a: '스타일 글에 보컬이 없는 연주곡이라고 적어 두면 연주 위주로 만들어져요. 결과는 매번 달라질 수 있어요.' },
      { q: '곡 길이는 정할 수 있나요?', a: '길이는 만들어질 때마다 조금씩 달라질 수 있어요. 더 길게 쓰고 싶다면 곡 늘리기 안내를 참고해 주세요.' },
      { q: '악보도 받을 수 있나요?', a: '지금은 소리 파일 중심이에요. 악보 변환은 제공하지 않아요.' },
      { q: '공부나 휴식용으로 쓰기 좋은가요?', a: '잔잔하고 느린 분위기를 적으면 조용한 곡이 나오기 쉬워요. 들어 보고 마음에 드는 곡만 골라 쓰세요.' },
    ],
  },
  {
    slug: 'lofi',
    label: '로파이',
    blurb: '공부·작업할 때 듣는 느슨한 비트',
    metaTitle: 'AI 로파이 음악 만들기 — 쿠키뮤직',
    metaDescription: '공부·작업·휴식에 어울리는 로파이 비트를 AI로 만들어 보세요. 쿠키뮤직 스튜디오에서 바로 시작할 수 있어요.',
    h1: '느슨한 로파이 비트를 만들어요',
    lead: '조금 거친 질감의 드럼, 포근한 피아노, 오래된 테이프 같은 소리. 원하는 로파이 분위기를 적어 보세요.',
    inputLabel: '어떤 로파이가 좋나요?',
    placeholder: '예) 비 오는 창가, 포근한 피아노와 느린 비트',
    examples: [ex('비 오는 날 로파이', 'lofi hip hop, rainy day, mellow piano, vinyl crackle'), ex('새벽 작업용', 'late night lofi, soft keys, slow beat, no vocals'), ex('따뜻한 기타 로파이', 'warm lofi guitar, laid back drums, cozy')],
    sampleKeywords: ['lofi', 'lo-fi', '로파이'],
    steps: ['듣고 싶은 로파이의 분위기를 적어요.', '스튜디오에서 연주곡 위주로 정해요.', '만들기를 눌러 곡을 만들어요.', '마음에 드는 곡을 보관함에 모아요.'],
    priceAction: 'music.generate',
    priceWhat: '로파이 곡 한 곡 만들기',
    faqs: [
      { q: '로파이 특유의 지직거리는 소리도 나오나요?', a: '스타일 글에 질감을 적어 두면 비슷한 느낌을 낼 수 있어요. 결과는 매번 달라서 여러 번 들어 보고 고르는 것이 좋아요.' },
      { q: '보컬 없이 만들 수 있나요?', a: '네. 연주곡이라고 적어 두면 보컬 없이 만들어져요.' },
      { q: '길게 틀어 두려면 어떻게 하나요?', a: '여러 곡을 만들어 플레이리스트로 묶어 이어 들을 수 있어요. 한 곡을 늘리는 방법은 곡 늘리기 안내를 참고해 주세요.' },
      { q: '내 영상에 깔아도 되나요?', a: '이용 범위는 이용약관에 정리돼 있어요. 영상에 쓰기 전에 약관을 확인해 주세요.' },
    ],
  },
  {
    slug: 'background-music',
    label: '배경음악',
    blurb: '영상·매장·방송에 깔 분위기 음악',
    metaTitle: 'AI 배경음악 만들기 — 영상·매장·방송 — 쿠키뮤직',
    metaDescription: '영상, 매장, 방송에 어울리는 배경음악을 AI로 만들어 보세요. 분위기와 쓰임새만 적으면 시작할 수 있어요.',
    h1: '쓰임새에 맞는 배경음악을 만들어요',
    lead: '영상의 장면, 매장의 분위기, 방송의 오프닝. 어디에 깔 음악인지 적으면 거기에 맞는 분위기로 시작해요.',
    inputLabel: '어디에 쓸 배경음악인가요?',
    placeholder: '예) 브이로그 도입부, 밝고 가벼운 분위기의 연주곡',
    examples: [ex('브이로그 밝은 음악', 'light upbeat background music, ukulele, claps, instrumental'), ex('매장 잔잔한 음악', 'soft ambient store music, easy listening, instrumental'), ex('방송 오프닝', 'energetic broadcast intro, bold brass, punchy drums')],
    sampleKeywords: ['background', 'ambient', '배경음악'],
    steps: ['쓸 곳(영상·매장·방송)과 분위기를 적어요.', '스튜디오에서 보컬 없는 연주곡으로 정해요.', '만들기를 눌러 후보를 만들어요.', '말소리와 겹치지 않는지 들어 보고 고르세요.'],
    priceAction: 'music.generate',
    priceWhat: '배경음악 한 곡 만들기',
    faqs: [
      { q: '말소리가 있는 영상에 깔아도 괜찮을까요?', a: '보컬 없는 연주곡이라고 적어 두면 말소리와 겹치기 덜해요. 마음에 드는 곡은 직접 들어 보고 고르세요.' },
      { q: '매장에서 틀어도 되나요?', a: '매장·방송 같은 쓰임새의 허용 여부는 이용약관과 관련 안내를 확인해 주세요. 이 페이지에서는 단정해서 말씀드릴 수 없어요.' },
      { q: '영상 길이에 맞출 수 있나요?', a: '곡 길이는 결과마다 달라요. 더 길게 필요하면 곡 늘리기나 여러 곡 이어 쓰기를 해 보세요.' },
      { q: '분위기별로 모아 둘 수 있나요?', a: '보관함에서 곡을 정리하고 플레이리스트로 묶을 수 있어요.' },
    ],
  },
  {
    slug: 'instrumental',
    label: '연주곡',
    blurb: '보컬 없이 악기로만 채우는 곡',
    metaTitle: 'AI 연주곡(인스트루멘털) 만들기 — 쿠키뮤직',
    metaDescription: '보컬 없이 악기로 채우는 연주곡을 AI로 만들어 보세요. 악기와 분위기만 적으면 쿠키뮤직 스튜디오에서 시작할 수 있어요.',
    h1: '보컬 없이 악기로만 채워요',
    lead: '기타, 피아노, 스트링, 신스. 쓰고 싶은 악기와 분위기를 적으면 연주 위주의 곡으로 시작해요.',
    inputLabel: '어떤 연주곡을 만들까요?',
    placeholder: '예) 어쿠스틱 기타 중심의 따뜻한 연주곡',
    examples: [ex('어쿠스틱 기타 연주', 'acoustic guitar instrumental, warm, fingerstyle'), ex('스트링 앙상블', 'cinematic string ensemble, emotional, no vocals'), ex('신스 웨이브', 'synthwave instrumental, driving bass, retro')],
    sampleKeywords: ['instrumental', '연주곡', 'no vocals'],
    steps: ['쓰고 싶은 악기와 분위기를 적어요.', '스튜디오에서 보컬 없는 곡으로 정해요.', '만들기를 눌러 곡을 만들어요.', '들어 보고 마음에 드는 곡을 보관함에 둬요.'],
    priceAction: 'music.generate',
    priceWhat: '연주곡 한 곡 만들기',
    faqs: [
      { q: '정말 보컬이 하나도 안 들어가나요?', a: '연주곡이라고 정해 두면 보컬 없이 만드는 쪽으로 가요. 다만 결과는 매번 달라서 가끔 소리가 섞일 수 있어요.' },
      { q: '악기를 여러 개 정해도 되나요?', a: '네. 스타일 글에 쓰고 싶은 악기를 함께 적어 주세요.' },
      { q: '이미 있는 곡에서 보컬만 빼고 싶어요.', a: '그런 경우는 보컬 제거·반주 만들기 안내를 참고해 주세요.' },
      { q: '연주곡도 공개할 수 있나요?', a: '네. 공개할 때는 업로드 기준을 따라요.' },
    ],
  },
  {
    slug: 'ost-soundtrack',
    label: 'OST·사운드트랙',
    blurb: '장면에 어울리는 영화 같은 음악',
    metaTitle: 'AI OST·사운드트랙 만들기 — 쿠키뮤직',
    metaDescription: '영화·드라마·게임 장면에 어울리는 사운드트랙 분위기의 곡을 AI로 만들어 보세요. 쿠키뮤직 스튜디오에서 시작해요.',
    h1: '장면에 어울리는 사운드트랙을 만들어요',
    lead: '추격, 이별, 재회, 모험. 장면을 한 줄로 적으면 그 감정에 맞는 사운드트랙 분위기로 시작해요.',
    inputLabel: '어떤 장면의 음악인가요?',
    placeholder: '예) 옥상에서 재회하는 장면, 천천히 차오르는 오케스트라',
    examples: [ex('웅장한 오케스트라', 'epic orchestral soundtrack, rising strings, big drums'), ex('쓸쓸한 엔딩 곡', 'melancholic ending theme, piano and cello'), ex('긴장감 있는 추격', 'tense chase cue, pulsing synth, urgent percussion')],
    sampleKeywords: ['cinematic', 'soundtrack', 'ost', 'orchestral'],
    steps: ['장면과 감정을 한두 줄로 적어요.', '스튜디오에서 연주곡으로 할지 정해요.', '만들기를 눌러 후보를 만들어요.', '장면에 맞춰 들어 보고 고르세요.'],
    priceAction: 'music.generate',
    priceWhat: '사운드트랙 한 곡 만들기',
    faqs: [
      { q: '영상 길이에 딱 맞게 만들 수 있나요?', a: '곡 길이는 결과마다 달라서 정확히 맞추기는 어려워요. 길이는 편집에서 조절하거나 곡 늘리기를 활용해 보세요.' },
      { q: '게임이나 독립 영화에 써도 되나요?', a: '쓰임새별 허용 범위는 이용약관에서 확인해 주세요. 이 페이지에서는 단정하지 않아요.' },
      { q: '특정 영화 음악처럼 만들어 달라고 해도 되나요?', a: '기존 작품이나 작곡가 이름 대신 분위기·악기·속도를 적어 주세요. 다른 사람의 곡을 따라 한 곡은 공개할 수 없어요.' },
      { q: '같은 주제로 여러 곡을 만들 수 있나요?', a: '네. 같은 설명으로 여러 번 만들어 비교해 볼 수 있어요.' },
    ],
  },
  {
    slug: 'kpop-lyrics',
    label: '케이팝 가사',
    blurb: '한국어 후렴과 중독성 있는 가사 초안',
    metaTitle: 'AI 케이팝 가사 쓰기·곡 만들기 — 쿠키뮤직',
    metaDescription: '케이팝 느낌의 한국어 가사 초안을 받고 곡으로 만들어 보세요. 주제와 분위기만 적으면 시작할 수 있어요.',
    h1: '케이팝 느낌의 가사로 시작해요',
    lead: '주제, 분위기, 후렴에 넣고 싶은 말을 적어 보세요. 가사를 다듬고 바로 곡으로 만드는 길이 이어져요.',
    inputLabel: '어떤 케이팝 곡을 쓸까요?',
    placeholder: '예) 여름밤 첫사랑 이야기, 밝고 중독성 있는 후렴',
    examples: [ex('여름 첫사랑 댄스', 'k-pop dance, summer first love, catchy hook, Korean lyrics'), ex('걸크러시 힙합 팝', 'k-pop girl crush, bold beat, confident, Korean'), ex('감성 케이팝 발라드', 'k-pop ballad, emotional, soft strings, Korean')],
    sampleKeywords: ['k-pop', 'kpop', '케이팝'],
    steps: ['곡의 주제와 분위기를 적어요.', '스튜디오에서 가사 초안을 받거나 직접 써요.', '후렴과 구간을 다듬어요.', '만들기를 눌러 곡으로 만들어요.'],
    priceAction: 'music.generate',
    priceWhat: '케이팝 곡 한 곡 만들기',
    faqs: [
      { q: '한국어 가사로 만들어지나요?', a: '한국어 가사를 넣어 만들 수 있어요. 발음이 어색한 부분은 가사를 고쳐 다시 만들어 보세요.' },
      { q: '실제 아이돌 곡처럼 만들 수 있나요?', a: '특정 가수나 곡을 흉내 내는 설명은 피해 주세요. 분위기·박자·악기로 설명하면 돼요. 남의 곡을 따라 한 곡은 공개할 수 없어요.' },
      { q: '가사만 먼저 받을 수 있나요?', a: '가사 생성 기능을 먼저 쓰고 마음에 들면 곡으로 이어갈 수 있어요. 자세한 내용은 가사 생성 안내를 참고해 주세요.' },
      { q: '영어가 섞인 가사도 되나요?', a: '네. 한국어와 영어를 섞어 쓰는 가사도 넣을 수 있어요.' },
    ],
  },
  {
    slug: 'worship-ccm',
    label: '찬양·CCM',
    blurb: '예배·묵상에 어울리는 잔잔한 곡',
    metaTitle: 'AI 찬양·CCM 만들기 — 쿠키뮤직',
    metaDescription: '예배와 묵상에 어울리는 찬양, CCM 분위기의 곡을 AI로 만들어 보세요. 쿠키뮤직 스튜디오에서 시작해요.',
    h1: '찬양·CCM 분위기의 곡을 만들어요',
    lead: '잔잔한 묵상 곡부터 함께 부르기 좋은 밝은 찬양까지. 분위기와 편성을 적어 보세요.',
    inputLabel: '어떤 찬양을 만들까요?',
    placeholder: '예) 새벽 묵상에 어울리는 잔잔한 피아노 찬양',
    examples: [ex('묵상 피아노 찬양', 'worship ballad, gentle piano, reverent, congregational'), ex('밝은 찬양', 'uplifting contemporary worship, acoustic guitar, hopeful'), ex('합창 느낌', 'gospel choir, warm harmony, slow build')],
    sampleKeywords: ['worship', 'gospel', 'ccm', '찬양'],
    steps: ['곡의 분위기와 쓰임(묵상·예배)을 적어요.', '스튜디오에서 가사를 넣거나 연주곡으로 정해요.', '만들기를 눌러 곡을 만들어요.', '교회 안에서 쓰기 전에 가사와 분위기를 직접 확인해요.'],
    priceAction: 'music.generate',
    priceWhat: '찬양 곡 한 곡 만들기',
    faqs: [
      { q: '성경 구절을 가사로 써도 되나요?', a: '가사를 직접 넣을 수 있어요. 번역본이나 기존 찬양의 가사는 저작권이 있을 수 있어 사용 권리를 먼저 확인해 주세요.' },
      { q: '교회 행사에서 틀어도 되나요?', a: '쓰임새별 허용 범위는 이용약관에서 확인해 주세요. 이 페이지에서는 단정하지 않아요.' },
      { q: '합창 느낌도 낼 수 있나요?', a: '스타일 글에 합창이나 하모니를 적어 두면 그런 분위기를 시도해요. 결과는 매번 달라요.' },
      { q: '반주만 필요해요.', a: '연주곡으로 정해 만들거나, 이미 있는 곡이라면 보컬 제거·반주 만들기 안내를 참고해 주세요.' },
    ],
  },
  {
    slug: 'lyrics-generator',
    label: '가사 생성',
    blurb: '주제만 주면 가사 초안이 나와요',
    metaTitle: 'AI 가사 생성 — 주제만 주면 가사 초안 — 쿠키뮤직',
    metaDescription: '주제와 분위기만 적으면 AI가 가사 초안을 써 줘요. 마음에 들면 바로 곡으로 이어서 만들 수 있어요.',
    h1: '주제만 주면 가사 초안을 써 줘요',
    lead: '쓰고 싶은 이야기와 분위기를 적어 보세요. 초안을 받아 내 말로 고치고, 곡으로 이어 만들 수 있어요.',
    inputLabel: '어떤 가사를 쓰고 싶나요?',
    placeholder: '예) 오래된 친구에게 보내는 고마움, 담백한 포크 느낌',
    examples: [ex('이별 후의 담담한 마음', 'a calm farewell after a breakup, plain honest words'), ex('응원하는 노래', 'cheering up a friend, warm and hopeful words'), ex('여행의 설렘', 'excitement before a trip, light playful words')],
    sampleKeywords: [],
    steps: ['쓰고 싶은 주제와 분위기를 적어요.', '스튜디오에서 가사 초안을 받아요.', '내 말투로 고치고 구간을 정리해요.', '마음에 들면 곡으로 만들어요.'],
    priceAction: 'music.generate',
    priceWhat: '가사를 곡으로 만들기',
    faqs: [
      { q: '가사만 받고 곡은 안 만들어도 되나요?', a: '네. 가사 초안만 받아 다른 곳에 쓸 수도 있어요. 가사 작성에 드는 크레딧은 스튜디오 화면에서 확인해 주세요.' },
      { q: '초안을 그대로 써도 되나요?', a: '초안은 출발점이에요. 사실과 표현이 맞는지, 다른 곡과 겹치지 않는지 직접 확인하고 다듬어 쓰시길 권해요.' },
      { q: '영어 가사도 쓸 수 있나요?', a: '네. 원하는 언어를 적어 주세요.' },
      { q: '길이는 어떻게 정하나요?', a: '구간 수나 분위기를 설명에 적어 주세요. 결과는 매번 달라서 고쳐 쓰는 것이 좋아요.' },
    ],
  },
  {
    slug: 'vocal-remover',
    label: '보컬 제거·반주 만들기',
    blurb: '곡에서 보컬과 반주를 나눠요',
    metaTitle: '보컬 제거·반주(MR) 만들기 — 쿠키뮤직',
    metaDescription: '내 곡에서 보컬과 악기를 나눠 반주만 뽑아 보세요. 쿠키뮤직 보관함의 소리 분리 기능으로 시작해요.',
    h1: '보컬과 반주를 나눠요',
    lead: '쿠키뮤직에서 만든 내 곡을 보컬과 악기로 나눠, 반주만 듣거나 보컬만 따로 받을 수 있어요.',
    inputLabel: '',
    placeholder: '',
    examples: [],
    sampleKeywords: [],
    steps: ['보관함에서 나눌 곡을 골라요.', '곡 메뉴에서 소리 분리를 선택해요.', '크레딧과 작업 내용을 확인하고 시작해요.', '나뉜 소리를 듣고 내려받아요.'],
    priceAction: 'music.stem2',
    priceWhat: '곡 하나의 소리 분리',
    faqs: [
      { q: '다른 곳에서 받은 노래도 나눌 수 있나요?', a: '쿠키뮤직 보관함에 있는 곡을 대상으로 해요. 내가 권리를 가진 곡만 사용해 주세요.' },
      { q: '결과가 완벽하게 깨끗한가요?', a: '곡에 따라 약간의 잔향이나 겹침이 남을 수 있어요. 들어 보고 확인해 주세요.' },
      { q: '어떤 소리로 나뉘나요?', a: '보컬과 반주 같은 큰 단위로 나뉘어요. 나뉘는 방식은 소리 분리 화면에서 확인할 수 있어요.' },
      { q: '나눈 반주를 노래방처럼 쓸 수 있나요?', a: '개인 연습용으로 들어 보는 것은 자유로워요. 공개나 상업적 사용은 이용약관과 곡의 권리를 먼저 확인해 주세요.' },
    ],
  },
  {
    slug: 'extend-song',
    label: '곡 늘리기',
    blurb: '짧은 곡을 더 길게 이어 가요',
    metaTitle: '곡 늘리기 — 짧은 곡을 더 길게 — 쿠키뮤직',
    metaDescription: '마음에 드는 곡을 더 길게 이어 가고 싶을 때. 쿠키뮤직 스튜디오에서 이어 만들기로 시작해 보세요.',
    h1: '마음에 든 곡을 더 길게 이어 가요',
    lead: '짧아서 아쉬운 곡이 있나요? 같은 분위기를 이어 가는 설명을 적고, 스튜디오에서 새 곡으로 만들어 보세요.',
    inputLabel: '이어 가고 싶은 분위기',
    placeholder: '예) 기존 곡과 같은 로파이 분위기로 3분 이상 이어지는 곡',
    examples: [ex('같은 분위기로 길게', 'same mood as my song, longer arrangement, gradual build'), ex('후렴을 키워서', 'bigger final chorus, fuller arrangement'), ex('차분하게 이어서', 'calm continuation, steady tempo, gentle fade')],
    sampleKeywords: [],
    steps: ['이어 가고 싶은 곡의 분위기를 적어요.', '스튜디오에서 같은 스타일로 새 곡을 준비해요.', '만들기를 눌러 더 긴 곡을 만들어 봐요.', '마음에 드는 쪽을 보관함에 둬요.'],
    priceAction: 'music.generate',
    priceWhat: '곡 한 번 만들기',
    faqs: [
      { q: '원래 곡에 그대로 이어 붙나요?', a: '지금은 같은 분위기로 새 곡을 만드는 방식으로 연결돼요. 원곡 바로 뒤에 이어 붙이는 기능은 준비 중이에요.' },
      { q: '얼마나 길어지나요?', a: '길이는 결과마다 달라요. 정확한 길이를 약속하기는 어려워요.' },
      { q: '여러 곡을 이어 붙일 수 있나요?', a: '여러 곡을 이어 듣는 것은 플레이리스트로 가능해요. 한 파일로 합치는 기능은 따로 안내해 드릴게요.' },
      { q: '곡 늘리기에도 크레딧이 드나요?', a: '새 곡을 만들기 때문에 만들기 단가가 들어요. 현재 단가는 아래 「무료와 유료」에서 볼 수 있어요.' },
    ],
  },
  {
    slug: 'remix-style',
    label: '리믹스·스타일 바꾸기',
    blurb: '같은 곡을 다른 장르로',
    metaTitle: '리믹스·스타일 바꾸기 — 같은 곡을 다른 장르로 — 쿠키뮤직',
    metaDescription: '내 곡의 멜로디를 살려 다른 장르와 분위기로 바꿔 보세요. 쿠키뮤직 스튜디오 커버 기능으로 시작해요.',
    h1: '같은 곡을 다른 장르로 바꿔요',
    lead: '발라드를 로파이로, 어쿠스틱을 댄스로. 내 곡을 불러와 새 스타일을 정하면 다른 분위기의 곡이 만들어져요.',
    inputLabel: '',
    placeholder: '',
    examples: [],
    sampleKeywords: [],
    steps: ['스튜디오의 커버 화면을 열어요.', '바꿀 곡을 올리거나 보관함에서 골라요.', '새로 입힐 장르와 분위기를 적어요.', '만들기를 눌러 새 버전을 들어 봐요.'],
    priceAction: 'music.cover',
    priceWhat: '곡 하나를 다른 스타일로 만들기',
    faqs: [
      { q: '어떤 곡을 올릴 수 있나요?', a: '내가 만들었거나 사용 권리를 가진 곡만 올려 주세요. 다른 사람의 곡을 허락 없이 바꿔 공개할 수는 없어요.' },
      { q: '원곡 멜로디가 그대로 남나요?', a: '원곡의 흐름을 바탕으로 하지만 결과는 매번 달라요. 들어 보고 마음에 드는 쪽을 고르세요.' },
      { q: '장르를 여러 개 섞어도 되나요?', a: '네. 스타일 글에 장르와 분위기를 함께 적어 보세요.' },
      { q: '결과를 공개해도 되나요?', a: '공개할 때는 업로드 기준과 원곡의 권리를 확인해 주세요. 권리를 침해한 곡은 내려갈 수 있어요.' },
    ],
  },
  {
    slug: 'lyric-video',
    label: '가사 영상 만들기',
    blurb: '내 곡에 가사를 입힌 영상',
    metaTitle: '가사 영상 만들기 — 쿠키뮤직',
    metaDescription: '내 곡에 가사를 입힌 영상을 만들어 보세요. 쿠키뮤직 스튜디오의 영상 화면에서 시작할 수 있어요.',
    h1: '내 곡에 가사를 입혀 영상으로',
    lead: '곡과 앨범 이미지에 가사를 맞춰 보여 주는 영상을 만들어 공유해 보세요.',
    inputLabel: '',
    placeholder: '',
    examples: [],
    sampleKeywords: [],
    steps: ['보관함에서 영상으로 만들 곡을 골라요.', '스튜디오 영상 화면을 열어요.', '이미지와 가사 모양을 정해요.', '영상을 만들어 내려받거나 공유해요.'],
    priceAction: 'music.generate',
    priceWhat: '새 곡 만들기(영상 화면 자체는 크레딧을 쓰지 않아요)',
    faqs: [
      { q: '영상 만들기에도 크레딧이 드나요?', a: '영상 화면은 이 브라우저 안에서 처리해서 크레딧을 쓰지 않아요. 곡을 새로 만들 때만 크레딧이 들어요.' },
      { q: '가사가 곡에 맞게 나오나요?', a: '가사 타이밍이 맞춰진 곡은 그에 맞춰 보여 줘요. 안 맞는 부분은 화면에서 확인해 주세요.' },
      { q: '어떤 크기로 받을 수 있나요?', a: '지원하는 크기와 형식은 영상 화면에서 확인할 수 있어요.' },
      { q: '내 곡이 아닌 곡으로도 만들 수 있나요?', a: '내가 만들었거나 사용 권리를 가진 곡으로만 만들어 주세요.' },
    ],
  },
]

export const MAKE_SLUGS = MAKE_PAGES.map((p) => p.slug)

export function getMakePage(slug: string): MakePage | undefined {
  return MAKE_PAGES.find((p) => p.slug === slug)
}

export function faqsOf(p: MakePage): MakeFaq[] {
  return [...p.faqs, ...COMMON_FAQS]
}

/** 구조화 데이터(FAQPage) — 화면에 보이는 FAQ 와 같은 글만 넣는다 */
export function faqJsonLd(p: MakePage) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqsOf(p).map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  }
}

export const makeUrl = (slug: string) => `${MAKE_ORIGIN}/make/${slug}`
