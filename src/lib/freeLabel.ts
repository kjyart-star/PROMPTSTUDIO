/**
 * 쿠키뮤직 첫 화면 「무료」 배지의 **단일 판정표**(대표 지시 2026-11-29: 「초기 페이지에 무료만 무료
 * 표시. 뭐가 유료고 무료인지 사용자가 인식되어야 함」). 정본 모양·규칙은 COOKIELAB
 * `src/lib/freeLabel.ts`(99dc1d9bf) 와 같다.
 *
 * 규칙
 *  · 크레딧이 나가지 않는 것만 여기 올린다. 여기 없으면 유료로 본다. 유료에는 배지를 달지 않는다.
 *  · 근거는 코드다 — 크레딧을 차감하는 곳은 `spendCredits`/`useSuiteCredits` 를 쓰는 곳뿐이다
 *    (음악 생성·AI 커버·스템 분리·앨범 아트·음악 프롬프트/가사). 그 밖의 화면은 크레딧을 부르지 않는다.
 */

/** 스트리밍 사이드 메뉴 항목(id) — 듣기·차트·검색·내 채널·음원 관리·플레이리스트에 크레딧이 없다 */
export const FREE_NAV_IDS: ReadonlySet<string> = new Set([
  'home', // 홈 — 듣기
  'charts', // 실시간 차트
  'latest', // 최신 음원
  'search', // 카테고리·검색
  'profile', // 내 채널 — 공개·소개
  'audio-management', // 음원 관리 — 올리기·공개·삭제는 크레딧 없음
  'library', // 플레이리스트
  'community', // 커뮤니티 — 글·댓글에 크레딧이 없다
])

export const isFreeNav = (id: string): boolean => FREE_NAV_IDS.has(id)

/** 스튜디오 탭(id) — 음악 프롬프트(studio.prompt.*)·음악 생성(music.generate)·AI 커버(music.cover)는 유료라 없다 */
export const FREE_STUDIO_TAB_IDS: ReadonlySet<string> = new Set([
  'library', // 보관함 — 보관·정리(스템 분리·앨범 아트만 기능 안에서 ✦N)
  'mastering', // 마스터링 — 이 브라우저 안 처리, 「크레딧도 들지 않아요(무료)」
  'upload', // 내 곡 올리기 — 이벤트 기간 무료(크레딧 없음), 올리기 원가 0
  'earnings', // 크리에이터 수익 — 보기만, 크레딧 없음
  'cinema', // 플레이리스트 영상 — WebCodecs, 서버 비용 없음, 「크레딧을 쓰지 않는다」
])

export const isFreeStudioTab = (id: string): boolean => FREE_STUDIO_TAB_IDS.has(id)

/** 상단 서비스 메뉴(SuiteService.id) — COOKIELAB `FREE_PRODUCT_IDS` 와 같은 값 */
export const FREE_PRODUCT_IDS: ReadonlySet<string> = new Set([
  'cookiecut',
  'cookieeffect',
  'cookiepix',
  'cookieillust',
  'cookiemusic',
  'cookiemovie',
])

export const isFreeProduct = (id: string): boolean => FREE_PRODUCT_IDS.has(id)

/** 일부만 유료 — COOKIELAB `PARTIAL_PAID_PRODUCT_IDS`(3a680f00f) 와 같은 값. 층 라벨엔 붙이지 않는다 */
export const PARTIAL_PAID_PRODUCT_IDS: ReadonlySet<string> = new Set(['cookiedebut'])

export const isPartialPaidProduct = (id: string): boolean => PARTIAL_PAID_PRODUCT_IDS.has(id)
