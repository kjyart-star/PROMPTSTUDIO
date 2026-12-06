import Link from 'next/link'
import { Megaphone } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { loadChart, loadLatestAlbums, loadLatestTracks } from '@/lib/lite/data'
import { Section } from '@/components/lite/Section'
import { TrackList } from '@/components/lite/TrackList'
import { AlbumGrid } from '@/components/lite/AlbumGrid'

export const dynamic = 'force-dynamic'

export default async function LiteHome() {
  const sb = await createClient()
  const [noticeRes, rising, chart, latest, albums] = await Promise.all([
    sb.from('announcements').select('id, title').order('created_at', { ascending: false }).limit(1).maybeSingle(),
    loadChart(sb, 'rising').catch(() => ({ items: [], date: null })),
    loadChart(sb, 'daily').catch(() => ({ items: [], date: null })),
    loadLatestTracks(sb, 10).catch(() => []),
    loadLatestAlbums(sb, 8).catch(() => []),
  ])
  const notice = noticeRes.data

  return (
    <>
      {notice && (
        <Link href="/m/notices" className="flex items-center gap-2 min-h-11 px-3 mb-6 rounded-[8px] bg-surface-container-low border border-outline-variant text-[13px] text-on-surface">
          <Megaphone className="w-4 h-4 text-primary shrink-0" />
          <span className="truncate">{notice.title}</span>
        </Link>
      )}

      {rising.items.length > 0 && (
        <Section title="인기 급상승" href="/m/chart?type=rising">
          <TrackList items={rising.items.slice(0, 10).map((c, i) => ({ track: c.track, rank: i + 1, note: c.rising_gain !== undefined ? `+${c.rising_gain}명` : undefined }))} />
        </Section>
      )}

      <Section title="TOP 100" href="/m/chart">
        <TrackList
          showChange
          items={chart.items.slice(0, 10).map((c) => ({ track: c.track, rank: c.rank, change: c.rank_change, plays: c.play_count }))}
        />
      </Section>

      <Section title="최신 음악" href="/m/search">
        <TrackList items={latest.map((track) => ({ track }))} />
      </Section>

      {albums.length > 0 && (
        <Section title="최신 앨범">
          <AlbumGrid albums={albums} />
        </Section>
      )}
    </>
  )
}
