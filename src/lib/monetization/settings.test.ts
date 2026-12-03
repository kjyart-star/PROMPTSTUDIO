import { describe, it, expect } from 'vitest'
import { defaultSettings, mergeSettings, isEventOpen } from './settings'

describe('settings', () => {
  it('기본값은 이벤트 켜짐, 가격·배분 미정', () => {
    const d = defaultSettings()
    expect(d.eventActive).toBe(true)
    expect(d.prices.creatorPlus).toBeNull()
    expect(d.settlement.revenueShareRate).toBeNull()
  })
  it('값 검증', () => {
    const d = defaultSettings()
    expect(mergeSettings(d, { settlement: { revenueShareRate: 1.5 } }).ok).toBe(false)
    expect(mergeSettings(d, { prices: { creatorPlus: -1 } }).ok).toBe(false)
    expect(mergeSettings(d, { eventEndsOn: '12/31' }).ok).toBe(false)
    const m = mergeSettings(d, { eventEndsOn: '2026-12-31', settlement: { revenueShareRate: 0.7 }, prices: { listenerSupport: 5900 } })
    expect(m.ok && m.value.settlement.revenueShareRate).toBe(0.7)
    expect(m.ok && m.value.prices.listenerSupport).toBe(5900)
  })
  it('종료일 지나면 이벤트 닫힘', () => {
    const s = { ...defaultSettings(), eventEndsOn: '2026-12-31' }
    expect(isEventOpen(s, new Date('2026-12-31T12:00:00+09:00'))).toBe(true)
    expect(isEventOpen(s, new Date('2027-01-01T00:30:00+09:00'))).toBe(false)
    expect(isEventOpen({ ...s, eventActive: false })).toBe(false)
  })
})
