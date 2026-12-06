import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { loadLikedIds } from '@/lib/lite/data'

/**
 * 라이트(/m) 로그인 여부·좋아요한 곡 id — 레이아웃이 쿠키를 읽지 않게(= 공개 페이지를 캐시할 수 있게)
 * 클라이언트가 화면이 뜬 뒤 한 번 물어본다. 개인 값이라 캐시하지 않는다.
 */
export async function GET() {
  const headers = { 'Cache-Control': 'private, no-store' }
  try {
    const sb = await createClient()
    const { data: { user } } = await sb.auth.getUser()
    if (!user) return NextResponse.json({ signedIn: false, likedIds: [] }, { headers })
    return NextResponse.json({ signedIn: true, likedIds: await loadLikedIds(sb, user.id) }, { headers })
  } catch {
    return NextResponse.json({ signedIn: false, likedIds: [] }, { headers })
  }
}
