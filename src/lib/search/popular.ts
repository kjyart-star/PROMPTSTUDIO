import { unstable_cache } from 'next/cache'
import { createClient } from '@supabase/supabase-js'
import { safeSearchQuery } from './queryFilter'

/** 인기 검색어(최근 24시간, 같은 검색어 2회 이상) — 10분 캐시, 노출 직전에 한 번 더 거른다. 없으면 빈 배열(화면에서 숨김). */
async function fetchPopular(): Promise<string[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return []
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await db.rpc('popular_searches', { p_from: new Date(Date.now() - 86_400_000).toISOString(), p_limit: 10 })
  if (error || !Array.isArray(data)) return []
  return (data as { q: string }[]).map((r) => safeSearchQuery(r.q)).filter((q): q is string => !!q)
}
export const getPopularSearches = unstable_cache(fetchPopular, ['popular-searches-v1'], { revalidate: 600 })
