import { requireActor, json } from '@/lib/community/actor'

/** 곡 홍보 글에 붙일 수 있는 내 공개 곡 목록(본인 것만). */
export async function GET() {
  const auth = await requireActor()
  if ('res' in auth) return auth.res
  const { actor, db } = auth
  const { data } = await db.from('song_history').select('id, title, image_url')
    .eq('user_id', actor.id).eq('is_published', true).eq('status', 'completed').is('trashed_at', null)
    .order('created_at', { ascending: false }).limit(100)
  return json({ songs: ((data ?? []) as any[]).map((s) => ({ id: s.id, title: s.title || '제목 없음', coverUrl: s.image_url || null })) })
}
