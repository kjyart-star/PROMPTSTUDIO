import { describe, it, expect } from 'vitest'
import { judgeReports, reporterWeight, type ReporterInfo } from './reports'

const NOW = Date.parse('2026-12-10T00:00:00Z')
const old: ReporterInfo = { createdAt: '2026-01-01T00:00:00Z', dismissedCount: 0 }
const fresh: ReporterInfo = { createdAt: '2026-12-09T00:00:00Z', dismissedCount: 0 }
const liar: ReporterInfo = { createdAt: '2026-01-01T00:00:00Z', dismissedCount: 2 }
const rep = (n: number, reason: string, start = 0) => Array.from({ length: n }, (_, i) => ({ reporter: `r${start + i}`, reason }))
const infos = (n: number, i: ReporterInfo, start = 0) => new Map(Array.from({ length: n }, (_, k) => [`r${start + k}`, i]))

describe('신고 가중 판정', () => {
  it('일반 사유 서로 다른 5명(가입 오래됨)이면 숨김, 4명이면 아님', () => {
    expect(judgeReports(rep(5, 'spam'), infos(5, old), NOW).hide).toBe(true)
    expect(judgeReports(rep(4, 'spam'), infos(4, old), NOW).hide).toBe(false)
  })
  it('가입 1일 계정 5명의 신고는 숨김이 안 된다(가중 0.5 → 2.5)', () => {
    const v = judgeReports(rep(5, 'abuse'), infos(5, fresh), NOW)
    expect(v.total).toBe(2.5)
    expect(v.hide).toBe(false)
  })
  it('허위 신고 이력 계정은 0.5', () => {
    expect(reporterWeight(liar, NOW)).toBe(0.5)
    expect(reporterWeight(undefined, NOW)).toBe(0.5)
    expect(reporterWeight(old, NOW)).toBe(1)
  })
  it('저작권·사칭 신고 2건이면 정산만 보류, 숨김은 5건', () => {
    const v = judgeReports(rep(2, 'copyright'), infos(2, old), NOW)
    expect(v).toMatchObject({ settleHold: true, hide: false })
    expect(judgeReports(rep(1, 'copyright'), infos(1, old), NOW).settleHold).toBe(false)
    expect(judgeReports(rep(5, 'impersonation'), infos(5, old), NOW).hide).toBe(true)
  })
  it('카테고리 신고 3건이면 카테고리만 해제하고 곡은 숨기지 않는다', () => {
    const v = judgeReports(rep(6, 'category'), infos(6, old), NOW)
    expect(v.clearCategories).toBe(true)
    expect(v.hide).toBe(false)
    expect(judgeReports(rep(2, 'category'), infos(2, old), NOW).clearCategories).toBe(false)
  })
  it('같은 신고자의 중복은 한 번만', () => {
    const rows = [...rep(1, 'spam'), ...rep(1, 'abuse')]
    expect(judgeReports(rows, infos(1, old), NOW).total).toBe(1)
  })
})
