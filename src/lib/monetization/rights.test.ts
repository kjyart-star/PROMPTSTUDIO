import { describe, it, expect } from 'vitest'
import { parseNotice, songIdFromUrl, restoreOnDate, todayKst, parseCounter, restoreDueNotices } from './rights'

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
