import { describe, expect, it } from 'vitest'
import { LOW_CREDIT_PERCENT, remainingPercent } from './remaining'

describe('remainingPercent', () => {
  it('잔액/기준을 반올림한 정수 %', () => {
    expect(remainingPercent(97_000, 100_000)).toBe(97)
    expect(remainingPercent(12_400, 100_000)).toBe(12)
  })
  it('기준이 없으면(null·undefined·0·음수·NaN) null', () => {
    for (const b of [null, undefined, 0, -1, NaN, '100']) expect(remainingPercent(5000, b)).toBeNull()
  })
  it('잔액이 숫자가 아니면 null, 음수 잔액은 0%', () => {
    expect(remainingPercent(null, 100)).toBeNull()
    expect(remainingPercent(-5, 100)).toBe(0)
  })
  it('기준보다 많으면 100 에서 멈춘다', () => {
    expect(remainingPercent(250, 100)).toBe(100)
  })
  it('경고선은 20% 이하', () => {
    expect(LOW_CREDIT_PERCENT).toBe(20)
    expect(remainingPercent(20, 100)! <= LOW_CREDIT_PERCENT).toBe(true)
    expect(remainingPercent(21, 100)! <= LOW_CREDIT_PERCENT).toBe(false)
  })
})
