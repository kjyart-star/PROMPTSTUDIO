import { describe, it, expect } from 'vitest'
import { calcAgeKst, isUnder14, checkBirth } from './age'

// KST 정오 = UTC 03:00
const kst = (iso: string) => new Date(`${iso}T03:00:00Z`)

describe('만 나이(KST)', () => {
  it('오늘이 14번째 생일이면 허용, 하루 전이면 차단', () => {
    const now = kst('2026-12-04')
    expect(calcAgeKst('2012-12-04', now)).toBe(14)
    expect(isUnder14('2012-12-04', now)).toBe(false)
    expect(calcAgeKst('2012-12-05', now)).toBe(13)
    expect(isUnder14('2012-12-05', now)).toBe(true)
  })

  it('한국 시간 자정을 넘기면 다음 날로 센다(UTC 15:00 = KST 00:00)', () => {
    // UTC 로는 12-03 이지만 한국은 12-04 00:30
    const now = new Date('2026-12-03T15:30:00Z')
    expect(calcAgeKst('2012-12-04', now)).toBe(14)
    // 한국 12-03 23:30 = UTC 14:30 → 아직 13세
    expect(calcAgeKst('2012-12-04', new Date('2026-12-03T14:30:00Z'))).toBe(13)
  })

  it('2/29생은 평년 2/28 에 차단, 3/1 에 허용', () => {
    expect(isUnder14('2012-02-29', kst('2026-02-28'))).toBe(true)
    expect(isUnder14('2012-02-29', kst('2026-03-01'))).toBe(false)
    // 윤년에는 2/29 당일이 생일
    expect(isUnder14('2012-02-29', kst('2026-02-28'))).toBe(true)
    expect(calcAgeKst('2012-02-29', kst('2040-02-29'))).toBe(28)
  })

  it('미래·잘못된 날짜는 거부', () => {
    const now = kst('2026-12-04')
    expect(calcAgeKst('2026-12-05', now)).toBeNull()
    expect(calcAgeKst('2030-01-01', now)).toBeNull()
    expect(calcAgeKst('2011-02-30', now)).toBeNull()
    expect(calcAgeKst('2011-13-01', now)).toBeNull()
    expect(calcAgeKst('2011-2-3', now)).toBeNull()
    expect(calcAgeKst('abcd', now)).toBeNull()
    expect(calcAgeKst('1800-01-01', now)).toBeNull()
    expect(checkBirth(undefined, now)).toEqual({ status: 'invalid' })
    expect(checkBirth('2030-01-01', now)).toEqual({ status: 'invalid' })
    expect(checkBirth('2014-01-01', now)).toEqual({ status: 'under14', age: 12 })
    expect(checkBirth('2000-01-01', now)).toEqual({ status: 'ok', age: 26 })
  })
})
