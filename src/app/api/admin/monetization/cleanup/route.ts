import { NextResponse } from 'next/server'
import { adminDb, isResponse, requireAdminUser } from '@/lib/monetization/server'
import { QUARANTINE_KEY_RE, R2_WORKER_ORIGIN, signTicket } from '@/lib/r2Ticket'

/** 반려 파일 보관 기간(일) — 이 기간이 지난 파일만 「정리 대기」 목록에 오른다(자동 삭제 없음). */
const QUARANTINE_KEEP_DAYS = 30

/** 정리 대기 목록: 격리 보관 30일이 지났고 이의 제기가 없고 권리 침해로 표시되지 않은 반려 파일 */
export async function GET() {
  const a = await requireAdminUser()
  if (isResponse(a)) return a
  const db = adminDb()
  if (!db) return NextResponse.json({ error: '서비스 키가 없어요.' }, { status: 503 })
  const before = new Date(Date.now() - QUARANTINE_KEEP_DAYS * 86400_000).toISOString()
  const { data } = await db.from('upload_reviews').select('id, title, audio_path, payload, reasons, created_at')
    .eq('verdict', 'reject').eq('appealed', false).like('audio_path', 'quarantine/%').lt('created_at', before).order('created_at', { ascending: true }).limit(200)
  const items = ((data ?? []) as any[])
    .filter((r) => !(Array.isArray(r.reasons) ? r.reasons : []).some((x: any) => /^(rights|copyright)/.test(String(x?.code ?? ''))))
    .map((r) => ({ id: r.id as number, title: r.title as string, size: Number(r.payload?.size) || 0, created_at: r.created_at as string }))
  return NextResponse.json({ keepDays: QUARANTINE_KEEP_DAYS, count: items.length, totalBytes: items.reduce((s, i) => s + i.size, 0), items })
}

/** 정리 실행 — 관리자가 버튼으로 한 건씩만. 목록 조건을 다시 확인한 뒤 격리 파일만 지운다. */
export async function POST(request: Request) {
  const a = await requireAdminUser()
  if (isResponse(a)) return a
  const db = adminDb()
  if (!db) return NextResponse.json({ error: '서비스 키가 없어요.' }, { status: 503 })
  const { reviewId } = await request.json().catch(() => ({}))
  if (!Number.isInteger(reviewId)) return NextResponse.json({ error: 'reviewId 가 필요해요.' }, { status: 400 })
  const before = new Date(Date.now() - QUARANTINE_KEEP_DAYS * 86400_000).toISOString()
  const { data: rv } = await db.from('upload_reviews').select('id, audio_path, reasons').eq('id', reviewId)
    .eq('verdict', 'reject').eq('appealed', false).lt('created_at', before).maybeSingle()
  const key: string | null = rv?.audio_path ?? null
  if (!rv || !key || !QUARANTINE_KEY_RE.test(key)) return NextResponse.json({ error: '정리할 수 있는 파일이 아니에요.' }, { status: 404 })
  if ((Array.isArray(rv.reasons) ? rv.reasons : []).some((x: any) => /^(rights|copyright)/.test(String(x?.code ?? '')))) return NextResponse.json({ error: '권리 침해 건은 정리할 수 없어요.' }, { status: 409 })
  const t = signTicket('delete', key, 120)
  const res = t ? await fetch(`${R2_WORKER_ORIGIN}/${key}?t=${t}`, { method: 'DELETE' }).catch(() => null) : null
  if (!res?.ok) return NextResponse.json({ error: '파일을 정리하지 못했어요. 잠시 뒤 다시 시도해 주세요.' }, { status: 502 })
  await db.from('upload_reviews').update({ audio_path: null }).eq('id', rv.id)
  return NextResponse.json({ ok: true })
}
