import { NextResponse } from 'next/server'
import { adminDb, isResponse, requireUser } from '@/lib/monetization/server'
import { judgeReports, type ReporterInfo } from '@/lib/monetization/reports'
import { hit } from '@/lib/rateLimit'

const REASONS = ['copyright', 'impersonation', 'defamation', 'abuse', 'adult', 'spam', 'category', 'other'] as const
const LABEL: Record<string, string> = { copyright: '저작권 침해', impersonation: '가수·목소리 사칭', defamation: '명예훼손·사생활 침해', category: '카테고리가 안 맞음', abuse: '욕설·혐오', adult: '성인 내용', spam: '광고·도배', other: '기타' }

/**
 * 곡 신고. 신고자 가중(가입 7일 미만·허위 신고 이력 0.5)과 사유별 규칙으로 판정한다(설계 문서 §2-5):
 * 일반 가중 5 이상 숨김 · 권리 관련 사유 2 이상 정산 보류 · 카테고리 3 이상 카테고리만 해제. 스튜디오에서 공개한 곡도 같다. 숨김은 이의 제기 1회 가능.
 */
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

  // 같은 곡의 신고 전체를 신고자 가중으로 다시 판정한다
  const { data: rows } = await db.from('song_reports').select('reporter, reason').eq('song_id', songId).limit(500)
  const reps = (rows ?? []) as { reporter: string; reason: string }[]
  const ids = Array.from(new Set(reps.map((r) => r.reporter)))
  const info = new Map<string, ReporterInfo>()
  const { data: profs } = await db.from('profiles').select('id, created_at').in('id', ids)
  for (const p of (profs ?? []) as { id: string; created_at: string | null }[]) info.set(p.id, { createdAt: p.created_at, dismissedCount: 0 })
  // 허위 신고 이력(관리자가 기각한 신고) — 열이 아직 없는 DB 에서는 오류가 나도 무시
  const { data: bad } = await db.from('song_reports').select('reporter').in('reporter', ids).eq('outcome', 'dismissed')
  for (const b of (bad ?? []) as { reporter: string }[]) { const e = info.get(b.reporter); if (e) e.dismissedCount += 1 }
  const v = judgeReports(reps, info)

  let form: Record<string, any> = { ...(song.form ?? {}) }
  let changed = false
  if (v.settleHold && form.settle_hold !== true) { form.settle_hold = true; changed = true }
  if (v.clearCategories && Array.isArray(form.categories) && form.categories.length) { form.categories = []; changed = true }
  let hidden = false
  if (v.hide && form.review !== 'hidden') {
    form = { ...form, review: 'hidden' }
    await db.from('song_history').update({ is_published: false, form }).eq('id', songId)
    await db.from('upload_reviews').insert({ user_id: song.user_id, song_id: songId, title: song.title, verdict: 'hidden', reasons: [{ code: 'reports', message: `신고가 쌓여 자동으로 숨겨졌어요. (${LABEL[reason]} 등)` }] })
    hidden = true
  } else if (changed) {
    await db.from('song_history').update({ form }).eq('id', songId)
  }
  return NextResponse.json({ ok: true, hidden })
}
