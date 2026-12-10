/**
 * 가사 영상용 웹폰트 목록(전부 Google Fonts · OFL). 장면이 쓰는 폰트만 골라 불러온다.
 * 한글이 없는 서체는 뒤에 기본 고딕이 이어지도록 스택을 만든다.
 */
const BASE = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", system-ui, sans-serif'

interface FontDef { css: string; gf: string; label: string; weights: number[]; serif?: boolean }

/** key → 정의. gf 는 css2 주소의 family 값 */
export const FONT_CATALOG = {
  blackhan: { css: 'Black Han Sans', gf: 'Black+Han+Sans', label: '굵은 간판체', weights: [400] },
  dohyeon: { css: 'Do Hyeon', gf: 'Do+Hyeon', label: '또렷한 제목체', weights: [400] },
  jua: { css: 'Jua', gf: 'Jua', label: '둥근 글씨', weights: [400] },
  gowunbatang: { css: 'Gowun Batang', gf: 'Gowun+Batang:wght@400;700', label: '단정한 바탕체', weights: [400, 700], serif: true },
  gowundodum: { css: 'Gowun Dodum', gf: 'Gowun+Dodum', label: '부드러운 돋움', weights: [400] },
  himelody: { css: 'Hi Melody', gf: 'Hi+Melody', label: '귀여운 손글씨', weights: [400] },
  songmyung: { css: 'Song Myung', gf: 'Song+Myung', label: '옛 명조', weights: [400], serif: true },
  eastsea: { css: 'East Sea Dokdo', gf: 'East+Sea+Dokdo', label: '거친 붓글씨', weights: [400] },
  gaegu: { css: 'Gaegu', gf: 'Gaegu:wght@300;400;700', label: '편한 손글씨', weights: [400, 700] },
  sunflower: { css: 'Sunflower', gf: 'Sunflower:wght@300;500;700', label: '산뜻한 고딕', weights: [300, 500, 700] },
  yeonsung: { css: 'Yeon Sung', gf: 'Yeon+Sung', label: '레트로 붓글씨', weights: [400] },
  singleday: { css: 'Single Day', gf: 'Single+Day', label: '낙서체', weights: [400] },
  cutefont: { css: 'Cute Font', gf: 'Cute+Font', label: '만화체', weights: [400] },
  dokdo: { css: 'Dokdo', gf: 'Dokdo', label: '마커 글씨', weights: [400] },
  poorstory: { css: 'Poor Story', gf: 'Poor+Story', label: '아기자기 손글씨', weights: [400] },
  gugi: { css: 'Gugi', gf: 'Gugi', label: '각진 장식체', weights: [400] },
  brush: { css: 'Nanum Brush Script', gf: 'Nanum+Brush+Script', label: '붓글씨', weights: [400] },
  pen: { css: 'Nanum Pen Script', gf: 'Nanum+Pen+Script', label: '펜글씨', weights: [400] },
  stylish: { css: 'Stylish', gf: 'Stylish', label: '스타일리시', weights: [400] },
  kirang: { css: 'Kirang Haerang', gf: 'Kirang+Haerang', label: '으스스한 글씨', weights: [400] },
  diphylleia: { css: 'Diphylleia', gf: 'Diphylleia', label: '고풍 명조', weights: [400], serif: true },
  hahmlet: { css: 'Hahmlet', gf: 'Hahmlet:wght@300;600;800', label: '모던 명조', weights: [300, 600, 800], serif: true },
  notoserif: { css: 'Noto Serif KR', gf: 'Noto+Serif+KR:wght@300;500;700;900', label: '명조', weights: [300, 500, 700, 900], serif: true },
  notosans: { css: 'Noto Sans KR', gf: 'Noto+Sans+KR:wght@300;500;900', label: '고딕', weights: [300, 500, 900] },
  bagel: { css: 'Bagel Fat One', gf: 'Bagel+Fat+One', label: '통통한 제목체', weights: [400] },
  gasoek: { css: 'Gasoek One', gf: 'Gasoek+One', label: '두꺼운 제목체', weights: [400] },
  dongle: { css: 'Dongle', gf: 'Dongle:wght@300;400;700', label: '동글 손글씨', weights: [300, 400, 700] },
  gamja: { css: 'Gamja Flower', gf: 'Gamja+Flower', label: '감자꽃체', weights: [400] },
  orbit: { css: 'Orbit', gf: 'Orbit', label: '기하 고딕', weights: [400] },
  bw: { css: 'Black And White Picture', gf: 'Black+And+White+Picture', label: '흑백사진체', weights: [400] },
  dela: { css: 'Dela Gothic One', gf: 'Dela+Gothic+One', label: '굵은 일본풍', weights: [400] },
  zenmaru: { css: 'Zen Maru Gothic', gf: 'Zen+Maru+Gothic:wght@400;700', label: '둥근 일본풍', weights: [400, 700] },
  reggae: { css: 'Reggae One', gf: 'Reggae+One', label: '묵직한 일본풍', weights: [400] },
  bebas: { css: 'Bebas Neue', gf: 'Bebas+Neue', label: '좁은 대문자', weights: [400] },
  pacifico: { css: 'Pacifico', gf: 'Pacifico', label: '흘림 영문', weights: [400] },
  creepster: { css: 'Creepster', gf: 'Creepster', label: '호러 영문', weights: [400] },
  monoton: { css: 'Monoton', gf: 'Monoton', label: '네온 라인 영문', weights: [400] },
  playfair: { css: 'Playfair Display', gf: 'Playfair+Display:ital,wght@0,500;0,800;1,500', label: '클래식 영문', weights: [500, 800], serif: true },
  orbitron: { css: 'Orbitron', gf: 'Orbitron:wght@500;800', label: '미래 영문', weights: [500, 800] },
  special: { css: 'Special Elite', gf: 'Special+Elite', label: '타자기 영문', weights: [400] },
  marker: { css: 'Permanent Marker', gf: 'Permanent+Marker', label: '매직펜 영문', weights: [400] },
  cinzel: { css: 'Cinzel', gf: 'Cinzel:wght@500;800', label: '고전 대문자', weights: [500, 800], serif: true },
  abril: { css: 'Abril Fatface', gf: 'Abril+Fatface', label: '포스터 영문', weights: [400], serif: true },
  lobster: { css: 'Lobster', gf: 'Lobster', label: '레트로 흘림', weights: [400] },
} as const satisfies Record<string, FontDef>

