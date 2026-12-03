import { describe, it, expect } from 'vitest'
import { computeSettlement, findAnomalies, settlementMode, type SettlementInput } from './settlement'

const inp = (c: string, s: string, plays: number, extra: Partial<SettlementInput> = {}): SettlementInput =>
  ({ creator_id: c, song_id: s, valid_plays: plays, listeners: plays, max_day_plays: Math.ceil(plays / 10), active_days: 10, top_listener_plays: 1, ...extra })
const P = { eventOpen: false, poolKrw: 1_000_000, rate: 0.7, carryMinKrw: 10_000, carryIn: {} as Record<string, number> }

describe('settlement', () => {
  it('모드: 이벤트 > 미정 > 모의 지급', () => {
    expect(settlementMode({ eventOpen: true, poolKrw: 1, rate: 1 })).toBe('event_record')
    expect(settlementMode({ eventOpen: false, poolKrw: null, rate: 0.7 })).toBe('ratio_only')
    expect(settlementMode({ eventOpen: false, poolKrw: 1, rate: 0.7 })).toBe('mock_pay')
  })
  it('이벤트 기간은 금액 0·비율만 기록', () => {
    const r = computeSettlement([inp('a', 's1', 60), inp('b', 's2', 40)], { ...P, eventOpen: true })
    expect(r.rows.every((x) => x.gross_krw === 0 && x.net_krw === 0 && x.status === 'event_record')).toBe(true)
    expect(r.rows.find((x) => x.song_id === 's1')?.ratio).toBeCloseTo(0.6)
  })
  it('풀 미정이면 비율만', () => {
    const r = computeSettlement([inp('a', 's1', 10)], { ...P, poolKrw: null })
    expect(r.mode).toBe('ratio_only')
    expect(r.rows[0].gross_krw).toBe(0)
  })
  it('풀×배분율을 유효 재생 비율로 나누고 3.3% 칸을 계산', () => {
    const r = computeSettlement([inp('a', 's1', 60), inp('a', 's2', 20), inp('b', 's3', 20)], P)
    const a = r.rows.find((x) => x.kind === 'creator' && x.creator_id === 'a')!
    expect(a.gross_krw).toBe(560000)
    expect(a.withholding_krw).toBe(Math.floor(560000 * 0.033))
    expect(a.net_krw).toBe(560000 - a.withholding_krw)
    expect(a.status).toBe('payout_pending')
    const sum = r.rows.filter((x) => x.kind === 'song').reduce((t, x) => t + x.gross_krw, 0)
    expect(sum).toBeLessThanOrEqual(700000)
  })
  it('이월 기준 미만은 이월, 다음 달 합산', () => {
    const small = { ...P, poolKrw: 10_000 }
    const r1 = computeSettlement([inp('a', 's1', 1), inp('b', 's2', 99)], small)
    const a1 = r1.rows.find((x) => x.kind === 'creator' && x.creator_id === 'a')!
    expect(a1.status).toBe('carryover')
    expect(a1.net_krw).toBe(0)
    const r2 = computeSettlement([inp('a', 's1', 100)], { ...P, poolKrw: 20_000, rate: 0.7, carryIn: { a: a1.gross_krw + a1.carry_in_krw } })
    const a2 = r2.rows.find((x) => x.kind === 'creator')!
    expect(a2.carry_in_krw).toBe(a1.gross_krw)
    expect(a2.status).toBe('payout_pending')
  })
  it('유효 재생이 없으면 빈 원장', () => {
    expect(computeSettlement([], P).rows).toEqual([])
  })
  it('이상치: 급증·한 청취자 편중·한 창작자 쏠림', () => {
    const a = findAnomalies([inp('a', 's1', 200, { max_day_plays: 150, active_days: 5, top_listener_plays: 120 }), inp('b', 's2', 50)], 250)
    expect(a.map((x) => x.code).sort()).toEqual(['creator-dominant', 'daily-spike', 'listener-concentration'])
  })
})
