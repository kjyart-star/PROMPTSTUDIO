import { requireActor, json, UUID_RE } from '@/lib/community/actor'

/** 관리자(2차 인증까지 마친 경우만): 가려진 글·댓글 목록 / 복구·숨김·삭제. */
async function admin() {
  const auth = await requireActor({ allowBanned: true })
  if ('res' in auth) return auth
  if (!auth.actor.isAdmin || !auth.actor.adminVerified) return { res: json({ error: '관리자만 쓸 수 있어요.' }, 403) }
  return auth
}

export async function GET() {
  const a = await admin()
  if ('res' in a) return a.res
  const { db } = a
  const [p, c] = await Promise.all([
    db.from('community_posts').select('id, title, category, status, hidden_reason, report_count, created_at').in('status', ['hidden']).order('created_at', { ascending: false }).limit(100),
    db.from('community_comments').select('id, post_id, body, status, hidden_reason, report_count, created_at').in('status', ['hidden']).order('created_at', { ascending: false }).limit(100),
  ])
  return json({ posts: p.data ?? [], comments: c.data ?? [] })
}

export async function POST(req: Request) {
  const a = await admin()
  if ('res' in a) return a.res
  const { db } = a
  let body: any
  try { body = await req.json() } catch { return json({ error: '요청 형식이 올바르지 않아요.' }, 400) }
  const { action, type, id } = body ?? {}
  if (!['restore', 'hide', 'delete'].includes(action) || !['post', 'comment'].includes(type) || typeof id !== 'string' || !UUID_RE.test(id)) return json({ error: '요청이 올바르지 않아요.' }, 400)
  const table = type === 'post' ? 'community_posts' : 'community_comments'
  const patch = action === 'restore' ? { status: 'visible', hidden_reason: null, report_count: 0 }
    : action === 'hide' ? { status: 'hidden', hidden_reason: 'admin' }
    : { status: 'deleted' }
  const { error } = await db.from(table).update(patch).eq('id', id)
  if (error) return json({ error: '처리하지 못했어요.' }, 500)
  // 복구하면 쌓인 신고를 비워, 곧바로 다시 자동 숨김되지 않게 한다
  if (action === 'restore') await db.from('community_reports').delete().eq('target_type', type).eq('target_id', id)
  return json({ ok: true })
}
