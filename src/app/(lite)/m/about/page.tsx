import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { loadChart, type ChartItem } from '@/lib/lite/data'
import { TrackList } from '@/components/lite/TrackList'
import { ShareSiteButton } from '@/components/lite/ShareSiteButton'
import { withBase } from '@/lib/basePath'

export const metadata: Metadata = { title: '쿠키뮤직 소개' }
export const dynamic = 'force-dynamic'

const FEATURES = [
  { title: '실시간 차트', body: '곡마다 쌓이는 재생수와 좋아요가 TOP100과 인기 급상승 순위에 바로 반영돼요.', href: '/m/chart', cta: '차트 보기' },
  { title: '인기 급상승', body: '요즘 갑자기 많이 들리는 곡을 따로 모아 보여 드려요.', href: '/m/chart?type=rising', cta: '급상승 곡 보기' },
  { title: '탐색', body: '곡, 앨범, 아티스트를 검색해서 마음에 드는 음악을 찾아보세요.', href: '/m/search', cta: '탐색하기' },
  { title: '내 음악', body: '좋아요 한 곡과 최근 들은 곡이 내 음악에 모여요.', href: '/m/library', cta: '내 음악 열기' },
]

async function topFive(): Promise<ChartItem[]> {
  try {
    const sb = await createClient()
    const { items } = await loadChart(sb, 'daily')
    return items.slice(0, 5)
  } catch {
    return []
  }
}

export default async function LiteAbout() {
  const top = await topFive()
  return (
    <div className="break-keep [word-break:keep-all] lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10 lg:items-start">
      <div className="min-w-0">
        <h1 className="text-[26px] lg:text-[32px] font-extrabold text-on-surface leading-tight">AI로 만든 음악, 지금 바로 들어보세요</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-on-surface-variant">
          쿠키뮤직은 AI로 만든 곡이 모이는 음원 차트예요. 로그인하지 않아도 곡을 바로 들을 수 있어요.
        </p>

        <ul className="mt-8 grid grid-cols-1 md:grid-cols-2 border-t border-outline-variant">
          {FEATURES.map((f) => (
            <li key={f.title} className="py-5 md:pr-6 border-b border-outline-variant">
              <h2 className="text-[17px] font-bold text-on-surface">{f.title}</h2>
              <p className="mt-1 text-[14px] leading-relaxed text-on-surface-variant">{f.body}</p>
              <Link href={f.href} className="mt-1 inline-flex items-center min-h-11 text-[14px] font-semibold text-primary hover:underline">
                {f.cta}<ChevronRight className="w-4 h-4" />
              </Link>
            </li>
          ))}
          <li className="py-5 md:pr-6 border-b border-outline-variant">
            <h2 className="text-[17px] font-bold text-on-surface">링크 하나로 공유</h2>
            <p className="mt-1 text-[14px] leading-relaxed text-on-surface-variant">곡 링크를 보내면 받는 사람도 로그인 없이 바로 재생할 수 있어요.</p>
          </li>
          <li className="py-5 md:pr-6 border-b border-outline-variant">
            <h2 className="text-[17px] font-bold text-on-surface">가사가 흐르는 재생 화면</h2>
            <p className="mt-1 text-[14px] leading-relaxed text-on-surface-variant">재생 중인 곡을 누르면 가사가 노래에 맞춰 흐르는 화면이 열려요.</p>
          </li>
        </ul>
      </div>

      {/* PC 에서는 오른쪽 칸 — 오늘 차트·만들기 안내·바로 듣기 */}
      <aside className="mt-8 lg:mt-0 lg:sticky lg:top-6 flex flex-col gap-6">
        {top.length > 0 && (
          <section>
            <h2 className="text-[17px] font-bold text-on-surface mb-2">오늘 차트 TOP 5</h2>
            <TrackList items={top.map((i) => ({ track: i.track, rank: i.rank, change: i.rank_change, plays: i.play_count }))} showChange />
          </section>
        )}

        <section className="p-4 rounded-[8px] bg-surface-container-low border border-outline-variant">
          <h2 className="text-[17px] font-bold text-on-surface">내 곡을 만들고 올리고 싶다면</h2>
          <p className="mt-1 text-[14px] leading-relaxed text-on-surface-variant">곡을 직접 만들고 올리는 일은 PC 버전에서 할 수 있어요.</p>
          <a href={withBase('')} className="mt-1 inline-flex items-center min-h-11 text-[14px] font-semibold text-primary hover:underline">
            PC 버전으로 가기<ChevronRight className="w-4 h-4" />
          </a>
        </section>

        <Link href="/m/chart" className="flex items-center justify-center min-h-12 rounded-[8px] bg-primary text-on-primary text-[15px] font-semibold">
          지금 차트 듣기
        </Link>
        <ShareSiteButton />
      </aside>
    </div>
  )
}
