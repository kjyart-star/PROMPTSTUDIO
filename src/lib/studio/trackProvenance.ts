/**
 * 곡 생성 근거 — 곡 데이터에 실제로 남아 있는 값만 쓴다.
 * 값이 없으면 null 을 돌려주고, 화면·ID3 는 그 줄을 아예 만들지 않는다.
 * (결제 여부는 곡 데이터로 판별할 수 없어 여기서 다루지 않는다.)
 */

export type TrackMethod = 'studio' | 'upload' | 'cover' | 'mastering'

export const TRACK_METHOD_LABEL: Record<TrackMethod, { ko: string; ja: string; en: string }> = {
  studio: { ko: '스튜디오 생성', ja: 'スタジオ生成', en: 'Studio' },
  upload: { ko: '직접 올린 곡', ja: '直接アップロード', en: 'Uploaded' },
  cover: { ko: '커버 생성', ja: 'カバー生成', en: 'Cover' },
  mastering: { ko: '마스터링본', ja: 'マスタリング版', en: 'Mastered' },
}

/** 곡 객체에서 쓰는 필드만 — 실제 곡 타입은 호출하는 쪽에 그대로 둔다. */
export interface TrackLike {
  id?: unknown
  created_at?: unknown
  form?: Record<string, unknown> | null
}

export interface TrackProvenance {
  trackId: string
  /** ISO 8601 문자열 — 없거나 잘못되면 null */
  createdAt: string | null
  method: TrackMethod | null
}

/** form.kind 로 만든 방법을 가린다. kind 가 없으면 「음악 생성」 폼이 남긴 값(prompt·style·modelProvider)으로만 스튜디오 생성을 인정한다. */
export function getTrackMethod(track: TrackLike | null | undefined): TrackMethod | null {
  const form = track?.form
  if (!form || typeof form !== 'object') return null
  if (form.kind === 'upload' || form.kind === 'cover' || form.kind === 'mastering') return form.kind
  if (typeof form.prompt === 'string' || typeof form.style === 'string' || typeof form.modelProvider === 'string') {
    return 'studio'
  }
  return null
}

export function getTrackProvenance(track: TrackLike | null | undefined): TrackProvenance | null {
  const trackId = typeof track?.id === 'string' ? track.id.trim() : ''
  if (!trackId) return null
  const time = typeof track?.created_at === 'string' ? Date.parse(track.created_at) : NaN
  return {
    trackId,
    createdAt: Number.isNaN(time) ? null : new Date(time).toISOString(),
    method: getTrackMethod(track),
  }
}

/** 화면용 날짜·시각 — 보는 사람 시간대 기준. */
export function formatProvenanceTime(iso: string, uiLanguage: string): string {
  const locale = uiLanguage === 'KO' ? 'ko-KR' : uiLanguage === 'JA' ? 'ja-JP' : 'en-US'
  return new Date(iso).toLocaleString(locale, {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  })
}
