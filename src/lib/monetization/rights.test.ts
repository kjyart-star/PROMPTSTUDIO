import { describe, it, expect } from 'vitest'
import { parseNotice, songIdFromUrl, restoreOnDate, todayKst, parseCounter, restoreDueNotices, planNotice, isValidContact, normalizeContact } from './rights'

const ID = '11111111-1111-4111-8111-111111111111'
const ok = { claimantName: '홍길동', claimantContact: 'a@b.com', targetUrl: `https://cookieplay.app/music/tracks/${ID}`, basis: '제가 만든 곡입니다', description: '허락 없이 올라와 있어요', declaration: true }

describe('권리자 통지 양식', () => {
  it('곡 주소에서 곡 id 를 찾는다', () => {
    expect(songIdFromUrl(ok.targetUrl)).toBe(ID)
    expect(songIdFromUrl('https://x.test/nothing')).toBeNull()
  })
  it('모든 칸과 동의가 있어야 통과', () => {
    expect(parseNotice(ok).ok).toBe(true)
    for (const k of ['claimantName', 'claimantContact', 'targetUrl', 'basis', 'description'] as const) expect(parseNotice({ ...ok, [k]: '' }).ok).toBe(false)
    expect(parseNotice({ ...ok, declaration: false }).ok).toBe(false)
    expect(parseNotice({ ...ok, targetUrl: 'https://x.test/nothing' }).ok).toBe(false)
  })
  it('재개 예정일 = 요구일 + 설정 일수(KST)', () => {
    expect(restoreOnDate(Date.parse('2026-12-10T00:00:00Z'), 14)).toBe('2026-12-24')
    expect(todayKst(Date.parse('2026-12-10T16:00:00Z'))).toBe('2026-12-11')
  })
  it('소명은 10자 이상', () => { expect(parseCounter('짧음')).toBeNull(); expect(parseCounter('제가 직접 만든 곡이고 증빙이 있어요')).toBeTruthy() })
})

describe('자동 재개', () => {
  it('재개 예정일이 지난 요구만 재개하고 곡을 숨기기 전 상태로 되돌린다', async () => {
    const calls: any[] = []
    const chain = (t: string, rows: any): any => new Proxy({}, { get: (_o, k: string) => {
      if (k === 'then') return (res: any) => res({ data: rows, error: null })
      if (k === 'maybeSingle') return async () => ({ data: { form: { review: 'hidden', settle_hold: true, rights_notice_id: 7, kind: 'upload' } } })
      if (k === 'update') return (v: any) => { calls.push({ t, update: v }); return chain(t, [{ id: 1 }]) }
      if (k === 'insert') return (v: any) => { calls.push({ t, insert: v }); return chain(t, null) }
      return () => chain(t, rows)
    } })
    const db = { from: (t: string) => chain(t, t === 'rights_notices' ? [{ id: 7, song_id: 's1', was_published: true }] : null) }
    expect(await restoreDueNotices(db)).toBe(1)
    const song = calls.find((c) => c.t === 'song_history')
    expect(song.update.is_published).toBe(true)
    expect(song.update.form.review).toBe('approved')
    expect(song.update.form.settle_hold).toBeUndefined()
    expect(calls.some((c) => c.t === 'rights_notice_events' && c.insert.event === 'auto_restored')).toBe(true)
  })
})

describe('통지 악용 방지', () => {
  it('연락처는 정확한 이메일 또는 전화번호', () => {
    expect(isValidContact('a@b.com')).toBe(true)
    expect(isValidContact('010-1234-5678')).toBe(true)
    expect(isValidContact('@@')).toBe(false)
    expect(isValidContact('a@b')).toBe(false)
    expect(isValidContact('12abc')).toBe(false)
    expect(parseNotice({ ok: 1, ...ok, claimantContact: 'x@y' }).ok).toBe(false)
    expect(normalizeContact('A@B.com')).toBe('a@b.com')
  })
  it('같은 신고자가 서로 다른 곡을 3개 넘게 즉시 숨기지 못한다', () => {
    const h = (n: number) => ({ song_id: `s${n}`, owner_id: `o${n % 2}`, status: 'hidden' })
    expect(planNotice([], 's1', 'o1')).toEqual({ allow: true, hide: true })
    expect(planNotice([h(1), h(2)], 's3', 'o1').hide).toBe(true)
    expect(planNotice([h(1), h(2), h(3)], 's4', 'o0').hide).toBe(false)
  })
  it('서로 다른 크리에이터 3명째는 숨기지 않고 접수만', () => {
    const r = [{ song_id: 'a', owner_id: 'u1', status: 'hidden' }, { song_id: 'b', owner_id: 'u2', status: 'hidden' }]
    expect(planNotice(r, 'c', 'u3').hide).toBe(false)
    expect(planNotice(r, 'c', 'u1').hide).toBe(true)
  })
  it('24시간 10건이 넘으면 접수 자체를 막는다', () => {
    const r = Array.from({ length: 10 }, (_, i) => ({ song_id: null, owner_id: null, status: 'received', i }))
    expect(planNotice(r, 'x', 'u').allow).toBe(false)
  })
})
