/**
 * 곡 태그 — 새 입력 없이 이미 있는 스타일/장르 값에서 뽑는다.
 * 곡의 스타일 문구(prompt)를 쉼표·세미콜론·슬래시·줄바꿈으로 나눈 낱말과 장르가 태그가 된다.
 * 가사처럼 긴 문장·대괄호 지시어는 버리고, 대소문자만 다른 것은 하나로 합친다. 최대 8개.
 */
export const MAX_TAGS = 8
const MAX_TAG_LEN = 24

/** 태그 주소(/tags/<태그>)로 안전한 값인지 — 쿼리 문법 문자·제어문자·너무 긴 값은 받지 않는다. */
export function isSafeTag(tag: string): boolean {
  return tag.length > 0 && tag.length <= MAX_TAG_LEN && !/[%_\\,()*"'`<>{}[\]|;\n\r\t]/.test(tag)
}

function clean(raw: unknown): string[] {
  if (typeof raw !== 'string') return []
  return raw
    .split(/[,;/\n]+/)
    .map((s) => s.trim().replace(/^#+/, '').trim())
    .filter((s) => s && isSafeTag(s) && !/^\d+$/.test(s))
}

export function deriveTags(input: { genre?: unknown; prompt?: unknown; form?: { genre?: unknown; style?: unknown } | null }): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  const sources = [input.genre, input.form?.genre, input.prompt, input.form?.style]
  for (const src of sources) {
    for (const t of clean(src)) {
      const key = t.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      out.push(t)
      if (out.length >= MAX_TAGS) return out
    }
  }
  return out
}

export const tagHref = (tag: string) => `/tags/${encodeURIComponent(tag)}`
