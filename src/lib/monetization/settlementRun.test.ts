import { describe, it, expect } from 'vitest'
import { applyAnomalyHolds, markHeldRows, recordAdjustments } from './settlementRun'
import type { Anomaly, LedgerRow } from './settlement'

/** 표별 응답을 정해 주고 쓰기 호출을 기록하는 목 DB */
function fakeDb(tables: Record<string, any[] | { error: true }>) {
  const calls: { t: string; op: string; v?: any }[] = []
  const chain = (t: string): any => new Proxy({}, { get: (_o, k: string) => {
    if (k === 'then') return (res: any) => { const r = tables[t]; res(r && !Array.isArray(r) ? { data: null, error: { message: 'no table' } } : { data: r ?? [], error: null }) }
    if (k === 'maybeSingle') return async () => ({ data: (tables[t] as any[])?.[0] ?? null })
    if (k === 'insert' || k === 'update') return (v: any) => { calls.push({ t, op: k, v }); return chain(t) }
    return () => chain(t)
  } })
  return { db: { from: (t: string) => chain(t) } as any, calls }
}
const an = (creator: string, code: Anomaly['code'] = 'daily-spike'): Anomaly => ({ code, creator_id: creator, song_id: null, detail: 'x' })
const row = (creator: string, status: LedgerRow['status'], gross = 0, kind: LedgerRow['kind'] = 'creator'): LedgerRow => ({ creator_id: creator, song_id: null, kind, valid_plays: 10, ratio: 0.1, gross_krw: gross, carry_in_krw: 0, withholding_krw: 0, net_krw: 0, status })

describe('이상치 자동 보류', () => {
  it('경보가 뜬 창작자는 보류 줄이 새로 생기고 소명 기한(14일)이 잡힌다', async () => {
    const { db, calls } = fakeDb({ settlement_holds: [] })
    const held = await applyAnomalyHolds(db, '2026-12-01', 5, [an('c1'), an('c1', 'creator-dominant'), an('c2')], Date.parse('2026-12-31T00:00:00Z'))
    expect([...held].sort()).toEqual(['c1', 'c2'])
    const ins = calls.filter((c) => c.op === 'insert')
    expect(ins).toHaveLength(2)
    expect(ins[0].v.codes).toEqual(['daily-spike', 'creator-dominant'])
    expect(ins[0].v.appeal_due).toBe('2027-01-14T00:00:00.000Z')
  })
  it('다음 회차에서 경보가 사라지면 자동 해제, 관리자가 유지로 정한 건은 계속 보류', async () => {
    const { db, calls } = fakeDb({ settlement_holds: [{ id: 1, creator_id: 'c1', status: 'hold' }, { id: 2, creator_id: 'c2', status: 'appealed' }, { id: 3, creator_id: 'c3', status: 'kept' }] })
    const held = await applyAnomalyHolds(db, '2026-12-01', 6, [])
    expect([...held]).toEqual(['c3'])
    expect(calls.filter((c) => c.op === 'update' && c.v.status === 'released')).toHaveLength(2)
  })
  it('이미 해제된 창작자는 다시 보류하지 않는다', async () => {
    const { db } = fakeDb({ settlement_holds: [{ id: 1, creator_id: 'c1', status: 'released' }] })
    expect((await applyAnomalyHolds(db, '2026-12-01', 7, [an('c1')])).size).toBe(0)
  })
  it('표가 없는 DB 는 건너뛴다', async () => {
    const { db } = fakeDb({ settlement_holds: { error: true } })
    expect((await applyAnomalyHolds(db, '2026-12-01', 8, [an('c1')])).size).toBe(0)
  })
  it('보류 창작자의 지급 대기·이월 줄만 보류 상태가 된다', () => {
    const out = markHeldRows([row('c1', 'payout_pending', 100), row('c1', 'event_record'), row('c1', 'payout_pending', 5, 'song'), row('c2', 'payout_pending', 100)], new Set(['c1']))
    expect(out.map((r) => r.status)).toEqual(['hold', 'event_record', 'payout_pending', 'payout_pending'])
  })
})

describe('확정 뒤 재계산 → 조정 줄', () => {
  it('확정 회차와 새 회차의 창작자별 차액만 다음 달 조정 줄로 남기고 차액 0 은 남기지 않는다', async () => {
    const { db, calls } = fakeDb({ settlement_finalizations: [{ run_id: 3 }], settlement_ledger: [{ creator_id: 'c1', gross_krw: 1000 }, { creator_id: 'c2', gross_krw: 500 }, { creator_id: 'c3', gross_krw: 200 }], settlement_adjustments: [] })
    const n = await recordAdjustments(db, '2026-12', 9, [row('c1', 'payout_pending', 900), row('c2', 'payout_pending', 500), row('c4', 'payout_pending', 70)])
    expect(n).toBe(3)
    const v = calls.find((c) => c.t === 'settlement_adjustments')!.v as any[]
    expect(Object.fromEntries(v.map((x) => [x.creator_id, x.amount_krw]))).toEqual({ c1: -100, c3: -200, c4: 70 })
    expect(v[0].apply_month).toBe('2027-01-01')
  })
  it('확정되지 않은 달이면 아무것도 하지 않는다', async () => {
    const { db } = fakeDb({ settlement_finalizations: [] })
    expect(await recordAdjustments(db, '2026-12', 9, [row('c1', 'payout_pending', 900)])).toBe(0)
  })
})