export type FontKey = keyof typeof FONT_CATALOG

export const fontStack = (k: FontKey): string => {
  const d: FontDef = FONT_CATALOG[k]
  return `"${d.css}", ${d.serif ? '"Noto Serif KR", serif' : BASE}`
}

/** 글자 탭·요소 패널에서 고를 수 있는 추가 글꼴 */
export const EXTRA_FONTS = [
  { id: 'display', key: 'blackhan', label: '굵은 간판체' },
  { id: 'bold', key: 'dohyeon', label: '또렷한 제목체' },
  { id: 'round', key: 'jua', label: '둥근 글씨' },
  { id: 'batang', key: 'gowunbatang', label: '단정한 바탕체' },
  { id: 'brush', key: 'brush', label: '붓글씨' },
  { id: 'dokdo', key: 'eastsea', label: '거친 붓글씨' },
  { id: 'cute', key: 'himelody', label: '귀여운 손글씨' },
  { id: 'retro', key: 'yeonsung', label: '레트로 붓글씨' },
] as const satisfies readonly { id: string; key: FontKey; label: string }[]
export type ExtraFontId = (typeof EXTRA_FONTS)[number]['id']

export const EXTRA_FONT_STACK: Record<ExtraFontId, string> = Object.fromEntries(EXTRA_FONTS.map(f => [f.id, fontStack(f.key)])) as Record<ExtraFontId, string>
export const extraFontKey = (id: string): FontKey | null => (EXTRA_FONTS.find(f => f.id === id)?.key ?? null)

/** 글꼴 고르기 목록(글자 탭·요소 패널 공용) */
export const FONT_CHOICES: [string, string][] = [['auto', '템플릿 기본'], ['serif', '명조'], ['sans', '고딕'], ['hand', '손글씨'], ...EXTRA_FONTS.map(f => [f.id, f.label] as [string, string])]
