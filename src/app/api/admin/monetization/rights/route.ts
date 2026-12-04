import { NextResponse } from 'next/server'
import { adminDb, isResponse, requireAdminUser } from '@/lib/monetization/server'
import { restoreDueNotices, restoreSong } from '@/lib/monetization/rights'
import { addSanction, levelForInfringements } from '@/lib/monetization/sanctions'

/** 권리자 통지 목록(관리자 전용). 열 때 재개 예정일이 지난 건을 먼저 자동 재개한다. */
export async function GET() {
  const a = await requireAdminUser()
  if (isResponse(a)) return a
  const db = adminDb()
  if (!db) return NextResponse.json({ error: '서비스 키가 없어요.' }, { status: 503 })
  await restoreDueNotices(db)
  const { data } = await db.from('rights_notices').select('id, song_id, owner_id, kind, claimant_name, claimant_contact, target_url, basis, description, status, counter_text, counter_at, restore_on, resolve_note, created_at').order('id', { ascending: false }).limit(100)
  const ids = Array.from(new Set(((data ?? []) as any[]).map((n) => n.song_id).filter(Boolean)))
  const { data: songs } = ids.length ? await db.from('song_history').select('id, title').in('id', ids) : { data: [] as any[] }
  const titles = new Map((songs ?? []).map((s: any) => [s.id, s.title]))
  return NextResponse.json({ notices: ((data ?? []) as any[]).map((n) => ({ ...n, song_title: n.song_id ? titles.get(n.song_id) ?? null : null })) })
}

/** 결정: suit(소송 제기 통지 — 자동 재개 중단) · confirm(침해 확인 → 제재) · restore(복원) · close(통지 종결·복원) */
export async function POST(request: Request) {
  const a = await requireAdminUser()
  if (isResponse(a)) return a
  const db = adminDb()
  if (!db) return NextResponse.json({ error: '서비스 키가 없어요.' }, { status: 503 })
  const { noticeId, action, note } = await request.json().catch(() => ({}))
  if (!Number.isInteger(noticeId) || !['suit', 'confirm', 'restore', 'close'].includes(action)) return NextResponse.json({ error: 'noticeId 와 action 이 필요해요.' }, { status: 400 })
  const { data: n } = await db.from('rights_notices').select('id, song_id, owner_id, status, was_published').eq('id', noticeId).maybeSingle()
  if (!n) return NextResponse.json({ error: '찾을 수 없어요.' }, { status: 404 })
  if (['restored', 'closed', 'confirmed'].includes(n.status)) return NextResponse.json({ error: '이미 끝난 통지예요.' }, { status: 409 })
  const text = typeof note === 'string' ? note.trim().slice(0, 300) : ''
  const now = new Date().toISOString()
  const setStatus = async (status: string, event: string) => {
    await db.from('rights_notices').update({ status, resolved_at: ['suit'].includes(status) ? null : now, resolved_by: a.user.id, resolve_note: text || null, ...(status === 'suit' ? { restore_on: null } : {}) }).eq('id', n.id)
    await db.from('rights_notice_events').insert({ notice_id: n.id, event, note: text || null, actor: a.user.id })
  }
  let sanction: number | null = null
  if (action === 'suit') await setStatus('suit', 'suit')
  else if (action === 'confirm') {
    await setStatus('confirmed', 'confirmed')
    if (n.owner_id) {
      const { count } = await db.from('rights_notices').select('id', { count: 'exact', head: true }).eq('owner_id', n.owner_id).eq('status', 'confirmed')
      const level = levelForInfringements(count ?? 1)
      await addSanction(db, { userId: n.owner_id, level, reason: `권리 침해 확인(${count ?? 1}회)`, songId: n.song_id, createdBy: a.user.id })
      sanction = level
    }
  } else {
    await setStatus(action === 'restore' ? 'restored' : 'closed', action === 'restore' ? 'restored' : 'closed')
    if (n.song_id) await restoreSong(db, n.song_id, n.was_published)
  }
  return NextResponse.json({ ok: true, sanction })
}
