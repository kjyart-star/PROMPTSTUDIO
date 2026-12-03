/**
 * 간편 만들기 입력 칸 아래 추천 예시 칩.
 * 한국(Asia/Seoul) 날짜 기준으로 계절·기념일·상시 문구를 섞어 6개를 고르고, 같은 날에는 항상 같은 결과를 낸다.
 */

export type Season = 'spring' | 'summer' | 'autumn' | 'winter'

const SEASON_ITEMS: Record<Season, string[]> = {
  spring: [
    '벚꽃 길을 걸으며 설레는 마음을 고백하는 노래',
    '따뜻한 봄바람 맞으며 드라이브할 때 듣고 싶은 노래',
    '새 학기 새 출발을 응원하는 산뜻한 노래',
    '봄비 내리는 창가에서 옛 사랑을 떠올리는 노래',
    '꽃구경 가는 길 친구들과 함께 흥얼거리는 노래',
    '겨울이 끝나고 다시 시작하는 마음을 담은 노래',
    '봄날 오후 한강에서 돗자리 펴고 듣는 잔잔한 노래',
  ],
  summer: [
    '친구들과 떠나는 여름 바다 여행 노래',
    '소나기 그친 뒤 하늘이 맑아지는 여름날의 노래',
    '한여름 밤 옥상에서 별을 보며 듣는 노래',
    '에어컨 바람 쐬며 방학을 즐기는 나른한 노래',
    '여름 축제에서 처음 만난 사람과 설레는 노래',
    '장마철 빗소리를 들으며 그리운 사람을 떠올리는 노래',
    '뜨거운 햇빛 아래 신나게 달리는 드라이브 노래',
  ],
  autumn: [
    '낙엽 쌓인 거리를 혼자 걸으며 듣는 쓸쓸한 노래',
    '선선한 가을바람에 지난 사랑이 생각나는 노래',
    '단풍 구경 가는 길에 흥얼거리는 따뜻한 노래',
    '가을밤 카페 창가에서 듣는 감성 발라드',
    '코스모스 핀 들길을 걸으며 고백하는 노래',
    '추수가 끝난 고향 마을의 포근한 저녁 노래',
    '가을 하늘 아래 자전거를 타고 달리는 상쾌한 노래',
  ],
  winter: [
    '첫눈 오는 날 좋아하는 사람에게 고백하는 설레는 노래',
    '눈 내리는 밤 따뜻한 방 안에서 듣는 포근한 노래',
    '추운 퇴근길에 나를 위로해 주는 잔잔한 노래',
    '겨울 바다를 바라보며 이별을 정리하는 노래',
    '붕어빵 나눠 먹으며 손을 잡고 걷는 연인의 노래',
    '한 해를 돌아보며 나에게 고생했다고 말해 주는 노래',
    '눈사람을 만들며 웃는 아이들을 그린 동요풍 노래',
  ],
}

/** 테스트용: 계절별 문구 */
export const SEASON_CHECK = SEASON_ITEMS

export interface EasyEvent {
  id: string
  name: string
  /** 기념일 당일(해당 연도 양력) 월·일 — 연도별 표가 필요하면 byYear 를 쓴다 */
  peak: (year: number) => [number, number] | null
  /** 당일 며칠 전부터 */
  before: number
  /** 당일 며칠 뒤까지 */
  after: number
  items: string[]
}

/** 음력 기반·요일 기반 기념일의 양력 날짜(2026~2030). 범위 밖 연도는 칩을 내지 않는다. */
const SEOLLAL: Record<number, [number, number]> = { 2026: [2, 17], 2027: [2, 7], 2028: [1, 27], 2029: [2, 13], 2030: [2, 3] }
const CHUSEOK: Record<number, [number, number]> = { 2026: [9, 25], 2027: [9, 15], 2028: [10, 3], 2029: [9, 22], 2030: [9, 12] }
const SUNEUNG: Record<number, [number, number]> = { 2026: [11, 19], 2027: [11, 18], 2028: [11, 16], 2029: [11, 15], 2030: [11, 14] }

const fixed = (m: number, d: number) => () => [m, d] as [number, number]

