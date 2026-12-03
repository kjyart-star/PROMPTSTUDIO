import { requireActor, json, UUID_RE } from '@/lib/community/actor'

/** 댓글 삭제(소프트 삭제) — 작성자 본인 또는 인증을 마친 관리자. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  if (!UUID_RE.test(id)) return json({ error: '댓글을 찾을 수 없어요.' }, 404)
  const auth = await requireActor({ allowBanned: true })
  if ('res' in auth) return auth.res
  const { actor, db } = auth
  const { data: c } = await db.from('community_comments').select('id, author_id, status').eq('id', id).maybeSingle()
  if (!c || c.status === 'deleted') return json({ error: '댓글을 찾을 수 없어요.' }, 404)
  if (c.author_id !== actor.id && !(actor.isAdmin && actor.adminVerified)) return json({ error: '내가 쓴 댓글만 지울 수 있어요.' }, 403)
  const { error } = await db.from('community_comments').update({ status: 'deleted' }).eq('id', id)
  if (error) return json({ error: '지우지 못했어요. 잠시 뒤에 다시 해 주세요.' }, 500)
  return json({ ok: true })
}
