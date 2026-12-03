import { MONETIZATION } from './config'
import { sanitizeCategories } from '@/lib/charts/categories'
import { checkUploadDuration, checkUploadFile, sanitizeAiCredit, SHA256_RE } from './uploadRules'

/**
 * 업로드 자동 심사 엔진(사람 없이 규칙으로). 결과 3단계:
 *  pass   — 자동 통과(올린 사람이 미리 듣고 공개)
 *  reject — 자동 반려(사유를 사용자 말로 안내, 고쳐서 다시 올리기·이의 제기 1회)
 *  hold   — 보류(공개 안 됨, 관리자 대기 목록)
 * 키워드 목록은 시작 값이다 — 운영하면서 늘린다(docs/creator-settlement-policy-draft.md §8).
 */
export type Reason = { code: string; message: string }
export type Verdict = 'pass' | 'reject' | 'hold'
export type ReviewInput = {
  ext: unknown
  size: unknown
  durationSec: unknown
  loudness: { peak?: unknown; rms?: unknown } | null | undefined // 클라이언트가 디코드해 잰 값(0~1)
  sha256: unknown
  title: unknown
  lyrics: unknown
  notes?: unknown
  tags?: unknown
  genre?: unknown
  categories: unknown
  aiTools: unknown
  aiCredit: unknown
  consentRights: unknown
  consentOriginal: unknown
  coverKind: unknown // 'default' | 'song'
  recentTitles?: string[] // 이 사용자가 최근 24시간 안에 올린 제목
  recentCount?: number // 최근 24시간 올린 수
}
export type ReviewResult = { verdict: Verdict; reasons: Reason[] }

// ── 내용 필터(시작 목록) ──
const PROFANITY = ['씨발', '시발', 'ㅅㅂ', '병신', '개새끼', '좆', '지랄', 'fuck', 'shit', 'bitch']
const HATE = ['한남충', '김치녀', '맘충', '일베', '틀딱', '장애인새끼', '짱깨', '쪽바리', 'nigger', 'faggot']
const ADULT = ['야동', '포르노', '섹스', '성인용', 'porn', 'xxx', '19금']
const PII = [
  /\b01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}\b/, // 휴대전화
  /\b\d{6}[-\s]?[1-4]\d{6}\b/, // 주민등록번호 모양
  /[\w.+-]+@[\w-]+\.[\w.-]+/, // 이메일
]
const URL_RE = /(https?:\/\/|www\.|\.com\b|\.kr\b|t\.me\/|카톡\s*(아이디|id))/i
// 기성 가수·곡 사칭 의심(제목·설명에 들어 있으면 보류) — 운영하며 늘린다
const KNOWN_ARTISTS = ['bts', '방탄소년단', '블랙핑크', 'blackpink', 'newjeans', '뉴진스', '아이유', 'iu', '세븐틴', '에스파', 'aespa', '임영웅', '태연', '트와이스', 'twice', '르세라핌', 'le sserafim', '아이브', 'ive', '지드래곤', '싸이', '박효신', '성시경', '테일러 스위프트', 'taylor swift', 'bruno mars', 'the weeknd', 'ariana grande', 'billie eilish', 'drake', 'ed sheeran', 'adele']
const COVER_WORDS = ['cover', '커버', '리메이크', 'remake', 'remix', '리믹스', 'ai cover', 'feat. 실존', '목소리 변환', '보이스 체인지', 'voice clone', 'ver.', '(원곡']

const norm = (v: unknown, max: number): string => (typeof v === 'string' ? v : '').replace(/\s+/g, ' ').trim().slice(0, max)
const lc = (s: string) => s.toLowerCase().replace(/\s+/g, '')
const has = (hay: string, words: string[]) => {
  const low = hay.toLowerCase()
  return words.find((w) => {
    // 짧은 영문 이름(iu·ive·bts)은 단어 경계로만 맞춘다 — 「premium」 같은 단어에 걸리지 않게
    if (/^[a-z]{1,5}$/i.test(w)) return new RegExp(`(^|[^a-z])${w}([^a-z]|$)`).test(low)
    return lc(hay).includes(lc(w))
  })
}