export const EASY_EVENTS: EasyEvent[] = [
  {
    id: 'seollal', name: '설날', peak: (y) => SEOLLAL[y] ?? null, before: 14, after: 0,
    items: [
      '고향 가는 길 설레는 마음으로 듣고 싶은 설날 노래',
      '온 가족이 모여 떡국 먹는 따뜻한 설날 아침의 노래',
      '한복 입고 세배하며 덕담을 주고받는 신나는 노래',
      '새해에는 모두 건강하고 행복하길 바라는 가족 노래',
    ],
  },
  {
    id: 'valentine', name: '발렌타인데이', peak: fixed(2, 14), before: 14, after: 0,
    items: [
      '발렌타인데이에 초콜릿과 함께 마음을 전하는 설레는 노래',
      '용기 내어 좋아한다고 말하는 고백의 노래',
      '짝사랑하던 사람에게 편지를 건네는 수줍은 노래',
      '오래 만난 연인에게 고마운 마음을 전하는 달콤한 노래',
    ],
  },
  {
    id: 'whiteday', name: '화이트데이', peak: fixed(3, 14), before: 10, after: 0,
    items: [
      '화이트데이에 사탕 한 봉지로 마음을 전하는 노래',
      '받은 마음에 답장하듯 사랑을 고백하는 달콤한 노래',
      '봄 같은 연인과 함께 걷는 설레는 데이트 노래',
      '오랜 친구에서 연인이 되고 싶은 마음을 담은 노래',
    ],
  },
  {
    id: 'graduation', name: '졸업·입학', peak: fixed(2, 25), before: 15, after: 10,
    items: [
      '졸업식 날 친구들과 헤어지며 눈물 나는 이별의 노래',
      '교복 입고 함께한 시간을 추억하는 졸업 노래',
      '새 학교 새 친구 새 교실에 설레는 입학 노래',
      '선생님께 고맙다고 전하는 졸업식 노래',
    ],
  },
  {
    id: 'cherry', name: '벚꽃', peak: fixed(4, 5), before: 10, after: 5,
    items: [
      '벚꽃 엔딩처럼 꽃잎이 흩날리는 길에서 듣는 노래',
      '벚꽃 아래 첫 데이트를 하는 두근거리는 노래',
      '꽃잎이 지기 전에 소중한 사람과 걷고 싶은 노래',
      '벚꽃 비 내리는 봄날 오후의 몽글몽글한 노래',
    ],
  },
  {
    id: 'children', name: '어린이날', peak: fixed(5, 5), before: 7, after: 0,
    items: [
      '어린이날 아이와 놀이공원에 가는 신나는 노래',
      '어른이 되어 어린 시절 어린이날을 그리워하는 노래',
      '우리 아이가 건강하게 자라길 바라는 부모의 노래',
      '동네 친구들과 뛰어놀던 어린 시절을 담은 동요풍 노래',
    ],
  },
  {
    id: 'parents', name: '어버이날', peak: fixed(5, 8), before: 14, after: 0,
    items: [
      '카네이션 달아 드리며 엄마 아빠께 전하는 고마운 마음',
      '키워 주셔서 감사하다고 말하는 부모님께 드리는 노래',
      '어릴 적 손잡고 걷던 길을 떠올리는 따뜻한 노래',
      '떨어져 사는 부모님이 보고 싶은 마음을 담은 노래',
    ],
  },
  {
    id: 'teacher', name: '스승의날', peak: fixed(5, 15), before: 10, after: 0,
    items: [
      '스승의날에 선생님께 감사 편지를 쓰는 마음의 노래',
      '졸업 후에도 잊지 못할 선생님께 드리는 노래',
      '꿈을 믿어 주신 선생님께 보내는 감사 노래',
      '교실에서 함께 웃던 시절을 그리워하는 노래',
    ],
  },
  {
    id: 'chuseok', name: '추석', peak: (y) => CHUSEOK[y] ?? null, before: 14, after: 0,
    items: [
      '보름달 아래 온 가족이 모이는 추석 한가위 노래',
      '송편 빚으며 도란도란 이야기 나누는 따뜻한 노래',
      '귀성길 차 안에서 고향을 향해 흥얼거리는 노래',
      '오랜만에 만난 가족에게 건강하라고 전하는 노래',
    ],
  },
  {
    id: 'pepero', name: '빼빼로데이', peak: fixed(11, 11), before: 14, after: 0,
    items: [
      '11월 11일 막대과자를 나눠 먹으며 마음을 전하는 노래',
      '친구에게 작은 선물을 건네며 우정을 확인하는 노래',
      '좋아하는 사람에게 용기 내어 마음을 전하는 달콤한 노래',
      '찬 바람 부는 11월에 따뜻한 마음을 나누는 노래',
    ],
  },
  {
    id: 'suneung', name: '수능', peak: (y) => SUNEUNG[y] ?? null, before: 14, after: 0,
    items: [
      '수능을 앞둔 수험생에게 힘내라고 전하는 응원 노래',
      '긴 시간 노력한 나에게 수고했다고 말해 주는 노래',
      '시험이 끝나고 친구들과 해방감을 느끼는 신나는 노래',
      '새벽까지 불 켜진 독서실에서 꿈을 놓지 않는 노래',
    ],
  },
  {
    id: 'christmas', name: '크리스마스', peak: fixed(12, 25), before: 24, after: 0,
    items: [
      '크리스마스 이브에 연인과 함께 걷는 설레는 겨울 노래',
      '반짝이는 트리 앞에서 가족과 모여 부르는 따뜻한 노래',
      '눈 오는 크리스마스에 혼자여도 괜찮다고 위로하는 노래',
      '크리스마스 선물처럼 찾아온 사랑을 노래하는 캐럴풍 노래',
    ],
  },
  {
    id: 'yearend', name: '연말', peak: fixed(12, 31), before: 11, after: 0,
    items: [
      '한 해의 마지막 날 수고한 나를 안아 주는 노래',
      '연말 모임에서 친구들과 건배하며 신나게 부르는 노래',
      '올해 있었던 일들을 돌아보며 감사하는 노래',
      '종소리와 함께 새로운 시작을 기다리는 노래',
    ],
  },
  {
    id: 'newyear', name: '새해', peak: fixed(1, 1), before: 0, after: 9,
    items: [
      '새해 첫 일출을 바라보며 다짐하는 희망찬 노래',
      '올해는 꼭 이루겠다고 목표를 외치는 힘찬 노래',
      '새해 복 많이 받으라고 안부를 전하는 따뜻한 노래',
      '새 다이어리를 펴며 설레는 마음을 담은 노래',
    ],
  },
]

