import { describe, expect, it } from 'vitest'
import { EASY_EVENTS, SEASON_CHECK, activeEvents, pickEasyPrompts, seasonOf } from './easyPrompts'

// 한국 정오 기준 날짜
const kst = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d, 3, 0, 0))
const ids = (y: number, m: number, d: number) => activeEvents(kst(y, m, d)).map((e) => e.id)

describe('pickEasyPrompts', () => {
  it('12/4 는 크리스마스와 겨울', () => {
    expect(ids(2026, 12, 4)).toContain('christmas')
    expect(seasonOf(12)).toBe('winter')
    const chips = pickEasyPrompts(kst(2026, 12, 4))
    expect(chips).toHaveLength(6)
    const xmas = EASY_EVENTS.find((e) => e.id === 'christmas')!.items
    expect(chips.filter((c) => xmas.includes(c)).length).toBeGreaterThanOrEqual(2)
    expect(chips.some((c) => SEASON_CHECK.winter.includes(c))).toBe(true)
  })
  it('2/10 은 해당 연도 설날과 발렌타인', () => {
    expect(ids(2026, 2, 10)).toEqual(expect.arrayContaining(['seollal', 'valentine']))
    expect(ids(2028, 1, 20)).toContain('seollal') // 2028 설날은 1/27
    expect(ids(2027, 2, 10)).not.toContain('seollal') // 2027 설날은 2/7, 이미 지남
  })
  it('5/6 은 어버이날', () => {
    expect(ids(2026, 5, 6)).toContain('parents')
  })
  it('8/1 은 여름', () => {
    expect(seasonOf(8)).toBe('summer')
    const chips = pickEasyPrompts(kst(2026, 8, 1))
    expect(chips.filter((c) => SEASON_CHECK.summer.includes(c)).length).toBeGreaterThanOrEqual(4)
  })
  it('11/10 은 막대과자 데이와 수능', () => {
    expect(ids(2026, 11, 10)).toEqual(expect.arrayContaining(['pepero', 'suneung']))
  })
  it('같은 날은 항상 같고 6개이며 중복이 없다', () => {
    const a = pickEasyPrompts(kst(2026, 12, 4))
    expect(pickEasyPrompts(kst(2026, 12, 4))).toEqual(a)
    expect(new Set(a).size).toBe(6)
    for (let m = 1; m <= 12; m++) {
      const c = pickEasyPrompts(kst(2026, m, 15))
      expect(c).toHaveLength(6)
      expect(new Set(c).size).toBe(6)
    }
  })
})
