import { hit } from '@/lib/rateLimit'
import { LIMITS } from '@/lib/community/constants'
import { checkContent, normalizeText } from '@/lib/community/filter'
import { requireActor, json, UUID_RE } from '@/lib/community/actor'

/** 댓글 쓰기 — 로그인 필수, 보이는 글에만. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  if (!UUID_RE.test(id)) return json({ error: '글을 찾을 수 없어요.' }, 404)
  const auth = await requireActor()
  if ('res' in auth) return auth.res
  const { actor, db } = auth
  let body: any
  try { body = await req.json() } catch { return json({ error: '요청 형식이 올바르지 않아요.' }, 400) }
  const text = normalizeText(body?.body, LIMITS.commentMax)
  if (!text) return json({ error: '댓글 내용을 써 주세요.' }, 400)
  const bad = checkContent(text)
  if (bad) return json({ error: bad }, 422)
  if (!hit(`ccomment:${actor.id}`, LIMITS.commentPerMinute, 60_000)) return json({ error: '너무 빨리 쓰고 있어요. 잠시 뒤에 다시 해 주세요.' }, 429)

  const { data: post } = await db.from('community_posts').select('id, status').eq('id', id).maybeSingle()
  if (!post || post.status !== 'visible') return json({ error: '글을 찾을 수 없어요.' }, 404)

  const now = Date.now()
  const { data: recentRows } = await db.from('community_comments').select('id, post_id, body, created_at')
    .eq('author_id', actor.id).gte('created_at', new Date(now - 86_400_000).toISOString()).limit(LIMITS.commentPerDay + 1)
  const recent = (recentRows ?? []) as any[]
  if (recent.length >= LIMITS.commentPerDay) return json({ error: `하루에 댓글은 ${LIMITS.commentPerDay}개까지 쓸 수 있어요.` }, 429)
  if (recent.some((r) => r.post_id === id && r.body === text && now - new Date(r.created_at).getTime() < 600_000)) return json({ error: '같은 댓글을 방금 올렸어요.' }, 409)

  const { data, error } = await db.from('community_comments').insert({ post_id: id, author_id: actor.id, body: text }).select('id').single()
  if (error || !data) return json({ error: '댓글을 저장하지 못했어요. 잠시 뒤에 다시 해 주세요.' }, 500)
  return json({ id: data.id }, 201)
}
