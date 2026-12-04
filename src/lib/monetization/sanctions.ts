import { MODERATION } from './config'

export type SanctionLevel = 0 | 1 | 2 | 3 | 4
export type SanctionRow = { level: number; starts_at: string; ends_at: string | null }

export const SANCTION_LABEL: Record<number, string> = { 0: '안내', 1: '경고', 2: '올리기 제한', 3: '정지', 4: '해지' }

/** 단계 → 끝나는 시각(null = 기한 없음) */
export function sanctionEnds(level: SanctionLevel, now = Date.now()): string | null {
  const d = MODERATION.sanctionDays[level]
  return d === null ? null : new Date(now + d * 86400_000).toISOString()
}

/** 지금 적용 중인 가장 높은 단계(없으면 0) */
export function activeLevel(rows: SanctionRow[], now = Date.now()): number {
  let max = 0
  for (const r of rows) {
    if (Date.parse(r.starts_at) > now) continue
    if (r.ends_at && Date.parse(r.ends_at) <= now) continue
    if (r.level > max) max = r.level
  }
  return max
}

/** 올리기 막힘 안내 문구. 막히지 않으면 null */
export function uploadBlockMessage(level: number): string | null {
  if (level >= 4) return '계정이 해지되어 곡을 올릴 수 없어요.'
  if (level === 3) return '계정이 일정 기간 정지되어 곡을 올릴 수 없어요.'
  if (level === 2) return '규칙 위반으로 일정 기간 곡 올리기가 제한돼요.'
  return null
}

/** 같은 사유 경고가 쌓였는가 → 단계 2 로 올릴지 */
export const shouldRestrict = (warningCount: number) => warningCount >= MODERATION.warningsToRestrict
/** 권리 침해 확인 횟수 → 부여할 단계(1회 정지, 반복 침해 해지) */
export const levelForInfringements = (confirmed: number): SanctionLevel => (confirmed >= MODERATION.repeatInfringerAt ? 4 : 3)

type Db = { from: (t: string) => any }

/** 활성 제재 단계 조회. 표가 아직 없는 DB 에서는 0(제한 없음). */
export async function userSanctionLevel(db: Db, userId: string): Promise<number> {
  try {
    const { data, error } = await db.from('account_sanctions').select('level, starts_at, ends_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(50)
    if (error) return 0
    return activeLevel((data ?? []) as SanctionRow[])
  } catch { return 0 }
}

/** 제재 기록 추가(추가만 — 고치거나 지우지 않는다). createdBy null = 규칙(자동) */
export async function addSanction(db: Db, p: { userId: string; level: SanctionLevel; reason: string; songId?: string | null; createdBy?: string | null }) {
  return db.from('account_sanctions').insert({ user_id: p.userId, level: p.level, reason: p.reason.slice(0, 300), song_id: p.songId ?? null, ends_at: sanctionEnds(p.level), created_by: p.createdBy ?? null })
}