export function reviewUpload(i: ReviewInput): ReviewResult {
  const reject: Reason[] = []
  const hold: Reason[] = []
  const U = MONETIZATION.upload

  // 1) 기술 — 형식·길이·무음/저음량·중복 해시
  const f = checkUploadFile(i.ext, i.size)
  if (!f.ok) reject.push({ code: 'file', message: f.error })
  else {
    const d = checkUploadDuration(i.durationSec, i.size as number)
    if (!d.ok) reject.push({ code: 'duration', message: d.error })
  }
  if (typeof i.sha256 !== 'string' || !SHA256_RE.test(i.sha256)) reject.push({ code: 'hash', message: '파일 확인값을 만들지 못했어요. 다시 올려 주세요.' })
  const peak = Number(i.loudness?.peak)
  const rms = Number(i.loudness?.rms)
  if (!Number.isFinite(peak) || !Number.isFinite(rms)) reject.push({ code: 'silence-unknown', message: '소리 크기를 확인하지 못했어요. 파일이 깨졌는지 확인하고 다시 올려 주세요.' })
  else if (peak < 0.01) reject.push({ code: 'silent', message: '거의 소리가 없는 파일이에요. 곡이 제대로 들어 있는지 확인해 주세요.' })
  else if (rms < 0.005) reject.push({ code: 'too-quiet', message: '소리가 너무 작아요. 마스터링으로 음량을 맞춘 뒤 다시 올려 주세요.' })

  // 2) 권리 — 동의 2개 필수, 사칭·커버 의심
  if (i.consentRights !== true) reject.push({ code: 'consent-rights', message: '이 곡을 올릴 권리가 나에게 있고 AI 도구 약관상 공개·상업 이용이 허용된다는 항목에 체크해 주세요.' })
  if (i.consentOriginal !== true) reject.push({ code: 'consent-original', message: '타인의 저작물·목소리를 도용한 곡이 아니라는 항목에 체크해 주세요.' })

  const title = norm(i.title, 200)
  const lyrics = norm(i.lyrics, 20000)
  const notes = norm(i.notes, 2000)
  const tags = Array.isArray(i.tags) ? i.tags.filter((t): t is string => typeof t === 'string').join(' ') : ''
  if (!title) reject.push({ code: 'title', message: '곡 제목을 입력해 주세요.' })
  const meta = `${title} ${notes} ${tags} ${norm(i.genre, 100)}`
  const ca = has(meta, COVER_WORDS)
  if (ca) hold.push({ code: 'cover-word', message: `제목이나 설명에 「${ca}」 표기가 있어 운영팀이 확인해요. 커버·리메이크 곡은 공개되지 않을 수 있어요.` })
  const ar = has(meta, KNOWN_ARTISTS)
  if (ar) hold.push({ code: 'known-artist', message: `제목이나 설명에 실존 가수·곡 이름(「${ar}」)이 있어 운영팀이 확인해요.` })

  // 3) 내용 — 욕설·혐오·성인·개인정보(제목·가사·설명·태그)
  const content = `${meta} ${lyrics}`
  const pf = has(content, PROFANITY)
  if (pf) reject.push({ code: 'profanity', message: '제목·가사·설명에 욕설이 들어 있어요. 해당 표현을 고쳐서 다시 올려 주세요.' })
  const ht = has(content, HATE)
  if (ht) reject.push({ code: 'hate', message: '특정 집단을 비하하는 표현이 들어 있어요. 고쳐서 다시 올려 주세요.' })
  const ad = has(content, ADULT)
  if (ad) reject.push({ code: 'adult', message: '성인용 내용으로 보이는 표현이 있어요. 쿠키뮤직은 전체 이용가 곡만 받아요.' })
  if (PII.some((r) => r.test(content))) reject.push({ code: 'pii', message: '전화번호·이메일·주민등록번호처럼 보이는 개인정보가 들어 있어요. 지우고 다시 올려 주세요.' })
  if (i.coverKind !== 'default' && i.coverKind !== 'song') reject.push({ code: 'cover', message: '커버 이미지는 기본 이미지 또는 내 곡의 커버만 쓸 수 있어요.' })

  // 4) 메타 — 도배·카테고리 오용
  if (/(.)\1{7,}/.test(title) || title.length > 100) reject.push({ code: 'title-spam', message: '제목이 너무 길거나 같은 글자가 반복돼요. 제목을 정리해 주세요.' })
  if (URL_RE.test(`${title} ${notes} ${tags}`)) reject.push({ code: 'ad-link', message: '제목·설명에 링크나 연락처가 들어 있어요. 홍보 문구는 빼 주세요.' })
  if (i.recentTitles?.some((t) => lc(t) === lc(title)) && title) reject.push({ code: 'dup-title', message: '같은 제목의 곡을 방금 올렸어요. 다른 제목으로 올려 주세요.' })
  if (Array.isArray(i.categories) && i.categories.length > 2) reject.push({ code: 'categories', message: '상황 카테고리는 최대 2개까지 고를 수 있어요.' })
  else if (Array.isArray(i.categories) && i.categories.length > 0 && sanitizeCategories(i.categories).length === 0) reject.push({ code: 'categories', message: '고를 수 없는 상황 카테고리예요.' })
  if (!sanitizeAiCredit(i.aiCredit)) reject.push({ code: 'ai-credit', message: '보컬·작사·작곡이 AI인지 사람인지 골라 주세요.' })
  if (Array.isArray(i.aiTools) && i.aiTools.length > U.maxAiTools) reject.push({ code: 'ai-tools', message: `쓴 AI 도구는 최대 ${U.maxAiTools}개까지 적을 수 있어요.` })
  if ((i.recentCount ?? 0) >= U.dailyLimit) reject.push({ code: 'daily-limit', message: `하루에 올릴 수 있는 곡은 ${U.dailyLimit}곡이에요. 내일 다시 올려 주세요.` })

  if (reject.length) return { verdict: 'reject', reasons: reject }
  if (hold.length) return { verdict: 'hold', reasons: hold }
  return { verdict: 'pass', reasons: [] }
}
