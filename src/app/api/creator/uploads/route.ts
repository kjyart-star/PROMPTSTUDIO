import { NextResponse } from 'next/server'
import { isResponse, requireUser } from '@/lib/monetization/server'

/** 내 업로드 심사 기록(본인 것만 — RLS) + 올린 곡 상태 */
export async function GET() {
  const a = await requireUser()
  if (isResponse(a)) return a
  const { data: reviews } = await a.supabase.from('upload_reviews').select('id, song_id, title, verdict, reasons, appealed, created_at').order('created_at', { ascending: false }).limit(50)
  const { data: songs } = await a.supabase.from('song_history').select('id, title, is_published, audio_url, image_url, form, created_at').eq('user_id', a.user.id).is('trashed_at', null).filter('form->>kind', 'eq', 'upload').order('created_at', { ascending: false }).limit(50)
  return NextResponse.json({
    reviews: reviews ?? [],
    songs: (songs ?? []).map((s: any) => ({ id: s.id, title: s.title, is_published: s.is_published, image_url: s.image_url, review: s.form?.review ?? null, reasons: s.form?.review_reasons ?? [], created_at: s.created_at })),
  })
}
