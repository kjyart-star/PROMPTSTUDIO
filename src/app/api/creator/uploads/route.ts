import { NextResponse } from 'next/server'
import { adminDb, isResponse, requireUser } from '@/lib/monetization/server'
import { restoreDueNotices } from '@/lib/monetization/rights'

/** 내 업로드 심사 기록(본인 것만 — RLS) + 올린 곡 상태 */
export async function GET() {
  const a = await requireUser()
  if (isResponse(a)) return a
  // 재개 예정일이 지난 재개 요구를 자동 재개(여러 번 불러도 안전, 해당 건이 없으면 조회 1번)
  const admin = adminDb()
  if (admin) await restoreDueNotices(admin)
  const { data: reviews } = await a.supabase.from('upload_reviews').select('id, song_id, title, verdict, reasons, appealed, created_at').order('created_at', { ascending: false }).limit(50)
  const { data: songs } = await a.supabase.from('song_history').select('id, title, is_published, audio_url, image_url, form, created_at').eq('user_id', a.user.id).is('trashed_at', null).filter('form->>kind', 'eq', 'upload').order('created_at', { ascending: false }).limit(50)
  // 내 곡에 접수된 권리자 통지(권리자 연락처 등은 내려주지 않는다)
  const { data: rights } = admin ? await admin.from('rights_notices').select('id, song_id, kind, status, restore_on, created_at').eq('owner_id', a.user.id).order('id', { ascending: false }).limit(20) : { data: [] }
  const { data: sanc } = await a.supabase.from('account_sanctions').select('level, reason, ends_at, created_at').order('created_at', { ascending: false }).limit(5)
  return NextResponse.json({
    rights: rights ?? [],
    sanctions: sanc ?? [],
    reviews: reviews ?? [],
    songs: (songs ?? []).map((s: any) => ({ id: s.id, title: s.title, is_published: s.is_published, image_url: s.image_url, review: s.form?.review ?? null, reasons: s.form?.review_reasons ?? [], created_at: s.created_at })),
  })
}
