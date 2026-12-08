import { serverError } from '@/lib/apiError'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * 좋아요 토글. 기록은 사용자·곡 단위 표(song_likes / likes)에, 카운트는 DB 의 toggle_like 함수가
 * 같은 문장 안에서 원자적으로 증감한다(읽고-쓰기 경쟁·남의 행 UPDATE 없음).
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}))
    const track_id = body?.track_id
    if (typeof track_id !== 'string' || !UUID.test(track_id)) {
      return NextResponse.json({ error: 'track_id is required' }, { status: 400 })
    }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized. Please sign in.' }, { status: 401 })
    }

    const { data, error } = await supabase.rpc('toggle_like', { p_id: track_id })
    if (error) {
      if (error.code === 'P0002') return NextResponse.json({ error: 'Song not found' }, { status: 404 })
      if (error.code === '28000') return NextResponse.json({ error: 'Unauthorized. Please sign in.' }, { status: 401 })
      throw error
    }
    return NextResponse.json({ liked: !!data?.liked, like_count: Number(data?.like_count ?? 0) })
  } catch (err: any) {
    console.error('Error toggling like:', err)
    return serverError('likes', err, 'Internal Server Error')
  }
}
