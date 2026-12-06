import type { Track } from '@/types/music'
import { BASE_PATH, withBase } from '@/lib/basePath'

/** 쿠키뮤직 라이트(/m) 전용 작은 도구들 — 서버·클라이언트 양쪽에서 쓴다. */

export const DEFAULT_COVER = withBase('/default-album.png')

export function trackCover(t: Track): string {
  return t.image_url || t.album?.cover_url || DEFAULT_COVER
}

export function trackArtist(t: Track): string {
  return t.album?.artist?.name || 'Suno AI'
}

/** 1,234 / 1.2천 대신 읽기 쉬운 짧은 숫자 */
export function fmtCount(n: number | null | undefined): string {
  const v = Number(n || 0)
  if (v >= 10000) return `${(v / 10000).toFixed(v >= 100000 ? 0 : 1).replace(/\.0$/, '')}만`
  if (v >= 1000) return `${(v / 1000).toFixed(1).replace(/\.0$/, '')}천`
  return String(v)
}

export function fmtTime(sec: number): string {
  if (!isFinite(sec) || sec < 0) return '0:00'
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${s < 10 ? '0' : ''}${s}`
}

/* ───────── 가사 ───────── */

export interface LyricLine {
  text: string
  /** [Chorus] 같은 섹션 라벨 줄 — 작게 표시하고 현재 줄 계산에서 뺀다 */
  section: boolean
  /** 실제 가사 줄 번호(섹션·빈 줄은 -1) */
  idx: number
}

const SECTION_RE = /^\s*[\[\(（【].*[\]\)）】]\s*$/

export function parseLyrics(raw: string | null | undefined): { lines: LyricLine[]; count: number } {
  const lines: LyricLine[] = []
  let count = 0
  const src = (raw || '').replace(/\r/g, '').split('\n')
  for (const text of src) {
    const t = text.trim()
    if (!t) {
      // 연속 빈 줄은 하나로
      if (lines.length && lines[lines.length - 1].text !== '') lines.push({ text: '', section: false, idx: -1 })
      continue
    }
    if (SECTION_RE.test(t)) {
      lines.push({ text: t, section: true, idx: -1 })
    } else {
      lines.push({ text: t, section: false, idx: count++ })
    }
  }
  return { lines, count }
}

/** 평문 가사라 시간표가 없다 — 재생 위치 비율로 현재 줄을 추정한다 */
export function currentLyricIdx(count: number, progress: number): number {
  if (count <= 0) return -1
  return Math.max(0, Math.min(count - 1, Math.floor(progress * count)))
}

/* ───────── 공유 ───────── */

export function trackShareUrl(id: string): string {
  return `${window.location.origin}${BASE_PATH}/m/t/${id}`
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(ta)
      return ok
    } catch {
      return false
    }
  }
}

/** OS 공유 시트가 있으면 그것을, 없으면 링크 복사 + 토스트 */
export async function shareTrack(track: Track, toast: (msg: string) => void): Promise<void> {
  const url = trackShareUrl(track.id)
  const title = `${track.title} - ${trackArtist(track)}`
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text: '쿠키뮤직에서 들어보세요', url })
      return
    } catch (e: any) {
      if (e?.name === 'AbortError') return
    }
  }
  const ok = await copyText(url)
  toast(ok ? '링크를 복사했어요' : '링크를 복사하지 못했어요')
}
