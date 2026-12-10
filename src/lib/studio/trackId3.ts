import { TRACK_METHOD_LABEL, type TrackMethod, type TrackProvenance } from './trackProvenance'

/** 내려받기 URL 쿼리에서 근거 값을 읽는다. 형식이 틀리면 null — 그 값은 태그에 넣지 않는다. */
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/
const METHODS: TrackMethod[] = ['studio', 'upload', 'cover', 'mastering']

export function parseTrackProvenanceParams(params: URLSearchParams): TrackProvenance | null {
  const trackId = params.get('trackId') ?? ''
  if (!ID_RE.test(trackId)) return null
  const created = params.get('created') ?? ''
  const time = created ? Date.parse(created) : NaN
  const method = params.get('method') as TrackMethod | null
  return {
    trackId,
    createdAt: Number.isNaN(time) ? null : new Date(time).toISOString(),
    method: method && METHODS.includes(method) ? method : null,
  }
}

export function provenanceToParams(p: TrackProvenance): Record<string, string> {
  const out: Record<string, string> = { trackId: p.trackId }
  if (p.createdAt) out.created = p.createdAt
  if (p.method) out.method = p.method
  return out
}

/**
 * MP3 ID3 태그 — COMM(주석, 한국어 사람이 읽는 줄)과 사용자 정의 TXXX 두 벌.
 * node-id3 의 write 입력 형식과 그대로 맞는다.
 */
export function buildTrackId3Tags(p: TrackProvenance) {
  const lines: string[] = []
  if (p.method) lines.push(`만든 방법: ${TRACK_METHOD_LABEL[p.method].ko}`)
  if (p.createdAt) lines.push(`만든 시각: ${p.createdAt}`)
  lines.push(`곡 고유번호: ${p.trackId}`)

  const userDefinedText = [{ description: 'CookieMusic-Track-ID', value: p.trackId }]
  if (p.createdAt) userDefinedText.push({ description: 'CookieMusic-Created', value: p.createdAt })
  if (p.method) userDefinedText.push({ description: 'CookieMusic-Method', value: p.method })

  return {
    comment: { language: 'kor', text: lines.join('\n') },
    userDefinedText,
  }
}
