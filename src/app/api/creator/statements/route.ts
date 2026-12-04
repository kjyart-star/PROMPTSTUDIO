import { NextResponse } from 'next/server'
import { adminDb, isResponse, requireUser } from '@/lib/monetization/server'

/** 월 정산서(본인 원장 줄만 — RLS). 그 달에 확정 회차가 있으면 그 회차를, 없으면 가장 늦은 회차를 보여 준다(확정 뒤 재계산은 조정 줄로만 반영). */
export async function GET() {
  const a = await requireUser()
  if (isResponse(a)) return a
  const { data } = await a.supabase.from('settlement_ledger').select('*').eq('creator_id', a.user.id).order('month', { ascending: false }).order('run_id', { ascending: false }).limit(500)
  const latest = new Map<string, number>()
  for (const r of data ?? []) if (!latest.has(r.month)) latest.set(r.month, r.run_id)
  // 확정 회차(서버만 읽는 표) — 있으면 그 회차로 고정. 표가 없는 DB 에서는 건너뛴다.
  const admin = adminDb()
  if (admin) {
    const { data: fins } = await admin.from('settlement_finalizations').select('month, run_id').in('month', Array.from(latest.keys()))
    for (const f of (fins ?? []) as { month: string; run_id: number }[]) latest.set(f.month, f.run_id)
  }
  const rows = (data ?? []).filter((r: any) => latest.get(r.month) === r.run_id)
  const ids = Array.from(new Set(rows.filter((r: any) => r.song_id).map((r: any) => r.song_id)))
  const { data: songs } = ids.length ? await a.supabase.from('song_history').select('id, title').in('id', ids) : { data: [] as any[] }
  const titles = new Map((songs ?? []).map((s: any) => [s.id, s.title]))
  return NextResponse.json({ rows: rows.map((r: any) => ({ ...r, song_title: r.song_id ? titles.get(r.song_id) ?? null : null })) })
}
