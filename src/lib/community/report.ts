import { LIMITS } from './constants'
import type { Db } from './db'

/**
 * 신고 접수 — 같은 사람은 같은 대상에 한 번만. 서로 다른 N명이 신고하면 자동 숨김(공지는 제외).
 * 숨김은 삭제가 아니다: 관리자 화면에서 복구할 수 있다.
 */
export async function fileReport(db: Db, type: 'post' | 'comment', targetId: string, reporterId: string, reason: string): Promise<{ ok: true; hidden: boolean; already: boolean } | { ok: false }> {
  const { error } = await db.from('community_reports').insert({ target_type: type, target_id: targetId, reporter_id: reporterId, reason })
  if (error) {
    if ((error as any).code === '23505') return { ok: true, hidden: false, already: true }
    return { ok: false }
  }
  const { data: rows } = await db.from('community_reports').select('id').eq('target_type', type).eq('target_id', targetId)
  const n = (rows ?? []).length
  const table = type === 'post' ? 'community_posts' : 'community_comments'
  const patch: Record<string, unknown> = { report_count: n }
  let hidden = false
  if (n >= LIMITS.reportHideAt) {
    const { data: target } = await db.from(table).select('status' + (type === 'post' ? ', category' : '')).eq('id', targetId).maybeSingle()
    if (target?.status === 'visible' && target?.category !== 'notice') { patch.status = 'hidden'; patch.hidden_reason = 'reports'; hidden = true }
  }
  await db.from(table).update(patch).eq('id', targetId)
  return { ok: true, hidden, already: false }
}
