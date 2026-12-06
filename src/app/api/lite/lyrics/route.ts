import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { fetchTracksByIds } from '@/lib/lite/data'

/** 라이트 목록은 가사를 빼고 내려보낸다 — 재생이 시작되면 그 곡의 가사·시간표만 여기서 받는다. */
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get('id') || ''
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'bad id' }, { status: 400 })
  const sb = await createClient()
  let [t] = await fetchTracksByIds(sb, [id], true)
  if (!t) {
    // 내가 좋아요한 비공개 곡 등 — 로그인했을 때만 권한(RLS) 안에서 한 번 더
    const { data: { user } } = await sb.auth.getUser()
    if (user) [t] = await fetchTracksByIds(sb, [id], false)
  }
  if (!t) return NextResponse.json({ error: 'not found' }, { status: 404 })
  return NextResponse.json(
    { lyrics: t.lyrics || '', lrc: (t as any).lrc ?? null },
    { headers: { 'Cache-Control': 'private, max-age=300' } }
  )
}
