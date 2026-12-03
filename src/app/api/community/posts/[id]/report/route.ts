import { hit } from '@/lib/rateLimit'
import { normalizeText } from '@/lib/community/filter'
import { fileReport } from '@/lib/community/report'
import { requireActor, json, UUID_RE } from '@/lib/community/actor'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  if (!UUID_RE.test(id)) return json({ error: '글을 찾을 수 없어요.' }, 404)
  const auth = await requireActor()
  if ('res' in auth) return auth.res
  const { actor, db } = auth
  if (!hit(`creport:${actor.id}`, 10, 60_000)) return json({ error: '잠시 뒤에 다시 해 주세요.' }, 429)
  const { data: post } = await db.from('community_posts').select('id, author_id, status').eq('id', id).maybeSingle()
  if (!post || post.status !== 'visible') return json({ error: '글을 찾을 수 없어요.' }, 404)
  if (post.author_id === actor.id) return json({ error: '내 글은 신고할 수 없어요.' }, 400)
  let reason = ''
  try { reason = normalizeText((await req.json())?.reason, 200) } catch { /* 사유는 선택 */ }
  const r = await fileReport(db, 'post', id, actor.id, reason)
  if (!r.ok) return json({ error: '신고를 접수하지 못했어요. 잠시 뒤에 다시 해 주세요.' }, 500)
  return json({ reported: true, already: r.already, hidden: r.hidden })
}
