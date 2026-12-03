import { NextResponse } from 'next/server'
import { adminDb, isResponse, requireUser } from '@/lib/monetization/server'
import { MONETIZATION } from '@/lib/monetization/config'
import { hit } from '@/lib/rateLimit'

const REASONS = ['copyright', 'impersonation', 'abuse', 'adult', 'spam', 'other'] as const
const LABEL: Record<string, string> = { copyright: '저작권 침해', impersonation: '가수·목소리 사칭', abuse: '욕설·혐오', adult: '성인 내용', spam: '광고·도배', other: '기타' }

/** 곡 신고. 서로 다른 사람의 신고가 기준만큼 쌓이면 올린(업로드) 곡은 자동으로 숨긴다(이의 제기 1회 가능). */
export async function POST(request: Request) {
  const a = await requireUser()
  if (isResponse(a)) return a
  if (!hit(`report:${a.user.id}`, 20, 3600_000)) return NextResponse.json({ error: '잠시 뒤 다시 시도해 주세요.' }, { status: 429 })
  const db = adminDb()
  if (!db) return NextResponse.json({ error: '지금은 신고를 받을 수 없어요.' }, { status: 503 })
  const { songId, reason } = await request.json().catch(() => ({}))
  if (typeof songId !== 'string' || !/^[0-9a-f-]{36}$/i.test(songId) || !(REASONS as readonly string[]).includes(reason)) return NextResponse.json({ error: '신고 내용을 확인해 주세요.' }, { status: 400 })

  const { data: song } = await db.from('song_history').select('id, user_id, title, is_published, form').eq('id', songId).maybeSingle()
  if (!song || !song.is_published) return NextResponse.json({ error: '신고할 수 없는 곡이에요.' }, { status: 404 })
  if (song.user_id === a.user.id) return NextResponse.json({ error: '내 곡은 신고할 수 없어요.' }, { status: 400 })

  const { error } = await db.from('song_reports').insert({ song_id: songId, reporter: a.user.id, reason })
  if (error) return NextResponse.json({ error: error.code === '23505' ? '이미 신고한 곡이에요.' : '신고를 접수하지 못했어요.' }, { status: error.code === '23505' ? 409 : 500 })

  const { count } = await db.from('song_reports').select('id', { count: 'exact', head: true }).eq('song_id', songId)
  let hidden = false
  if ((count ?? 0) >= MONETIZATION.report.autoHideAt && song.form?.kind === 'upload' && song.form?.review !== 'hidden') {
    await db.from('song_history').update({ is_published: false, form: { ...song.form, review: 'hidden' } }).eq('id', songId)
    await db.from('upload_reviews').insert({ user_id: song.user_id, song_id: songId, title: song.title, verdict: 'hidden', reasons: [{ code: 'reports', message: `신고가 ${count}건 쌓여 자동으로 숨겨졌어요. (${LABEL[reason]} 등)` }] })
    hidden = true
  }
  return NextResponse.json({ ok: true, hidden })
}
