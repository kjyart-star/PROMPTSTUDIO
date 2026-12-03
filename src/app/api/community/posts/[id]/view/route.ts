import { hit } from '@/lib/rateLimit'
import { serviceDb } from '@/lib/community/db'
import { viewerKey, json, UUID_RE } from '@/lib/community/actor'
import { recordView } from '@/lib/community/views'
import { createClient } from '@/lib/supabase/server'

/** 조회 1회 기록 — 글 화면이 열릴 때 한 번 부른다. 같은 사람은 1시간에 한 번만 세고, DB 에는 묶어서 올린다. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  if (!UUID_RE.test(id)) return json({ counted: false }, 400)
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const viewer = viewerKey(req, user?.id)
  if (!hit(`cviewall:${viewer}`, 60, 60_000)) return json({ counted: false })
  const db = serviceDb()
  if (!db) return json({ counted: false })
  return json({ counted: await recordView(db, id, viewer) })
}
