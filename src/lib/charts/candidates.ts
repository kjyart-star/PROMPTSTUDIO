/**
 * 차트 후보 선정 — 「최신 100곡」이 아니라 순위에 실제로 오를 곡을 고른다.
 * 새 곡이 한꺼번에 공개돼도 재생 기록이 있는 곡이 후보에서 밀려나지 않게,
 * 기간 청취자가 있는 곡 → 누적 재생수 → 최신순으로 채운다. 순위 규칙 자체는 periodRanking 이 정한다.
 */
export const CANDIDATE_LIMIT = 100
/** 순위용 최소 칸만 읽는 상한(서버 최대 행 수가 더 작으면 그만큼만 온다 — 재생수 순으로 읽어 0재생 곡부터 잘린다) */
export const POOL_LIMIT = 2000

export interface CandidateSong { id: string; total: number; createdAt?: string }

export function pickChartCandidates(
  songs: CandidateSong[],
  cur: Record<string, number>,
  prev: Record<string, number> = {},
  limit = CANDIDATE_LIMIT,
): string[] {
  return [...songs]
    .sort((a, b) =>
      (cur[b.id] ?? 0) - (cur[a.id] ?? 0)
      || (prev[b.id] ?? 0) - (prev[a.id] ?? 0)
      || b.total - a.total
      || (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
      || a.id.localeCompare(b.id))
    .slice(0, limit)
    .map((s) => s.id)
}

/** 공개·완료 곡 가운데 차트 후보의 전체 행을 읽는다(가사가 든 form 은 후보 100곡만 읽는다) */
export async function loadChartCandidates(
  supabase: any,
  cur: Record<string, number>,
  prev: Record<string, number> = {},
): Promise<any[]> {
  const { data: pool } = await supabase
    .from('song_history')
    .select('id, created_at, play_count:form->>play_count')
    .eq('status', 'completed')
    .eq('is_published', true)
    // jsonb 비교라 숫자 크기 순이다(->> 로 정렬하면 글자 순)
    .order('form->play_count', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .limit(POOL_LIMIT)

  const ids = pickChartCandidates(
    (pool || []).map((s: any) => ({ id: s.id, total: Number(s.play_count || 0), createdAt: s.created_at })),
    cur,
    prev,
  )
  if (ids.length === 0) return []

  const { data } = await supabase
    .from('song_history')
    .select('*')
    .in('id', ids)
    .eq('status', 'completed')
    .eq('is_published', true)
  return data || []
}
