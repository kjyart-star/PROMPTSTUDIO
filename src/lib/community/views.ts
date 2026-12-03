import { hit } from '@/lib/rateLimit'
import { LIMITS } from './constants'
import type { Db } from './db'

/**
 * 조회수 묶음 반영 — 요청마다 UPDATE 하지 않는다.
 *  1) 같은 사람은 같은 글을 1시간에 한 번만 센다(hit).
 *  2) 센 값은 인스턴스 메모리에 모았다가 20건이 쌓이거나 60초가 지나면 한 번의 rpc 로 올린다.
 * 서버리스 인스턴스가 먼저 사라지면 마지막 묶음 일부는 못 올라갈 수 있다(조회수는 근사치로 둔다).
 */
const pending = new Map<string, number>()
let lastFlush = Date.now()
const FLUSH_COUNT = 20
const FLUSH_MS = 60_000

export async function flushViews(db: Db): Promise<void> {
  if (pending.size === 0) return
  const ids = [...pending.keys()]
  const counts = ids.map((id) => pending.get(id)!)
  pending.clear()
  lastFlush = Date.now()
  try { await db.rpc('community_add_views', { p_ids: ids, p_counts: counts }) } catch { /* 조회수는 최선 노력 */ }
}

/** 조회 1회를 센다. 센 경우 true. 필요하면 이어서 묶음 반영한다. */
export async function recordView(db: Db, postId: string, viewer: string, now = Date.now()): Promise<boolean> {
  if (!hit(`cview:${viewer}:${postId}`, 1, LIMITS.viewDedupeMs, now)) return false
  pending.set(postId, (pending.get(postId) ?? 0) + 1)
  let total = 0
  pending.forEach((n) => { total += n })
  if (total >= FLUSH_COUNT || now - lastFlush >= FLUSH_MS) await flushViews(db)
  return true
}

export function _pendingForTest() { return new Map(pending) }
export function _resetViewsForTest() { pending.clear(); lastFlush = Date.now() }
