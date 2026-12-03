import { unstable_cache } from 'next/cache'
import { createClient } from '@supabase/supabase-js'

/**
 * 기간 청취자 수 집계(chart_window_counts) 캐시 — 요청마다 풀스캔하지 않게 서버에서 한 번 계산한 값을 나눠 쓴다.
 * 시각을 BUCKET_MS 단위로 내려 맞춰 같은 구간의 요청은 같은 캐시 키를 쓰고, 캐시는 REVALIDATE_SEC 뒤에 갱신된다.
 * 공개 키로 집계 함수만 부른다(함수는 곡별 서로 다른 청취자 수만 돌려주고 개인 식별 값은 나가지 않는다).
 */
export const BUCKET_MS = 5 * 60_000
export const REVALIDATE_SEC = 300

export type WindowCounts = Record<string, number>

export const floorTo = (ms: number, step = BUCKET_MS) => Math.floor(ms / step) * step

async function fetchCounts(fromIso: string, toIso: string): Promise<WindowCounts> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return {}
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await db.rpc('chart_window_counts', { p_from: fromIso, p_to: toIso })
  if (error || !Array.isArray(data)) return {}
  return Object.fromEntries((data as { song_id: string; listeners: number | string }[]).map((r) => [r.song_id, Number(r.listeners)]))
}

const cached = unstable_cache(fetchCounts, ['chart-window-counts-v1'], { revalidate: REVALIDATE_SEC })

/** 최근 windowMs 동안(offsetMs 만큼 전부터) 곡별 청취자 수 */
export function getWindowCounts(windowMs: number, offsetMs = 0, now = Date.now()): Promise<WindowCounts> {
  const to = floorTo(now - offsetMs) + BUCKET_MS
  return cached(new Date(to - windowMs).toISOString(), new Date(to).toISOString())
}

/** 실시간 차트용 정시 집계 — 지난 정각까지를 한 시간 동안 같은 값으로 나눠 쓴다(1시간 단위 갱신). */
export const HOUR_MS = 3_600_000
const cachedHourly = unstable_cache(fetchCounts, ['chart-window-counts-hourly-v1'], { revalidate: 3600 })

export function getHourlyCounts(windowMs: number, offsetMs = 0, now = Date.now()): Promise<WindowCounts> {
  const to = floorTo(now, HOUR_MS) - offsetMs
  return cachedHourly(new Date(to - windowMs).toISOString(), new Date(to).toISOString())
}
