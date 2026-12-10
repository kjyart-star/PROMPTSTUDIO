/**
 * 곡 도구(연장·구간 다시 만들기·스타일 바꾸기·보컬 추가·반주 추가) 보조 — 순수 함수만 둔다(테스트 쉬움).
 * 모두 APIPASS 전용이다(kie 에는 없다). 요청 모양은 문서를 그대로 따른다:
 *   https://apipass.dev/model/suno/suno_extend · _replace-section · _cover-generate · _add-vocals · _add-instrumental (2026-12-10)
 */
import type { ApipassOpModel } from '@/lib/suno/channel' // 타입만 — channel.ts 는 서버 전용이라 값으로 가져오면 브라우저 번들이 깨진다
import { normalizeSunoModelVersion, normalizeVocalGender } from '@/lib/suno/versions'
import type { CreditAction } from '@/lib/credits/suite'

export type SunoOpKind = 'extend' | 'replace' | 'remix' | 'add_vocals' | 'add_instrumental'

/** 도구 → 크레딧 action. 스타일 바꾸기(remix)는 업로드 커버(music.cover)와 단가표 줄을 따로 둔다 — 값이 따로 움직일 수 있게. */
export const OP_ACTION: Record<SunoOpKind, CreditAction> = {
  extend: 'music.extend',
  replace: 'music.replace',
  remix: 'music.remix',
  add_vocals: 'music.add_vocals',
  add_instrumental: 'music.add_instrumental',
}

export const OP_MODEL: Record<SunoOpKind, ApipassOpModel> = {
  extend: 'suno/extend',
  replace: 'suno/replace-section',
  remix: 'suno/cover-generate',
  add_vocals: 'suno/add-vocals',
  add_instrumental: 'suno/add-instrumental',
}

export const OP_LABEL: Record<SunoOpKind, string> = {
  extend: '곡 연장',
  replace: '구간 다시 만들기',
  remix: '스타일 바꾸기',
  add_vocals: '보컬 추가',
  add_instrumental: '반주 추가',
}

export const MIN_REPLACE_SEC = 10
export const MAX_REPLACE_RATIO = 0.5
/** 공급사가 파일을 받아 갈 서명 주소의 유효 시간(초). 문서 요구는 만료되지 않은 공개 주소 — 여유 있게 6시간. */
export const SOURCE_URL_TTL_SEC = 6 * 3600

const NOT_A_SOURCE_KINDS = new Set(['cover', 'replace', 'remix', 'add_vocals', 'add_instrumental'])

export const isInstrumentalSong = (item: any): boolean => item?.form?.instrumentalOnly === true || item?.form?.instrumental === true

/** APIPASS 로 만든 생성·연장 결과이고 곡 id 가 남아 있는가 — 연장·구간 교체·스타일 바꾸기의 조건 */
export function hasApipassSource(item: any): boolean {
  if (!item?.audio_url || item.status !== 'completed') return false
  if (item.form?.source === 'upload') return false
  const task = String(item.suno_task_id || '')
  if (!task || task.startsWith('kie:')) return false
  if (NOT_A_SOURCE_KINDS.has(String(item.form?.kind || ''))) return false
  return typeof item.form?.suno_audio_id === 'string' && item.form.suno_audio_id.length > 0
}

/** 메뉴에 보일지 — 눌러 보고 실패하는 일이 없게 서버도 같은 함수로 거른다 */
export function opAvailable(item: any, kind: SunoOpKind): boolean {
  if (!item?.audio_url || item.status !== 'completed') return false
  if (kind === 'add_vocals') return isInstrumentalSong(item)
  if (kind === 'add_instrumental') return !isInstrumentalSong(item)
  return hasApipassSource(item)
}

export const UNSUPPORTED_MESSAGE = '이 곡은 지원하지 않아요. 이 사이트에서 새로 만든 곡부터 쓸 수 있어요.'

/** 구간 다시 만들기 범위 검사 — 문제 없으면 null, 있으면 사용자 문장 */
export function validateReplaceRange(start: number, end: number, durationSec: number): string | null {
  if (![start, end, durationSec].every(Number.isFinite) || durationSec <= 0) return '곡 길이를 확인하지 못했어요. 잠시 뒤 다시 열어 주세요.'
  if (start < 0 || end > durationSec + 0.01) return '구간이 곡 길이를 벗어났어요.'
  if (end - start < MIN_REPLACE_SEC) return `구간은 ${MIN_REPLACE_SEC}초 이상이어야 해요.`
  if (end - start > durationSec * MAX_REPLACE_RATIO + 0.001) return '구간은 곡 길이의 절반 이하여야 해요.'
  return null
}

/** 연장 지점 검사 */
export function validateContinueAt(at: number, durationSec: number): string | null {
  if (!Number.isFinite(at) || at <= 0) return '이어 만들 지점은 0초보다 뒤여야 해요.'
  if (Number.isFinite(durationSec) && durationSec > 0 && at > durationSec + 0.01) return '지점이 곡 길이를 벗어났어요.'
  return null
}

export interface OpParams {
  prompt?: string
  style?: string
  title?: string
  lyrics?: string
  negativeTags?: string
  modelVersion?: string
  vocalGender?: string
  instrumental?: boolean
  continueAt?: number
  start?: number
  end?: number
}

