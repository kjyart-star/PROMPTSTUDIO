import { NextResponse } from 'next/server'
import { isResponse, requireUser } from '@/lib/monetization/server'
import { getSettings, isEventOpen } from '@/lib/monetization/settings'

/**
 * 크리에이터 수익 화면 데이터 — 내 곡의 일별 유효 재생·청취자 수와 전체 대비 비율.
 * 집계는 DB 함수(로그인한 본인 곡만)가 하고, 응답은 10분 동안 브라우저가 들고 있는다.
 * 금액은 만들지 않는다: 정산 풀·배분율이 설정에 없으면 비율만 돌려준다.
 */
export async function GET(request: Request) {
  const a = await requireUser()
  if (isResponse(a)) return a
  const days = Math.min(90, Math.max(1, Number(new URL(request.url).searchParams.get('days')) || 30))
  const [stats, total, songs, settings] = await Promise.all([
    a.supabase.rpc('creator_valid_stats', { p_days: days }),
    a.supabase.rpc('platform_valid_plays', { p_days: days }),
    a.supabase.from('song_history').select('id, title, image_url, is_published').eq('user_id', a.user.id).is('trashed_at', null),
    getSettings(),
  ])
  const rows = ((stats.data ?? []) as { day: string; song_id: string; valid_plays: number; listeners: number }[]).map((r) => ({ ...r, valid_plays: Number(r.valid_plays), listeners: Number(r.listeners) }))
  const mine = rows.reduce((t, r) => t + r.valid_plays, 0)
  const platform = Number(total.data ?? 0)
  const poolReady = settings.settlement.monthlyPoolKrw !== null && settings.settlement.revenueShareRate !== null
  const res = NextResponse.json({
    days,
    rows,
    songs: songs.data ?? [],
    totals: { mine, platform, ratio: platform > 0 ? mine / platform : 0 },
    event: { open: isEventOpen(settings), endsOn: settings.eventEndsOn },
    // 금액 예상은 정산 풀·배분율이 정해지고 이벤트가 끝난 뒤에만 계산 근거가 생긴다
    estimate: poolReady && !isEventOpen(settings) ? { poolReady: true } : { poolReady: false },
  })
  res.headers.set('Cache-Control', 'private, max-age=600')
  return res
}
