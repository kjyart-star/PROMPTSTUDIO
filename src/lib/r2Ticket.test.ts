import { describe, it, expect, beforeAll } from 'vitest'
import { signTicket, verifyTicket, toQuarantineKey, UPLOAD_KEY_RE, QUARANTINE_KEY_RE } from './r2Ticket'

const U = '11111111-1111-4111-8111-111111111111'
const K = `uploads/${U}/upload-${U}.mp3`

beforeAll(() => { process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key' })

describe('R2 접근 표', () => {
  it('발급한 표는 같은 작업·키에서만 통과', () => {
    const t = signTicket('put', K, 60)!
    expect(verifyTicket('put', K, t)).toBe(true)
    expect(verifyTicket('get', K, t)).toBe(false)
    expect(verifyTicket('put', K.replace('mp3', 'wav'), t)).toBe(false)
  })
  it('만료·변조·형식 오류는 거절', () => {
    const t = signTicket('get', K, 60, '', Date.now() - 120_000)!
    expect(verifyTicket('get', K, t)).toBe(false)
    const ok = signTicket('get', K, 60)!
    expect(verifyTicket('get', K, ok.slice(0, -1) + (ok.endsWith('0') ? '1' : '0'))).toBe(false)
    expect(verifyTicket('get', K, 'garbage')).toBe(false)
    expect(verifyTicket('get', K, undefined)).toBe(false)
  })
  it('옮기기 표는 옮길 곳까지 묶인다', () => {
    const to = toQuarantineKey(K)
    const t = signTicket('move', K, 60, to)!
    expect(verifyTicket('move', K, t, to)).toBe(true)
    expect(verifyTicket('move', K, t, `quarantine/${U}/upload-other.mp3`)).toBe(false)
  })
  it('키 모양: 임시·격리 구분', () => {
    expect(UPLOAD_KEY_RE.test(K)).toBe(true)
    expect(QUARANTINE_KEY_RE.test(toQuarantineKey(K))).toBe(true)
    expect(UPLOAD_KEY_RE.test(`audio/${U}/upload-${U}.mp3`)).toBe(false)
  })
})