/** `apipass:xxx` → `xxx` (접두사가 없는 옛 id 는 그대로). 서버 channel.ts 의 parseTaskRef 와 같은 규칙 */
const taskIdOf = (taskRef: string) => (/^(apipass|kie):/.test(taskRef) ? taskRef.slice(taskRef.indexOf(':') + 1) : taskRef)
const clip = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const round2 = (n: number) => Math.round(n * 100) / 100

/** 요청 본문 → 공급사 input. 입력이 모자라면 사용자 문장을 돌려준다(돈 받기 전에 거른다). */
export function buildOpInput(
  kind: SunoOpKind,
  item: any,
  p: OpParams,
  ctx: { durationSec: number; sourceUrl?: string },
): { ok: true; input: Record<string, unknown>; title: string } | { ok: false; error: string } {
  const title = clip(p.title, 80) || `${String(item.title || '제목 없음').slice(0, 60)} (${OP_LABEL[kind]})`
  const model = normalizeSunoModelVersion(p.modelVersion)
  const style = clip(p.style, 1000) || clip(item.prompt, 1000)
  const negative = clip(p.negativeTags, 200) || 'none'
  const gender = normalizeVocalGender(p.vocalGender)
  const ref = taskIdOf(String(item.suno_task_id || ''))
  const audioId = String(item.form?.suno_audio_id || '')

  if (kind === 'extend') {
    const at = Math.floor(Number(p.continueAt))
    const bad = validateContinueAt(at, ctx.durationSec)
    if (bad) return { ok: false, error: bad }
    if (!style) return { ok: false, error: '이어 만들 스타일을 적어 주세요.' }
    const prompt = clip(p.prompt, 5000) || clip(item.lyrics, 5000)
    if (!prompt) return { ok: false, error: '이어질 내용(가사 또는 분위기)을 적어 주세요.' }
    return { ok: true, title, input: { audioId, continueAt: at, prompt, style, title, model_version: model } }
  }
  if (kind === 'replace') {
    const start = round2(Number(p.start)), end = round2(Number(p.end))
    const bad = validateReplaceRange(start, end, ctx.durationSec)
    if (bad) return { ok: false, error: bad }
    const prompt = clip(p.prompt, 5000)
    if (!prompt) return { ok: false, error: '바꿀 구간에 어떤 내용이 들어갈지 적어 주세요.' }
    const tags = clip(p.style, 1000) || clip(item.prompt, 1000)
    if (!tags) return { ok: false, error: '바꿀 구간의 스타일을 적어 주세요.' }
    const fullLyrics = clip(p.lyrics, 5000) || clip(item.lyrics, 5000)
    if (!fullLyrics) return { ok: false, error: '바뀐 뒤 전체 가사를 적어 주세요.' }
    const input: Record<string, unknown> = { taskId: ref, audioId, prompt, tags, title, infillStartS: start, infillEndS: end, fullLyrics }
    if (clip(p.negativeTags, 200)) input.negativeTags = clip(p.negativeTags, 200)
    return { ok: true, title, input }
  }
  if (kind === 'remix') {
    if (!style) return { ok: false, error: '바꿀 스타일을 적어 주세요.' }
    const instrumental = p.instrumental === true
    const prompt = clip(p.prompt, 5000) || clip(item.lyrics, 5000)
    if (!instrumental && !prompt) return { ok: false, error: '가사가 없는 곡은 「연주곡」으로 바꾸거나 가사를 적어 주세요.' }
    const input: Record<string, unknown> = { taskId: ref, audioId, customMode: true, instrumental, style, title, model_version: model }
    if (prompt) input.prompt = prompt
    if (gender && !instrumental) input.vocalGender = gender
    return { ok: true, title, input }
  }
  // add_vocals / add_instrumental — 원본 파일의 공개 주소가 필요하다
  if (!ctx.sourceUrl) return { ok: false, error: '곡 파일을 준비하지 못했어요. 잠시 뒤 다시 시도해 주세요.' }
  if (!style) return { ok: false, error: kind === 'add_vocals' ? '곡의 스타일을 적어 주세요.' : '원하는 반주 스타일을 적어 주세요.' }
  if (kind === 'add_vocals') {
    const prompt = clip(p.prompt, 5000) || clip(item.lyrics, 5000)
    if (!prompt) return { ok: false, error: '부를 가사나 보컬 느낌을 적어 주세요.' }
    const input: Record<string, unknown> = { prompt, title, negativeTags: negative, style, uploadUrl: ctx.sourceUrl, model }
    if (gender) input.vocalGender = gender
    return { ok: true, title, input }
  }
  const input: Record<string, unknown> = { uploadUrl: ctx.sourceUrl, title, negativeTags: negative, tags: style, model }
  if (gender) input.vocalGender = gender
  return { ok: true, title, input }
}

export const opIdempotencyKey = (kind: SunoOpKind, userId: string, requestId: string) => `${OP_ACTION[kind]}:${userId}:${requestId}`

/** 스타일 비교 — 쉼표·줄바꿈으로 적은 스타일을 2~4개로 다듬는다(중복 제거) */
export function parseCompareStyles(raw: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const r of raw) {
    const s = r.trim().slice(0, 1000)
    const key = s.toLowerCase()
    if (!s || seen.has(key)) continue
    seen.add(key); out.push(s)
  }
  return out.slice(0, 4)
}
