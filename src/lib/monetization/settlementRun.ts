import { adminDb } from './server'
import { getSettings, isEventOpen } from './settings'
import { computeSettlement, type SettlementInput } from './settlement'

/** 정산 월 문자열 'YYYY-MM' → KST 기준 [시작, 다음 달 시작) UTC ISO */
export function monthRange(month: string): { from: string; to: string; first: string } | null {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month)
  if (!m) return null
  const y = Number(m[1]), mo = Number(m[2])
  const from = new Date(Date.UTC(y, mo - 1, 1) - 9 * 3600_000)
  const to = new Date(Date.UTC(y, mo, 1) - 9 * 3600_000)
  return { from: from.toISOString(), to: to.toISOString(), first: `${m[1]}-${m[2]}-01` }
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
  if (out.rows.length) {
    const { error: lerr } = await db.from('settlement_ledger').insert(out.rows.map((r) => ({ ...r, run_id: run.id, month: range.first })))
    if (lerr) return { ok: false as const, error: '원장을 기록하지 못했어요. (회차 ' + run.id + ' 는 줄 없이 남았어요)' }
  }
  return { ok: true as const, runId: run.id as number, mode: out.mode, total: out.total, creators: out.rows.filter((r) => r.kind === 'creator').length, anomalies: out.anomalies }
}
