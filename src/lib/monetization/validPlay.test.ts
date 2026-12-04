import { describe, it, expect } from 'vitest'
import { judgeValidPlay, kstDayStartIso, type ValidPlayInput } from './validPlay'

const base: ValidPlayInput = { playedSec: 100, durationSec: 180, listenerId: 'u1', ownerId: 'o1', isPublished: true, playsToday: 0, validWithinHour: false, otherAccountsSameDevice: 0 }
const j = (o: Partial<ValidPlayInput>) => judgeValidPlay({ ...base, ...o })

describe('judgeValidPlay', () => {
  it('곡 길이의 절반(최소 30초) 이상이면 유효', () => {
    expect(j({ playedSec: 90 }).valid).toBe(true)
    expect(j({ playedSec: 89 }).reason).toBe('short')
    expect(j({ playedSec: 29, durationSec: 40 }).reason).toBe('short')
    expect(j({ playedSec: 30, durationSec: 40 }).valid).toBe(true)
  })
  it('곡 길이를 모르면 30초면 된다', () => {
    expect(j({ playedSec: 30, durationSec: null }).valid).toBe(true)
  })
  it('본인 재생은 의심 표시(owner)', () => {
    const r = j({ listenerId: 'o1' })
    expect(r).toMatchObject({ valid: false, suspect: 'owner' })
  })
  it('곡보다 길게 들었다는 값은 불가능', () => {
    expect(j({ playedSec: 400 })).toMatchObject({ valid: false, suspect: 'impossible' })
  })
  it('1시간 안 반복은 의심 표시(repeat)', () => {
    expect(j({ validWithinHour: true })).toMatchObject({ valid: false, suspect: 'repeat' })
  })
  it('같은 기기 다계정 2개 이상이면 의심 표시', () => {
    expect(j({ otherAccountsSameDevice: 2 })).toMatchObject({ valid: false, suspect: 'same-device' })
    expect(j({ otherAccountsSameDevice: 1 }).valid).toBe(true)
  })
  it('하루 10회 상한', () => {
    expect(j({ playsToday: 9 }).valid).toBe(true)
    expect(j({ playsToday: 10 })).toMatchObject({ valid: false, reason: 'daily-cap' })
  })
  it('비공개 곡은 세지 않는다', () => {
    expect(j({ isPublished: false }).reason).toBe('unpublished')
  })
  it('한국 시각 0시', () => {
    expect(kstDayStartIso(new Date('2026-12-04T20:00:00Z'))).toBe('2026-12-04T15:00:00.000Z')
  })
  it('같은 IP 라도 기기 id 가 다르면 다계정 점수 문턱(5개) 전까지는 유효 — 공유 IP 정상 청취', () => {
    expect(j({ otherAccountsSameIp: 4 }).valid).toBe(true)
    expect(j({ otherAccountsSameIp: 5 })).toMatchObject({ valid: false, suspect: 'same-device' })
  })
  it('세션 표 검사: 없거나 틀리면 무효(의심 아님), 서버 경과 부족은 fast, 겹침은 overlap', () => {
    expect(j({ session: 'missing' })).toMatchObject({ valid: false, reason: 'no-session', suspect: null })
    expect(j({ session: 'bad' }).valid).toBe(false)
    expect(j({ session: 'ok', serverElapsedSec: 10 })).toMatchObject({ valid: false, suspect: 'fast' })
    expect(j({ session: 'ok', serverElapsedSec: 88 }).valid).toBe(true) // 필요 90초 − 허용 3초
    expect(j({ session: 'ok', serverElapsedSec: 100, overlapping: true })).toMatchObject({ suspect: 'overlap' })
  })
})
