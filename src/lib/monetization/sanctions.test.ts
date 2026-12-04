import { describe, it, expect } from 'vitest'
import { activeLevel, levelForInfringements, sanctionEnds, shouldRestrict, uploadBlockMessage } from './sanctions'

const NOW = Date.parse('2026-12-10T00:00:00Z')
describe('제재 단계표', () => {
  it('단계별 기간: 제한 7일·정지 30일·해지 무기한', () => {
    expect(sanctionEnds(2, NOW)).toBe(new Date(NOW + 7 * 86400_000).toISOString())
    expect(sanctionEnds(3, NOW)).toBe(new Date(NOW + 30 * 86400_000).toISOString())
    expect(sanctionEnds(4, NOW)).toBeNull()
  })
  it('기간이 끝난 제재는 적용되지 않는다', () => {
    const rows = [{ level: 3, starts_at: '2026-10-01T00:00:00Z', ends_at: '2026-10-31T00:00:00Z' }, { level: 2, starts_at: '2026-12-08T00:00:00Z', ends_at: '2026-12-15T00:00:00Z' }]
    expect(activeLevel(rows, NOW)).toBe(2)
    expect(activeLevel([{ level: 4, starts_at: '2026-01-01T00:00:00Z', ends_at: null }], NOW)).toBe(4)
  })
  it('올리기 막힘 문구: 제한 이상만', () => {
    expect(uploadBlockMessage(1)).toBeNull()
    expect(uploadBlockMessage(2)).toMatch(/제한/)
    expect(uploadBlockMessage(4)).toMatch(/해지/)
  })
  it('경고 3회면 제한, 침해 확인 1~2회 정지·3회 해지', () => {
    expect(shouldRestrict(2)).toBe(false)
    expect(shouldRestrict(3)).toBe(true)
    expect(levelForInfringements(1)).toBe(3)
    expect(levelForInfringements(3)).toBe(4)
  })
})
