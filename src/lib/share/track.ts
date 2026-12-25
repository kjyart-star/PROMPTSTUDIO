import type { Track } from '@/types/music'
import { BASE_PATH } from '@/lib/basePath'

/** 곡 공유 — 본판·라이트 공용. 링크 정본은 로그인 없이 재생되는 `/music/m/t/{id}` */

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

/** OS 공유 시트가 있으면 그것을, 없으면 링크 복사 + 안내 콜백 */
export async function shareTrack(track: Track, onDone?: (msg: string) => void): Promise<void> {
  const url = trackShareUrl(track.id)
  const title = `${track.title} - ${track.album?.artist?.name || 'Suno AI'}`
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text: '쿠키뮤직에서 들어보세요', url })
      return
    } catch (e: any) {
      if (e?.name === 'AbortError') return
    }
  }
  const ok = await copyText(url)
  onDone?.(ok ? '링크를 복사했어요' : '링크를 복사하지 못했어요')
}

/** 앨범·플레이리스트 공유 — path 는 `/music` 아래 경로(보통 로그인 없이 듣는 `/m/a/{id}`) */
export async function shareAlbum(album: { path: string; title: string; artist?: string | null }, onDone?: (msg: string) => void): Promise<void> {
  const url = `${window.location.origin}${BASE_PATH}${album.path}`
  const title = album.artist ? `${album.title} - ${album.artist}` : album.title
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text: '쿠키뮤직에서 들어보세요', url })
      return
    } catch (e: any) {
      if (e?.name === 'AbortError') return
    }
  }
  const ok = await copyText(url)
  onDone?.(ok ? '링크를 복사했어요' : '링크를 복사하지 못했어요')
}

/** 쿠키뮤직 사이트 공유 — 링크 정본은 로그인 없이 바로 듣는 라이트 첫 화면 `/music/m` */
export function siteShareUrl(): string {
  return `${window.location.origin}${BASE_PATH}/m`
}

export async function shareSite(onDone?: (msg: string) => void): Promise<void> {
  const url = siteShareUrl()
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: '쿠키뮤직 — AI 음원 차트', text: 'AI로 만든 음악을 무료로 들어보세요', url })
      return
    } catch (e: any) {
      if (e?.name === 'AbortError') return
    }
  }
  const ok = await copyText(url)
  onDone?.(ok ? '링크를 복사했어요' : '링크를 복사하지 못했어요')
}
