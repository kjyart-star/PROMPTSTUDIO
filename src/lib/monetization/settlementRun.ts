import { adminDb } from './server'
import { getSettings, isEventOpen } from './settings'
import { computeSettlement, type Anomaly, type LedgerRow, type SettlementInput } from './settlement'

/** 정산 월 문자열 'YYYY-MM' → KST 기준 [시작, 다음 달 시작) UTC ISO */
export function monthRange(month: string): { from: string; to: string; first: string } | null {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month)
  if (!m) return null
  const y = Number(m[1]), mo = Number(m[2])
  const from = new Date(Date.UTC(y, mo - 1, 1) - 9 * 3600_000)
  const to = new Date(Date.UTC(y, mo, 1) - 9 * 3600_000)
  return { from: from.toISOString(), to: to.toISOString(), first: `${m[1]}-${m[2]}-01` }
}

/** 소명 기한(일) — 이상치 보류가 생긴 날부터 */
export const APPEAL_DAYS = 14

type HoldRow = { id: number; creator_id: string; status: 'hold' | 'appealed' | 'released' | 'kept' }

/**
 * 이상치 자동 보류(설계 §3-4): 경보가 뜬 창작자의 그달 몫을 「보류」로 두고 소명 창을 연다.
 * 다음 회차(재계산)에서 경보가 사라진 창작자는 자동 해제, 경보가 남고 소명이 들어온 건은 예외 대기열(사람)로 남는다.
 * 관리자가 「유지」로 정한 건은 계속 보류. 표가 아직 없는 DB 에서는 건너뛴다. 보류 중인 창작자 id 집합을 돌려준다.
 */
export async function applyAnomalyHolds(db: ReturnType<typeof adminDb> & object, month: string, runId: number, anomalies: Anomaly[], now = Date.now()): Promise<Set<string>> {
  const held = new Set<string>()
  try {
    const { data, error } = await db.from('settlement_holds').select('id, creator_id, status').eq('month', month)
    if (error) return held
    const existing = new Map(((data ?? []) as HoldRow[]).map((h) => [h.creator_id, h]))
    const byCreator = new Map<string, Anomaly[]>()
    for (const a of anomalies) byCreator.set(a.creator_id, [...(byCreator.get(a.creator_id) ?? []), a])
    for (const [creator, list] of byCreator) {
      const ex = existing.get(creator)
      if (ex?.status === 'released') continue
      const codes = Array.from(new Set(list.map((a) => a.code)))
      const detail = list.map((a) => ({ code: a.code, song_id: a.song_id, detail: a.detail }))
      if (ex) await db.from('settlement_holds').update({ run_id: runId, codes, detail }).eq('id', ex.id)
      else await db.from('settlement_holds').insert({ month, creator_id: creator, run_id: runId, codes, detail, appeal_due: new Date(now + APPEAL_DAYS * 86400_000).toISOString() })
      held.add(creator)
    }
    for (const ex of existing.values()) {
      if (byCreator.has(ex.creator_id)) continue
      if (ex.status === 'kept') { held.add(ex.creator_id); continue }
      if (ex.status === 'hold' || ex.status === 'appealed') {
        await db.from('settlement_holds').update({ status: 'released', resolved_at: new Date(now).toISOString(), resolve_note: '다시 계산한 회차에서 이상치가 사라져 자동 해제' }).eq('id', ex.id)
      }
    }
  } catch { /* 표 없음 */ }
  return held
}

/** 보류 중인 창작자의 지급 대상 줄(지급 대기·이월)을 「보류」 상태로 바꾼다 */
export const markHeldRows = (rows: LedgerRow[], held: Set<string>): LedgerRow[] =>
  rows.map((r) => (held.has(r.creator_id) && r.kind === 'creator' && (r.status === 'payout_pending' || r.status === 'carryover') ? { ...r, status: 'hold' as const } : r))

/** 확정 회차가 있는 달을 다시 계산하면, 확정 회차와 새 회차의 창작자별 차액을 다음 달 조정 줄(±)로 남긴다(확정 정산서는 그대로) */
export async function recordAdjustments(db: NonNullable<ReturnType<typeof adminDb>>, month: string, newRunId: number, newRows: LedgerRow[]): Promise<number> {
  try {
    const { data: fin } = await db.from('settlement_finalizations').select('run_id').eq('month', month).maybeSingle()
    if (!fin || fin.run_id === newRunId) return 0
    const { data: old } = await db.from('settlement_ledger').select('creator_id, gross_krw').eq('run_id', fin.run_id).eq('kind', 'creator')
    const before = new Map(((old ?? []) as { creator_id: string; gross_krw: number }[]).map((r) => [r.creator_id, Number(r.gross_krw)]))
    const after = new Map(newRows.filter((r) => r.kind === 'creator').map((r) => [r.creator_id, r.gross_krw]))
    const [y, m] = month.split('-').map(Number)
    const apply = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10) // 다음 달 1일
    const out = Array.from(new Set([...before.keys(), ...after.keys()])).map((c) => ({ month, apply_month: apply, creator_id: c, amount_krw: (after.get(c) ?? 0) - (before.get(c) ?? 0), reason: '확정 뒤 다시 계산한 차액', from_run_id: newRunId })).filter((r) => r.amount_krw !== 0)
    if (out.length) await db.from('settlement_adjustments').insert(out)
    return out.length
  } catch { return 0 }
}

