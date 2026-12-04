import { NextResponse } from 'next/server'
import { adminDb, isResponse, requireAdminUser } from '@/lib/monetization/server'

/** 심사 보류 곡 결정 — 통과(주인이 공개할 수 있게) 또는 반려. 관리자만, 모든 결정은 원장에 남는다. */
export async function POST(request: Request) {
  const a = await requireAdminUser()
  if (isResponse(a)) return a
  const db = adminDb()
  if (!db) return NextResponse.json({ error: '서비스 키가 없어요.' }, { status: 503 })
  const { songId, action, note } = await request.json().catch(() => ({}))
  if (typeof songId !== 'string' || (action !== 'approve' && action !== 'reject')) return NextResponse.json({ error: 'songId 와 action(approve|reject)이 필요해요.' }, { status: 400 })
  const { data: song } = await db.from('song_history').select('id, user_id, title, form').eq('id', songId).maybeSingle()
  if (!song || song.form?.kind !== 'upload') return NextResponse.json({ error: '심사 대상 곡이 아니에요.' }, { status: 404 })
  const message = typeof note === 'string' && note.trim() ? note.trim().slice(0, 300) : action === 'approve' ? '운영팀 확인 후 통과' : '운영팀 확인 후 반려'
  await db.from('song_history').update({ is_published: false, form: { ...song.form, review: action === 'approve' ? 'approved' : 'rejected', review_reasons: [{ code: 'admin', message }] } }).eq('id', songId)
  await db.from('upload_reviews').insert({ user_id: song.user_id, song_id: songId, title: song.title, verdict: action === 'approve' ? 'admin_approve' : 'admin_reject', reasons: [{ code: 'admin', message }] })
  // 신고 결과 표시 — 통과로 풀린 곡의 신고는 기각(허위 이력으로 신고자 가중에 쓰인다), 반려는 인정. 열이 없는 DB 에서는 무시.
  await db.from('song_reports').update({ outcome: action === 'approve' ? 'dismissed' : 'upheld' }).eq('song_id', songId).is('outcome', null)
  return NextResponse.json({ ok: true })
}
