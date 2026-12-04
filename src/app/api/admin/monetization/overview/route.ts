import { NextResponse } from 'next/server'
import { adminDb, isResponse, requireAdminUser } from '@/lib/monetization/server'
import { R2_WORKER_ORIGIN, isStagedKey, signTicket } from '@/lib/r2Ticket'

/** 관리자 한눈에: 심사 보류 목록·신고 많은 곡·최근 심사 원장 */
export async function GET() {
  const a = await requireAdminUser()
  if (isResponse(a)) return a
  const db = adminDb()
  if (!db) return NextResponse.json({ error: '서비스 키가 없어요.' }, { status: 503 })
  const { data: held } = await db.from('song_history').select('id, user_id, title, audio_url, form, created_at').filter('form->>kind', 'eq', 'upload').filter('form->>review', 'eq', 'held').order('created_at', { ascending: true }).limit(100)
  const { data: reports } = await db.from('song_reports').select('song_id, reason, created_at').order('created_at', { ascending: false }).limit(500)
  type Rep = { song_id: string; count: number; reasons: Record<string, number>; last: string }
  const bySong = new Map<string, Rep>()
  for (const r of (reports ?? []) as any[]) {
    const e: Rep = bySong.get(r.song_id) ?? { song_id: r.song_id, count: 0, reasons: {} as Record<string, number>, last: r.created_at }
    e.count += 1
    e.reasons[r.reason] = (e.reasons[r.reason] ?? 0) + 1
    bySong.set(r.song_id, e)
  }
  const reported = Array.from(bySong.values()).sort((x, y) => y.count - x.count).slice(0, 50)
  const ids = reported.map((r) => r.song_id)
  const { data: titles } = ids.length ? await db.from('song_history').select('id, title, is_published, form').in('id', ids) : { data: [] as any[] }
  const tm = new Map((titles ?? []).map((t: any) => [t.id, t]))
  const { data: log } = await db.from('upload_reviews').select('id, user_id, song_id, title, verdict, reasons, appealed, created_at').order('id', { ascending: false }).limit(100)
  // 보류 곡 미리듣기용 서명 주소(10분)
  const heldOut = await Promise.all((held ?? []).map(async (h: any) => {
    const staged = typeof h.audio_url === 'string' && isStagedKey(h.audio_url)
    const s = h.audio_url && !staged ? await db.storage.from('tracks').createSignedUrl(h.audio_url, 600) : null
    const stagedUrl = staged ? `${R2_WORKER_ORIGIN}/${h.audio_url}?t=${signTicket('get', h.audio_url, 600)}` : null
    return { id: h.id, user_id: h.user_id, title: h.title, created_at: h.created_at, reasons: h.form?.review_reasons ?? [], ai_tools: h.form?.ai_tools ?? [], appeal_note: h.form?.appeal_note ?? null, audio: stagedUrl ?? s?.data?.signedUrl ?? null }
  }))
  return NextResponse.json({
    held: heldOut,
    reported: reported.map((r) => ({ ...r, title: tm.get(r.song_id)?.title ?? '(삭제됨)', is_published: tm.get(r.song_id)?.is_published ?? false, review: tm.get(r.song_id)?.form?.review ?? null })),
    log: log ?? [],
  })
}