/**
 * 한 달 정산을 계산해 새 회차로 기록한다. 같은 달을 다시 돌리면 이전 회차는 그대로 두고 새 회차가 생긴다(원장은 고칠 수 없다).
 * 실제 송금은 하지 않는다 — 지급 줄 상태는 「지급 대기」까지만(payout.ts 의 자리).
 */
export async function runSettlement(month: string, adminUserId: string | null) {
  const range = monthRange(month)
  if (!range) return { ok: false as const, error: '월은 YYYY-MM 형식이어야 해요.' }
  const db = adminDb()
  if (!db) return { ok: false as const, error: '서비스 키가 없어요.' }
  const settings = await getSettings()

  // 정산 대상 필터(로그인 계정만·관리자 곡 제외·올리기 곡만·공개·권리 보류 없음)는 v2 함수가 건다.
  // v2 가 아직 없는 DB 에서는 예전 함수로 돌아가지 않고 멈춘다 — 필터 없이 돈이 나가면 안 되기 때문(이벤트 중엔 금액 0 이라 비율만 기록).
  const f = settings.settlementFilter
  let { data: inputs, error } = await db.rpc('settlement_inputs_v2', { p_from: range.from, p_to: range.to, p_logged_in_only: f.loggedInOnly, p_exclude_admin: f.excludeAdmin, p_upload_only: f.uploadOnly })
  if (error && isEventOpen(settings)) ({ data: inputs, error } = await db.rpc('settlement_inputs', { p_from: range.from, p_to: range.to }))
  if (error) return { ok: false as const, error: '집계를 읽지 못했어요.' }
  const rows: SettlementInput[] = ((inputs ?? []) as any[]).map((r) => ({
    creator_id: r.creator_id, song_id: r.song_id, valid_plays: Number(r.valid_plays), listeners: Number(r.listeners),
    max_day_plays: Number(r.max_day_plays), active_days: Number(r.active_days), top_listener_plays: Number(r.top_listener_plays),
  }))

  // 지난달까지 이월된 금액: 창작자별 가장 최근 줄이 이월 상태인 경우
  const carryIn: Record<string, number> = {}
  const { data: prev } = await db.from('settlement_ledger').select('creator_id, month, run_id, status, gross_krw, carry_in_krw').eq('kind', 'creator').lt('month', range.first).order('month', { ascending: false }).order('run_id', { ascending: false }).limit(5000)
  const seen = new Set<string>()
  for (const r of (prev ?? []) as any[]) {
    if (seen.has(r.creator_id)) continue
    seen.add(r.creator_id)
    if (r.status === 'carryover') carryIn[r.creator_id] = Number(r.gross_krw) + Number(r.carry_in_krw)
  }

  const out = computeSettlement(rows, {
    eventOpen: isEventOpen(settings),
    poolKrw: settings.settlement.monthlyPoolKrw,
    rate: settings.settlement.revenueShareRate,
    carryMinKrw: settings.settlement.carryoverMinKrw,
    carryIn,
  })
  const { data: run, error: runErr } = await db.from('settlement_runs').insert({
    month: range.first, pool_krw: settings.settlement.monthlyPoolKrw, rate: settings.settlement.revenueShareRate,
    carry_min: settings.settlement.carryoverMinKrw, total_valid: out.total, mode: out.mode, anomalies: out.anomalies, created_by: adminUserId,
  }).select('id').single()
  if (runErr || !run) return { ok: false as const, error: '회차를 기록하지 못했어요.' }
  // 이상치 자동 보류 + (확정된 달이면) 조정 줄
  const heldSet = await applyAnomalyHolds(db, range.first, run.id, out.anomalies)
  const finalRows = markHeldRows(out.rows, heldSet)
  const adjustments = await recordAdjustments(db, range.first, run.id, finalRows)
  if (finalRows.length) {
    const { error: lerr } = await db.from('settlement_ledger').insert(finalRows.map((r) => ({ ...r, run_id: run.id, month: range.first })))
    if (lerr) return { ok: false as const, error: '원장을 기록하지 못했어요. (회차 ' + run.id + ' 는 줄 없이 남았어요)' }
  }
  return { ok: true as const, runId: run.id as number, mode: out.mode, total: out.total, creators: out.rows.filter((r) => r.kind === 'creator').length, anomalies: out.anomalies, held: heldSet.size, adjustments }
}
