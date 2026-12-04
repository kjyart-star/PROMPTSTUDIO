import { NextResponse } from 'next/server'
import { adminDb, isResponse, requireAdminUser } from '@/lib/monetization/server'
import { runSettlement } from '@/lib/monetization/settlementRun'

/** 정산 회차·확정·이상치 보류(소명 대기)·조정 줄 목록 — 관리자만 */
export async function GET() {
  const a = await requireAdminUser()
  if (isResponse(a)) return a
  const db = adminDb()
  if (!db) return NextResponse.json({ error: '서비스 키가 없어요.' }, { status: 503 })
  const { data } = await db.from('settlement_runs').select('*').order('id', { ascending: false }).limit(50)
  const { data: fins } = await db.from('settlement_finalizations').select('month, run_id, finalized_at').order('month', { ascending: false }).limit(24)
  const { data: holds } = await db.from('settlement_holds').select('id, month, creator_id, codes, detail, status, appeal_text, appeal_due, appeal_at, resolve_note, created_at').in('status', ['hold', 'appealed', 'kept']).order('created_at', { ascending: false }).limit(100)
  const { data: adj } = await db.from('settlement_adjustments').select('month, apply_month, creator_id, amount_krw, reason, from_run_id').order('id', { ascending: false }).limit(100)
  return NextResponse.json({ runs: data ?? [], finalizations: fins ?? [], holds: holds ?? [], adjustments: adj ?? [] })
}

/**
 * POST — 세 가지:
 *  · {month}                 한 달 정산 계산(모의 실행). 새 회차로 기록, 돈은 움직이지 않는다.
 *  · {action:'finalize', runId}   그 회차를 그 달의 확정 회차로 고정(한 달에 한 번, 되돌릴 수 없다). 이후 재계산은 조정 줄로만 반영된다.
 *  · {action:'resolve_hold', holdId, decision:'release'|'keep', note}   소명·예외 대기열의 이상치 보류를 사람이 결정.
 */
export async function POST(request: Request) {
  const a = await requireAdminUser()
  if (isResponse(a)) return a
  const body = await request.json().catch(() => ({}))
  const db = adminDb()
  if (body.action === 'finalize') {
    if (!db) return NextResponse.json({ error: '서비스 키가 없어요.' }, { status: 503 })
    if (!Number.isInteger(body.runId)) return NextResponse.json({ error: 'runId 가 필요해요.' }, { status: 400 })
    const { data: run } = await db.from('settlement_runs').select('id, month').eq('id', body.runId).maybeSingle()
    if (!run) return NextResponse.json({ error: '회차를 찾을 수 없어요.' }, { status: 404 })
    const { error } = await db.from('settlement_finalizations').insert({ month: run.month, run_id: run.id, finalized_by: a.user.id })
    if (error) return NextResponse.json({ error: error.code === '23505' ? '이미 확정된 달이에요.' : '확정하지 못했어요.' }, { status: error.code === '23505' ? 409 : 500 })
    return NextResponse.json({ ok: true })
  }
  if (body.action === 'resolve_hold') {
    if (!db) return NextResponse.json({ error: '서비스 키가 없어요.' }, { status: 503 })
    if (!Number.isInteger(body.holdId) || !['release', 'keep'].includes(body.decision)) return NextResponse.json({ error: 'holdId 와 decision(release|keep)이 필요해요.' }, { status: 400 })
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 300) : ''
    const { data: moved } = await db.from('settlement_holds').update({ status: body.decision === 'release' ? 'released' : 'kept', resolved_at: new Date().toISOString(), resolved_by: a.user.id, resolve_note: note || null }).eq('id', body.holdId).in('status', ['hold', 'appealed']).select('id')
    if (!moved?.length) return NextResponse.json({ error: '처리할 수 없는 보류예요.' }, { status: 409 })
    return NextResponse.json({ ok: true })
  }
  const r = await runSettlement(String(body.month ?? ''), a.user.id)
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 })
  return NextResponse.json(r)
}
