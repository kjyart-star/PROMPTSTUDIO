import { LIMITS } from '@/lib/community/constants'
import { checkContent, normalizeText } from '@/lib/community/filter'
import { requireActor, json, UUID_RE } from '@/lib/community/actor'

type Ctx = { params: Promise<{ id: string }> }

/** 글 수정 — 작성자 본인만(공지는 인증을 마친 관리자만). 말머리·붙인 곡은 바꿀 수 없다. */
export async function PATCH(req: Request, ctx: Ctx) {
  const { id } = await ctx.params
  if (!UUID_RE.test(id)) return json({ error: '글을 찾을 수 없어요.' }, 404)
  const auth = await requireActor()
  if ('res' in auth) return auth.res
  const { actor, db } = auth
  const { data: post } = await db.from('community_posts').select('id, author_id, category, status').eq('id', id).maybeSingle()
  if (!post || post.status === 'deleted') return json({ error: '글을 찾을 수 없어요.' }, 404)
  if (post.author_id !== actor.id) return json({ error: '내가 쓴 글만 고칠 수 있어요.' }, 403)
  if (post.status === 'hidden') return json({ error: '가려진 글은 고칠 수 없어요.' }, 403)
  if (post.category === 'notice' && !(actor.isAdmin && actor.adminVerified)) return json({ error: '소식은 관리자만 고칠 수 있어요.' }, 403)

  let body: any
  try { body = await req.json() } catch { return json({ error: '요청 형식이 올바르지 않아요.' }, 400) }
  const title = normalizeText(body?.title, LIMITS.titleMax)
  const text = normalizeText(body?.body, LIMITS.bodyMax)
  if (title.length < LIMITS.titleMin) return json({ error: `제목은 ${LIMITS.titleMin}자 이상 써 주세요.` }, 400)
  if (!text) return json({ error: '내용을 써 주세요.' }, 400)
  const bad = checkContent(`${title}\n${text}`)
  if (bad) return json({ error: bad }, 422)

  const patch: Record<string, unknown> = { title, body: text, updated_at: new Date().toISOString() }
  if (post.category === 'promo' && typeof body?.wantsFeedback === 'boolean') patch.wants_feedback = body.wantsFeedback
  const { error } = await db.from('community_posts').update(patch).eq('id', id).eq('author_id', actor.id)
  if (error) return json({ error: '저장하지 못했어요. 잠시 뒤에 다시 해 주세요.' }, 500)
  return json({ ok: true })
}

/** 글 삭제(소프트 삭제) — 작성자 본인 또는 인증을 마친 관리자. */
export async function DELETE(_req: Request, ctx: Ctx) {
  const { id } = await ctx.params
  if (!UUID_RE.test(id)) return json({ error: '글을 찾을 수 없어요.' }, 404)
  const auth = await requireActor({ allowBanned: true })
  if ('res' in auth) return auth.res
  const { actor, db } = auth
  const { data: post } = await db.from('community_posts').select('id, author_id, status').eq('id', id).maybeSingle()
  if (!post || post.status === 'deleted') return json({ error: '글을 찾을 수 없어요.' }, 404)
  if (post.author_id !== actor.id && !(actor.isAdmin && actor.adminVerified)) return json({ error: '내가 쓴 글만 지울 수 있어요.' }, 403)
  const { error } = await db.from('community_posts').update({ status: 'deleted', updated_at: new Date().toISOString() }).eq('id', id)
  if (error) return json({ error: '지우지 못했어요. 잠시 뒤에 다시 해 주세요.' }, 500)
  return json({ ok: true })
}
