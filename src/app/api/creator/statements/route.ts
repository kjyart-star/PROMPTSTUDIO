import { NextResponse } from 'next/server'
import { isResponse, requireUser } from '@/lib/monetization/server'

/** 월 정산서(본인 원장 줄만 — RLS). 같은 달에 여러 회차가 있으면 가장 늦은 회차만 보여 준다. */
export async function GET() {
  const a = await requireUser()
  if (isResponse(a)) return a
  const { data } = await a.supabase.from('settlement_ledger').select('*').eq('creator_id', a.user.id).order('month', { ascending: false }).order('run_id', { ascending: false }).limit(500)
  const latest = new Map<string, number>()
  for (const r of data ?? []) if (!latest.has(r.month)) latest.set(r.month, r.run_id)
  const rows = (data ?? []).filter((r: any) => latest.get(r.month) === r.run_id)
  const ids = Array.from(new Set(rows.filter((r: any) => r.song_id).map((r: any) => r.song_id)))
  const { data: songs } = ids.length ? await a.supabase.from('song_history').select('id, title').in('id', ids) : { data: [] as any[] }
  const titles = new Map((songs ?? []).map((s: any) => [s.id, s.title]))
  return NextResponse.json({ rows: rows.map((r: any) => ({ ...r, song_title: r.song_id ? titles.get(r.song_id) ?? null : null })) })
}
