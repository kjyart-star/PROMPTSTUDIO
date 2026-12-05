/**
 * 상단 메가 메뉴의 문구·그림·서비스 묶음 — 쿠키플레이 본 사이트(COOKIELAB `megaMenuContent.ts`)와
 * 같은 3칸(AI로 만들기 / 무료 편집 도구 / 보기·듣기). 서비스 이름·한 줄 설명·상태는
 * `@/lib/suite/services` 가 정하고, 여기는 묶음·말·그림만 쥔다. 이 파일은 쿠키뮤직·쿠키포토 두 앱에서 글자 하나까지 같다.
 */

export interface MegaMenuDef {
  id: string
  name: string
  /** 왼쪽 패널 설명(2~3줄) */
  desc: string
  /** 대표 서비스 id — 그림·열기 버튼이 이 서비스를 가리킨다 */
  hero: string
  serviceIds: string[]
  /** 쿠키드림 만들기·모델 열을 함께 보일지 */
  dream?: boolean
  /** 트리거에 「무료」 배지를 붙일지(본 사이트와 같음) */
  free?: boolean
}

export const MEGA_MENUS: MegaMenuDef[] = [
  {
    id: 'make',
    name: 'AI로 만들기',
    desc: '말 한 줄이면 이미지·영상·음악·프로필 사진이 나와요. 쿠키드림에서 바로 시작해 보세요.',
    hero: 'cookiedream',
    serviceIds: ['cookiedream', 'cookiemusicstudio', 'cookiephotostudio'],
    dream: true,
  },
  {
    id: 'tools',
    name: '무료 편집 도구',
    desc: '영상 편집부터 이미지 보정·벡터 그림·모션 그래픽까지, 설치 없이 브라우저에서 무료로 쓰세요.',
    hero: 'cookiecut',
    serviceIds: ['cookiecut', 'cookieeffect', 'cookiepix', 'cookieillust'],
    free: true,
  },
  {
    id: 'watch',
    name: '보기·듣기',
    desc: 'AI로 만든 영화를 보고, 음악을 들어 보세요.',
    hero: 'cookiemovie',
    serviceIds: ['cookiemovie', 'cookiemusic'],
    free: true,
  },
]

/** 서비스 카드·왼쪽 대표 그림 — 쿠키플레이 절대 주소 */
const CARD = (f: string) => `https://cookieplay.app/landing/${f}.webp`
export const MEGA_IMAGE: Record<string, string> = {
  cookiedream: CARD('card-dream'),
  cookiemusicstudio: CARD('card-music-studio'),
  cookiephotostudio: CARD('card-photostudio'),
  cookiecut: CARD('card-cut'),
  cookieeffect: CARD('card-effect'),
  cookiepix: CARD('card-pix'),
  cookieillust: CARD('card-illust'),
  cookiemusic: CARD('card-music'),
  cookiemovie: CARD('card-movie'),
}

/** 무료로 표시하는 서비스(본 사이트 `FREE_PRODUCT_IDS` 와 같은 값) */
export const MEGA_FREE_IDS: ReadonlySet<string> = new Set([
  'cookiecut',
  'cookieeffect',
  'cookiepix',
  'cookieillust',
  'cookiemusic',
  'cookiemovie',
])

export interface MegaLink {
  id: string
  name: string
  href: string
}

export interface MegaDream {
  make: MegaLink[]
  video: MegaLink[]
  image: MegaLink[]
  all: string
}

/** 쿠키드림 「만들기」 열·대표 모델 열 — 본 사이트와 같은 탭 주소. `suiteHref` 는 저장소마다 달라 받아서 쓴다. */
export function megaDream(suiteHref: (path: string) => string): MegaDream {
  const app = '/cookiedream/app'
  const model = (id: string, name: string, kind: 'video' | 'image'): MegaLink => ({
    id,
    name,
    href: suiteHref(`${app}?tab=make${kind === 'video' ? '&kind=video' : ''}&model=${id}`),
  })
  return {
    make: [
      { id: 'image', name: '이미지 만들기', href: suiteHref(`${app}?tab=make`) },
      { id: 'video', name: '영상 만들기', href: suiteHref(`${app}?tab=make&kind=video`) },
      { id: 'speech', name: '음성 만들기', href: suiteHref(`${app}?tab=speech`) },
    ],
    video: [
      model('seedance-2-5', 'Seedance 2.5', 'video'),
      model('kling-4-0', 'Kling 4.0', 'video'),
      model('veo-3-1', 'Veo 3.1', 'video'),
      model('minimax-h3', 'MiniMax H3', 'video'),
    ],
    image: [
      model('nano-banana-pro', 'Nano Banana Pro', 'image'),
      model('gpt-image-2-6', 'GPT Image 2.6', 'image'),
      model('seedream-5-5', 'Seedream 5.5', 'image'),
      model('krea-3', 'Krea 3', 'image'),
    ],
    all: suiteHref(`${app}?tab=make`),
  }
}
