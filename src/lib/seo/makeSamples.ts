import 'server-only'
import { createPublicClient } from '@/lib/supabase/public'

export interface MakeSample { id: string; title: string; image_url: string | null }

/** ilike 문법에 쓰이는 문자를 걷어낸다 — 낱말은 영문·한글·숫자·하이픈만 */
const safeWord = (w: string) => /^[A-Za-z0-9가-힣 -]{1,24}$/.test(w)

/**
 * 공개·완료 곡 중에서 스타일·장르 글에 낱말이 들어 있는 곡 몇 개.
 * 페이지가 ISR 로 캐시되므로 곡 읽기는 페이지당 시간당 한 번 안팎이다. 실패하면 빈 목록(구역을 숨긴다).
 */
export async function loadMakeSamples(keywords: string[], limit = 6): Promise<MakeSample[]> {
  const words = keywords.filter(safeWord)
  if (!words.length) return []
  try {
    const sb = createPublicClient()
    const cond = words.flatMap((w) => [`prompt.ilike.%${w}%`, `genre.ilike.%${w}%`]).join(',')
    const { data } = await sb
      .from('song_history')
      .select('id, title, image_url')
      .eq('is_published', true)
      .eq('status', 'completed')
      .is('trashed_at', null)
      .or(cond)
      .order('created_at', { ascending: false })
      .limit(limit)
    return (data ?? []).map((r: any) => ({ id: r.id, title: String(r.title || '제목 없음'), image_url: r.image_url || null }))
  } catch {
    return []
  }
}
