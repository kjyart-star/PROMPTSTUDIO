/**
 * APIPASS 의 suno/generate · suno/cover 가 받는 값들.
 * 생성 탭과 커버 탭이 같은 목록을 쓰도록 여기 한 곳에만 둔다 —
 * 다음 버전이 나오면 이 파일만 고치면 된다.
 * 출처: https://apipass.dev/model/suno/suno_generate · /suno_cover (2026-12-04 재확인: V6 계열만 허용, V4~V5_5 는 kie.ai 문서에서 Discontinued)
 * kie.ai: https://docs.kie.ai/suno-api/generate-music · /upload-and-cover-audio
 */

export const SUNO_MODEL_VERSIONS = [
  { value: 'V6', label: 'Suno V6' },
  { value: 'V6_MINI', label: 'Suno V6 Mini' },
  { value: 'V6_WILD', label: 'Suno V6 Wild' },
] as const

export type SunoModelVersion = (typeof SUNO_MODEL_VERSIONS)[number]['value']

/** 최신 버전이 기본값이다. */
export const SUNO_DEFAULT_MODEL_VERSION: SunoModelVersion = 'V6'

/**
 * 화면이나 지난 기록에서 온 값을 문서가 받는 표기로 맞춘다.
 * 예전 기록의 V5_5·V5·V4 계열이나 소문자 'v5' 는 은퇴한 값이라 최신 기본값(V6)으로 되돌린다.
 */
export function normalizeSunoModelVersion(raw: unknown): SunoModelVersion {
  const value = String(raw ?? '').toUpperCase().replace(/[.\-\s]/g, '_')
  const hit = SUNO_MODEL_VERSIONS.find((v) => v.value === value)
  return hit ? hit.value : SUNO_DEFAULT_MODEL_VERSION
}

/** 문서는 'm' / 'f' 만 받는다. 화면은 Male/Female 로 고르기도 한다. */
export function normalizeVocalGender(raw: unknown): 'm' | 'f' | undefined {
  const value = String(raw ?? '').trim().toLowerCase()
  if (value.startsWith('m')) return 'm'
  if (value.startsWith('f')) return 'f'
  return undefined
}

/** styleWeight · weirdnessConstraint · audioWeight 는 0~1 이다. */
export function clampSunoWeight(raw: unknown, fallback: number): number {
  const n = Number(raw)
  if (!Number.isFinite(n)) return fallback
  return Math.min(1, Math.max(0, n))
}
