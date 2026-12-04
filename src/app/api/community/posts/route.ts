import { hit } from '@/lib/rateLimit'
import { LIMITS, CATEGORIES } from '@/lib/community/constants'
import { checkContent, normalizeText } from '@/lib/community/filter'
import { requireActor, json, UUID_RE } from '@/lib/community/actor'

/** 글쓰기 — 로그인 필수. 말머리·길이·욕설/개인정보/외부 링크·속도·곡 홍보 한도를 서버가 전부 집행한다. */
export async function POST(req: Request) {
  const auth = await requireActor()
  if ('res' in auth) return auth.res
  const { actor, db } = auth

  let body: any
  try { body = await req.json() } catch { return json({ error: '요청 형식이 올바르지 않아요.' }, 400) }

  const category = typeof body?.category === 'string' ? body.category : ''
  const cat = CATEGORIES.find((c) => c.id === category)
  if (!cat) return json({ error: '말머리를 골라 주세요.' }, 400)
  if (category === 'notice' && !(actor.isAdmin && actor.adminVerified)) return json({ error: '소식은 관리자만 쓸 수 있어요.' }, 403)

  const title = normalizeText(body?.title, LIMITS.titleMax)
  const text = normalizeText(body?.body, LIMITS.bodyMax)
  if (title.length < LIMITS.titleMin) return json({ error: `제목은 ${LIMITS.titleMin}자 이상 써 주세요.` }, 400)
  if (!text) return json({ error: '내용을 써 주세요.' }, 400)
  const bad = checkContent(`${title}\n${text}`)
  if (bad) return json({ error: bad }, 422)

  if (!hit(`cpost:${actor.id}`, LIMITS.postPerMinute, 60_000)) return json({ error: '너무 빨리 쓰고 있어요. 잠시 뒤에 다시 해 주세요.' }, 429)

  const now = Date.now()
  // 이 사람의 최근 7일 글(삭제·숨김 포함 — 지우고 다시 올리는 우회를 막는다)
  const { data: recentRows } = await db.from('community_posts').select('id, category, title, body, song_id, created_at')
    .eq('author_id', actor.id).gte('created_at', new Date(now - LIMITS.promoPerSongMs).toISOString()).limit(300)
  const recent = (recentRows ?? []) as any[]
  const within = (r: any, ms: number) => now - new Date(r.created_at).getTime() < ms
  if (recent.filter((r) => within(r, 86_400_000)).length >= LIMITS.postPerDay) return json({ error: `하루에 글은 ${LIMITS.postPerDay}개까지 쓸 수 있어요.` }, 429)
  if (recent.some((r) => within(r, 86_400_000) && r.title === title && r.body === text)) return json({ error: '같은 글을 이미 올렸어요.' }, 409)

  let songId: string | null = null
  let wantsFeedback = false
  if (category === 'promo') {
    const sid: string = typeof body?.songId === 'string' ? body.songId : ''
    if (!UUID_RE.test(sid)) return json({ error: '홍보할 내 곡을 골라 주세요.' }, 400)
    const { data: song } = await db.from('song_history').select('id').eq('id', sid).eq('user_id', actor.id)
      .eq('is_published', true).eq('status', 'completed').is('trashed_at', null).maybeSingle()
    if (!song) return json({ error: '내가 올린 공개 곡만 홍보할 수 있어요.' }, 403)
    if (recent.some((r) => r.category === 'promo' && within(r, LIMITS.promoPerAccountMs))) return json({ error: '「내 곡 들어봐요」는 24시간에 1번만 올릴 수 있어요.' }, 429)
    songId = sid
    if (recent.some((r) => r.song_id === sid)) return json({ error: '같은 곡은 7일에 1번만 홍보할 수 있어요.' }, 429)
    wantsFeedback = body?.wantsFeedback === true
  }

  const { data, error } = await db.from('community_posts')
    .insert({ author_id: actor.id, category, title, body: text, song_id: songId, wants_feedback: wantsFeedback })
    .select('id').single()
  if (error || !data) return json({ error: '글을 저장하지 못했어요. 잠시 뒤에 다시 해 주세요.' }, 500)
  return json({ id: data.id }, 201)
}
