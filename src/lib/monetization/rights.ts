import { MODERATION } from './config'

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i

/** 통지의 대상 주소에서 곡 id 를 찾는다(예: https://cookieplay.app/music/tracks/<id>) */
export function songIdFromUrl(url: string): string | null {
  return UUID.exec(url)?.[0]?.toLowerCase() ?? null
}

export type NoticeInput = {
  kind: 'copyright' | 'privacy'
  claimantName: string; claimantContact: string; targetUrl: string; basis: string; description: string; declaration: boolean
}

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** 연락처는 이메일 형식이거나, 숫자 8자리 이상의 전화번호여야 한다 */
export function isValidContact(c: string): boolean {
  if (c.includes('@')) return EMAIL.test(c)
  return /^[0-9+\-()\s.]+$/.test(c) && c.replace(/\D/g, '').length >= 8
}

/** 같은 신고자 식별용 — 이메일은 소문자, 전화번호는 숫자만 */
export const normalizeContact = (c: string) => (c.includes('@') ? c.toLowerCase() : c.replace(/\D/g, ''))

/** 같은 신고자(IP·연락처)의 24시간 한도 — 넘으면 접수는 받되 즉시 숨김은 하지 않고 관리자 확인으로 넘긴다 */
export const NOTICE_LIMITS = { windowMs: 24 * 3600_000, maxNotices: 10, maxHiddenSongs: 3, maxHiddenOwners: 2 }

export type RecentNotice = { song_id: string | null; owner_id: string | null; status: string }

/** 최근 24시간 같은 신고자 통지 목록을 보고, 이번 통지를 즉시 숨겨도 되는지·접수 자체를 막을지 정한다 */
export function planNotice(recent: RecentNotice[], songId: string | null, ownerId: string | null): { allow: boolean; hide: boolean } {
  if (recent.length >= NOTICE_LIMITS.maxNotices) return { allow: false, hide: false }
  if (!songId) return { allow: true, hide: false }
  const hidden = recent.filter((r) => r.status !== 'received' && r.song_id)
  const songs = new Set(hidden.map((r) => r.song_id))
  const owners = new Set(hidden.map((r) => r.owner_id).filter(Boolean))
  if (!songs.has(songId) && songs.size >= NOTICE_LIMITS.maxHiddenSongs) return { allow: true, hide: false }
  if (ownerId && !owners.has(ownerId) && owners.size >= NOTICE_LIMITS.maxHiddenOwners) return { allow: true, hide: false }
  return { allow: true, hide: true }
}

/** 권리자 통지 양식 검증 — 모든 칸이 필요하고, 「사실과 다르면 책임진다」에 동의해야 한다 */
export function parseNotice(body: unknown): { ok: true; value: NoticeInput } | { ok: false; error: string } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  const value: NoticeInput = {
    kind: b.kind === 'privacy' ? 'privacy' : 'copyright',
    claimantName: clean(b.claimantName, 100),
    claimantContact: clean(b.claimantContact, 200),
    targetUrl: clean(b.targetUrl, 500),
    basis: clean(b.basis, 1000),
    description: clean(b.description, 3000),
    declaration: b.declaration === true,
  }
  if (value.claimantName.length < 2) return { ok: false, error: '권리자(또는 대리인) 이름을 적어 주세요.' }
  if (!isValidContact(value.claimantContact)) return { ok: false, error: '연락 가능한 이메일이나 전화번호를 정확히 적어 주세요.' }
  if (!/^https?:\/\//i.test(value.targetUrl) || !songIdFromUrl(value.targetUrl)) return { ok: false, error: '침해가 의심되는 곡의 주소(곡 페이지 링크)를 붙여 넣어 주세요.' }
  if (value.basis.length < 5) return { ok: false, error: '권리를 가지고 있다는 근거를 적어 주세요.' }
  if (value.description.length < 10) return { ok: false, error: '어떤 점이 침해인지 설명해 주세요.' }
  if (!value.declaration) return { ok: false, error: '내용이 사실과 다르면 책임진다는 데 동의해 주세요.' }
  return { ok: true, value }
}

/** 재개 요구(소명) 검증 */
export const parseCounter = (v: unknown): string | null => {
  const t = clean(v, 2000)
  return t.length >= 10 ? t : null
}

/** 재개 요구가 들어온 날 + 설정 일수 = 자동 재개 예정일(KST 날짜, YYYY-MM-DD) */
export function restoreOnDate(now = Date.now(), days = MODERATION.rightsRestoreAfterDays): string {
  return new Date(now + 9 * 3600_000 + days * 86400_000).toISOString().slice(0, 10)
}
/** 오늘(KST) 날짜 */
export const todayKst = (now = Date.now()) => new Date(now + 9 * 3600_000).toISOString().slice(0, 10)

type Db = { from: (t: string) => any }

/** 숨겼던 곡을 되돌린다 — 숨기기 전 공개 상태로, 심사 표시는 통과로. 통지 때 넣은 정산 보류도 푼다. */
export async function restoreSong(db: Db, songId: string, wasPublished: boolean) {
  const { data: s } = await db.from('song_history').select('form').eq('id', songId).maybeSingle()
  if (!s) return
  const form = { ...(s.form ?? {}) } as Record<string, unknown>
  delete form.rights_notice_id
  delete form.settle_hold
  form.review = 'approved'
  await db.from('song_history').update({ is_published: wasPublished, form }).eq('id', songId)
}

/** 재개 예정일이 지난 재개 요구를 자동으로 재개한다(권리자의 소송 제기 통지가 없었던 건). 여러 번 불러도 안전하다. */
export async function restoreDueNotices(db: Db, now = Date.now()): Promise<number> {
  try {
    const { data, error } = await db.from('rights_notices').select('id, song_id, was_published').eq('status', 'counter').lte('restore_on', todayKst(now)).limit(50)
    if (error || !data?.length) return 0
    let n = 0
    for (const r of data as { id: number; song_id: string | null; was_published: boolean }[]) {
      // 상태를 먼저 바꿔 한 번만 처리한다
      const { data: moved } = await db.from('rights_notices').update({ status: 'restored', resolved_at: new Date(now).toISOString(), resolve_note: '소송 제기 통지 없이 재개 예정일 경과' }).eq('id', r.id).eq('status', 'counter').select('id')
      if (!moved?.length) continue
      if (r.song_id) await restoreSong(db, r.song_id, r.was_published)
      await db.from('rights_notice_events').insert({ notice_id: r.id, event: 'auto_restored', note: '재개 예정일 경과 — 자동 재개' })
      n++
    }
    return n
  } catch { return 0 }
}
