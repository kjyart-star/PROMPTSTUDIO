import { serverError } from '@/lib/apiError'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * 아티스트 팔로우.
 *   GET  ?artistId=…  → { followerCount, following, monthlyListeners }  (누구나. following 은 로그인했을 때만 true 가 될 수 있다)
 *   POST { artistId } → 팔로우/해제 토글 → { following, followerCount }  (로그인 필요)
 * 숫자는 모두 DB 집계값이다. 기록은 follows 표(RLS: 본인 행만), 집계는 security definer 함수가 낸다.
 */
export async function GET(request: Request) {
  try {
    const artistId = new URL(request.url).searchParams.get('artistId') || ''
    if (!UUID.test(artistId)) return NextResponse.json({ error: 'artistId is required' }, { status: 400 })

    const supabase = await createClient()
    const [state, listeners] = await Promise.all([
      supabase.rpc('follow_state', { p_artist: artistId }),
      supabase.rpc('artist_monthly_listeners', { p_artist: artistId }),
    ])
    if (state.error) throw state.error
    return NextResponse.json({
      followerCount: Number(state.data?.follower_count ?? 0),
      following: !!state.data?.following,
      // 재생 집계를 못 읽거나 0 이면 화면에 표시하지 않는다
      monthlyListeners: listeners.error ? 0 : Number(listeners.data ?? 0),
    })
  } catch (err) {
    return serverError('follow', err, 'Internal Server Error')
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}))
    const artistId = body?.artistId
    if (typeof artistId !== 'string' || !UUID.test(artistId)) {
      return NextResponse.json({ error: 'artistId is required' }, { status: 400 })
    }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: '로그인이 필요해요.' }, { status: 401 })

    const { data, error } = await supabase.rpc('toggle_follow', { p_artist: artistId })
    if (error) {
      if (error.code === 'P0002') return NextResponse.json({ error: 'Artist not found' }, { status: 404 })
      if (error.code === '28000') return NextResponse.json({ error: '로그인이 필요해요.' }, { status: 401 })
      if (error.code === '22023') return NextResponse.json({ error: '내 채널은 팔로우할 수 없어요.' }, { status: 400 })
      throw error
    }
    return NextResponse.json({ following: !!data?.following, followerCount: Number(data?.follower_count ?? 0) })
  } catch (err) {
    return serverError('follow', err, 'Internal Server Error')
  }
}
