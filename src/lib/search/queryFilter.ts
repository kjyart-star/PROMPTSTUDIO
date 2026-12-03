/**
 * 검색어 기록·노출 최소 필터 — 개인정보처럼 보이는 값과 욕설, 주소·도배는 저장도 노출도 하지 않는다.
 * 쓰기(/api/search/log)와 읽기(인기 검색어) 양쪽에서 같은 함수로 거른다.
 */
const RESERVED = new Set(['popular-albums', 'latest-albums', 'recommended-tracks', 'latest-tracks'])
const BAD = ['씨발', '시발', 'ㅅㅂ', '병신', '개새끼', '좆', '지랄', 'fuck', 'shit', 'bitch', 'porn', '야동']

/** 욕설 포함 여부 — 커뮤니티 글·댓글 필터도 같은 목록을 쓴다 */
export function hasBadWord(text: string): boolean {
  const t = text.normalize('NFC').toLowerCase()
  return BAD.some((w) => t.includes(w))
}

export function normalizeQuery(raw: unknown): string {
  return typeof raw === 'string' ? raw.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase() : ''
}

/** 기록·노출해도 되는 검색어면 정규화한 값, 아니면 null */
export function safeSearchQuery(raw: unknown): string | null {
  const q = normalizeQuery(raw)
  if (q.length < 2 || q.length > 30) return null
  if (RESERVED.has(q)) return null
  if (/[@<>{}\\]|https?:|www\.|\.(com|net|kr|io|app)\b/.test(q)) return null // 이메일·주소·태그
  if ((q.match(/\d/g) || []).length >= 6) return null // 전화번호·주민번호·카드번호 꼴
  if (/(.)\1{4,}/.test(q)) return null // 같은 글자 도배
  if (BAD.some((w) => q.includes(w))) return null
  return q
}
