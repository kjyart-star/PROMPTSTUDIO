import type { MetadataRoute } from 'next'
import { createClient } from '@supabase/supabase-js'
import { MAKE_SLUGS, makeUrl } from '@/lib/seo/makePages'

/** 쿠키뮤직 사이트맵 — 모든 주소는 정식 주소(https://cookieplay.app/music/...). 공개·완료 곡만 넣는다. */
const ORIGIN = 'https://cookieplay.app/music'
export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    { url: ORIGIN, changeFrequency: 'daily', priority: 1 },
    { url: `${ORIGIN}/charts`, changeFrequency: 'hourly', priority: 0.9 },
    ...MAKE_SLUGS.map((slug) => ({ url: makeUrl(slug), changeFrequency: 'monthly' as const, priority: 0.7 })),
  ]
  try {
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)
    const { data } = await db
      .from('song_history')
      .select('id, created_at')
      .eq('is_published', true)
      .eq('status', 'completed')
      .is('trashed_at', null)
      .order('created_at', { ascending: false })
      .limit(5000)
    for (const r of data ?? []) {
      entries.push({ url: `${ORIGIN}/tracks/${r.id}`, lastModified: r.created_at, changeFrequency: 'weekly', priority: 0.5 })
    }
  } catch {
    // 곡 목록을 못 읽어도 기본 주소는 내보낸다
  }
  return entries
}
