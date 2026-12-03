/**
 * 곡 상세의 「만든 도구·크레딧」 표기. 값이 있는 것만 돌려준다(없으면 해당 줄을 그리지 않는다).
 * - 만든 도구: 쿠키뮤직 안에서 만든 곡(Suno 작업 번호가 있는 곡)은 자동으로 Suno. 직접 올린 곡은 form.ai_tools(문자열 배열)가 있을 때만.
 * 서버에서만 부른다 — 작업 번호 같은 내부 값은 결과에 담지 않는다.
 */
export interface TrackCredits {
  tools: string[]
  madeHere: boolean
  lyricist: string
  composer: string
  arranger: string
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 80) : '')

export function trackCredits(row: { suno_task_id?: unknown; form?: any } | null | undefined): TrackCredits {
  const form = row?.form && typeof row.form === 'object' ? row.form : {}
  const tools: string[] = []
  const madeHere = typeof row?.suno_task_id === 'string' && row.suno_task_id.length > 0 && form.source !== 'upload'
  if (madeHere) tools.push('Suno')
  if (Array.isArray(form.ai_tools)) {
    for (const t of form.ai_tools.slice(0, 5)) {
      const s = str(t)
      if (s && !tools.some((x) => x.toLowerCase() === s.toLowerCase())) tools.push(s)
    }
  }
  return { tools, madeHere, lyricist: str(form.lyricist), composer: str(form.composer), arranger: str(form.arranger) }
}

export const hasCredits = (c: TrackCredits) => c.tools.length > 0 || !!(c.lyricist || c.composer || c.arranger)