/** 계절·기념일과 상관없이 늘 어울리는 문구 */
const EVERGREEN_ITEMS = [
  '퇴근길에 듣고 싶은 신나는 노래',
  '친구의 생일을 축하하며 함께 부르는 노래',
  '시험·면접을 앞둔 나에게 힘이 되어 주는 응원 노래',
  '비 오는 날 헤어진 연인을 그리워하는 노래',
  '엄마에게 전하는 고마운 마음을 담은 노래',
  '아침에 눈 떴을 때 기분 좋게 하루를 시작하는 노래',
  '오랜 친구와 추억을 되새기며 웃는 노래',
  '새로운 도전을 앞둔 나에게 보내는 용기의 노래',
]

const TOTAL = 6
const EVENT_SLOTS = 3
const SEASON_SLOTS_WITH_EVENT = 2

/** 한국 시간 기준 연·월·일 */
function kstYmd(date: Date): [number, number, number] {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
  const [y, m, d] = p.split('-').map(Number)
  return [y, m, d]
}

const dayNum = (y: number, m: number, d: number) => Math.floor(Date.UTC(y, m - 1, d) / 86400000)

export function seasonOf(month: number): Season {
  if (month >= 3 && month <= 5) return 'spring'
  if (month >= 6 && month <= 8) return 'summer'
  if (month >= 9 && month <= 11) return 'autumn'
  return 'winter'
}

/** 오늘 창 안에 드는 기념일(당일에 가까운 순) */
export function activeEvents(date: Date): EasyEvent[] {
  const [y, m, d] = kstYmd(date)
  const today = dayNum(y, m, d)
  const hits: { e: EasyEvent; dist: number }[] = []
  for (const e of EASY_EVENTS) {
    for (const yr of [y - 1, y, y + 1]) {
      const pk = e.peak(yr)
      if (!pk) continue
      const diff = dayNum(yr, pk[0], pk[1]) - today // 양수면 앞으로 남은 날
      if (diff <= e.before && diff >= -e.after) { hits.push({ e, dist: Math.abs(diff) }); break }
    }
  }
  return hits.sort((a, b) => a.dist - b.dist).map((h) => h.e)
}

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffled<T>(items: readonly T[], rnd: () => number): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** 오늘(한국 기준)의 추천 칩 6개. 같은 날에는 항상 같은 결과. */
export function pickEasyPrompts(date: Date = new Date()): string[] {
  const [y, m, d] = kstYmd(date)
  const rnd = mulberry32(y * 10000 + m * 100 + d)
  const events = activeEvents(date)
  const out: string[] = []
  const used = new Set<string>()
  const take = (list: string[], n: number) => {
    for (const s of shuffled(list, rnd)) {
      if (n <= 0) break
      if (used.has(s)) continue
      used.add(s); out.push(s); n--
    }
  }

  if (events.length > 0) {
    // 가까운 기념일부터 한 줄씩 돌아가며 3개까지(기념일이 하나면 그 기념일에서 3개)
    const pools = events.map((e) => shuffled(e.items, rnd))
    let i = 0
    while (out.length < EVENT_SLOTS && pools.some((p) => p.length > 0)) {
      const pool = pools[i % pools.length]
      const s = pool.shift()
      if (s && !used.has(s)) { used.add(s); out.push(s) }
      i++
    }
    take(SEASON_ITEMS[seasonOf(m)], SEASON_SLOTS_WITH_EVENT)
  } else {
    take(SEASON_ITEMS[seasonOf(m)], TOTAL - 2)
  }
  take(EVERGREEN_ITEMS, TOTAL - out.length)
  return out
}
