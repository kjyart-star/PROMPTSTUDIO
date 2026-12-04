import { MONETIZATION } from './config'

const U = MONETIZATION.upload

export type UploadCheck = { ok: true } | { ok: false; error: string }

/** 확장자 → 저장 형식 */
export const UPLOAD_TYPES: Record<string, string> = { mp3: 'audio/mpeg', wav: 'audio/wav' }

export function checkUploadFile(ext: unknown, size: unknown): UploadCheck {
  if (typeof ext !== 'string' || !UPLOAD_TYPES[ext]) return { ok: false, error: 'mp3 또는 wav 파일만 올릴 수 있어요.' }
  if (typeof size !== 'number' || !Number.isFinite(size) || size <= 0) return { ok: false, error: '파일 크기를 확인하지 못했어요.' }
  if (size > U.maxBytes) return { ok: false, error: `파일은 ${Math.floor(U.maxBytes / 1024 / 1024)}MB 까지 올릴 수 있어요.` }
  return { ok: true }
}

/** 길이(초)와 용량이 서로 맞는지 — 30초 미만 반려와, 길이를 속인 값을 거른다(비트레이트 8KB/s ~ 1.2MB/s) */
export function checkUploadDuration(durationSec: unknown, size: number): UploadCheck {
  if (typeof durationSec !== 'number' || !Number.isFinite(durationSec) || durationSec <= 0) return { ok: false, error: '곡 길이를 확인하지 못했어요.' }
  if (durationSec < U.minSeconds) return { ok: false, error: `${U.minSeconds}초보다 짧은 곡은 올릴 수 없어요.` }
  const bps = size / durationSec
  if (bps < 8_000 || bps > 1_200_000) return { ok: false, error: '파일 길이와 크기가 맞지 않아요. 다른 파일로 다시 올려 주세요.' }
  return { ok: true }
}

export const SHA256_RE = /^[0-9a-f]{64}$/

/** 쓴 AI 도구 칩 — 최대 5개, 글자 정리 */
export function sanitizeTools(input: unknown): string[] {
  if (!Array.isArray(input)) return []
  const out: string[] = []
  for (const v of input) {
    if (typeof v !== 'string') continue
    const t = v.replace(/\s+/g, ' ').trim().slice(0, 30)
    if (t && !out.some((o) => o.toLowerCase() === t.toLowerCase())) out.push(t)
    if (out.length >= U.maxAiTools) break
  }
  return out
}

export type AiCredit = { vocal: 'ai' | 'human'; lyrics: 'ai' | 'human'; composition: 'ai' | 'human' }
export function sanitizeAiCredit(input: unknown): AiCredit | null {
  const o = input as Record<string, unknown> | null
  const f = (v: unknown) => (v === 'ai' || v === 'human' ? v : null)
  const vocal = f(o?.vocal), lyrics = f(o?.lyrics), composition = f(o?.composition)
  return vocal && lyrics && composition ? { vocal, lyrics, composition } : null
}

export const UPLOAD_COMMON_TOOLS = ['Suno', 'Udio', 'ACE-Step', 'ElevenLabs Music', 'Stable Audio', 'Mureka', 'Riffusion', 'Soundraw', '직접 작곡·연주']

/** 파일 경로는 서버가 정한 형태만 받는다(새 올리기 = R2 `uploads/`, 옛 올리기 = 저장소 `audio/`) */
export const uploadPathOk = (userId: string, path: unknown): path is string =>
  typeof path === 'string' && (path.startsWith(`uploads/${userId}/upload-`) || path.startsWith(`audio/${userId}/upload-`)) && !path.includes('..') && /\.(mp3|wav)$/.test(path)
