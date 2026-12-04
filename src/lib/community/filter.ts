import { hasBadWord } from '@/lib/search/queryFilter'

/**
 * 글·댓글 내용 검사 — 통과하면 null, 막히면 사용자에게 보여 줄 한 줄 사유.
 * 욕설 목록은 인기 검색어 필터(queryFilter)와 같은 것을 쓴다.
 */
const ALLOWED_HOSTS = ['cookieplay.app', 'suno.com']

const PHONE = /(?<!\d)(01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}|0\d{1,2}[-\s.]\d{3,4}[-\s.]\d{4})(?!\d)/
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/
const RRN = /(?<!\d)\d{6}[-\s]?[1-4]\d{6}(?!\d)/
const ADDRESS = /[가-힣]+(?:시|도)\s*[가-힣]+(?:구|군|시)\s*[가-힣0-9]+(?:로|길|동|읍|면)\s*\d+/
const URL_LIKE = /(?:https?:\/\/|www\.)[^\s]+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|kr|io|app|co|me|xyz|link|ly|gl|be|tv|org|shop|store|site|online)\b(?:\/[^\s]*)?/gi

export function externalLinks(text: string): string[] {
  const out: string[] = []
  for (const m of text.match(URL_LIKE) ?? []) {
    const host = m.replace(/^https?:\/\//i, '').replace(/^www\./i, '').split(/[/?#]/)[0].toLowerCase()
    if (!ALLOWED_HOSTS.some((h) => host === h || host.endsWith('.' + h))) out.push(m)
  }
  return out
}

export function checkContent(text: string): string | null {
  const t = text.normalize('NFC')
  if (hasBadWord(t)) return '욕설이 들어 있어서 올릴 수 없어요.'
  if (PHONE.test(t) || EMAIL.test(t) || RRN.test(t) || ADDRESS.test(t)) return '전화번호·이메일·주소 같은 개인정보는 올릴 수 없어요.'
  if (externalLinks(t).length > 0) return '외부 링크는 올릴 수 없어요. 내 곡은 「내 곡 들어봐요」로 붙여 주세요.'
  if (/(.)\1{9,}/.test(t) || /(\S{2,})(?:\s*\1){5,}/.test(t)) return '같은 글자·문구가 반복돼 도배로 보여요.'
  if (/(맞스밍|맞팔\s*스밍|품앗이|스밍\s*(?:교환|품앗이|모집)|서로\s*재생)/.test(t)) return '맞스밍·품앗이 모집은 금지예요.'
  return null
}

export function normalizeText(raw: unknown, max: number): string {
  if (typeof raw !== 'string') return ''
  // 일반 텍스트만: 제어문자 제거, 줄바꿈 정리(HTML 은 저장도 출력도 하지 않고 React 가 이스케이프한다)
  return raw.normalize('NFC').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\n{4,}/g, '\n\n\n').trim().slice(0, max)
}
