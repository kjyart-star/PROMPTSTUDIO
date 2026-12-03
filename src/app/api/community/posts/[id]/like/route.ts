import { hit } from '@/lib/rateLimit'
import { requireActor, json, UUID_RE } from '@/lib/community/actor'

/** 좋아요 토글 — 로그인 필수, 보이는 글에만. 숫자는 DB 트리거가 맞춘다. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  if (!UUID_RE.test(id)) return json({ error: '글을 찾을 수 없어요.' }, 404)
  const auth = await requireActor()
  if ('res' in auth) return auth.res
  const { actor, db } = auth
  if (!hit(`clike:${actor.id}`, 30, 60_000)) return json({ error: '잠시 뒤에 다시 눌러 주세요.' }, 429)
  const { data: post } = await db.from('community_posts').select('id, status').eq('id', id).maybeSingle()
  if (!post || post.status !== 'visible') return json({ error: '글을 찾을 수 없어요.' }, 404)
  const { data: existing } = await db.from('community_post_likes').select('post_id').eq('post_id', id).eq('user_id', actor.id).maybeSingle()
  if (existing) await db.from('community_post_likes').delete().eq('post_id', id).eq('user_id', actor.id)
  else await db.from('community_post_likes').insert({ post_id: id, user_id: actor.id })
  const { data: after } = await db.from('community_posts').select('like_count').eq('id', id).maybeSingle()
  return json({ liked: !existing, likeCount: after?.like_count ?? 0 })
}
