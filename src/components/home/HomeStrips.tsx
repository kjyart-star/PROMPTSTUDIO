import Link from 'next/link'
import { Music, TrendingUp } from 'lucide-react'
import { ShareTrackButton } from '@/components/common/ShareTrackButton'
import type { RisingItem, CategoryItem } from '@/lib/charts/homeStrips'

/** 첫 화면 「지금 급상승」·「상황별로 듣기」 띠. 데이터가 없는 띠는 통째로 그리지 않는다(빈 띠 금지). 줄바꿈 격자라 가로 스크롤이 없다. */
export function HomeStrips({ rising, categories }: { rising: RisingItem[]; categories: CategoryItem[] }) {
  if (rising.length === 0 && categories.length === 0) return null
  return (
    <div className="space-y-10">
      {rising.length > 0 && (
        <section aria-label="지금 급상승" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-on-surface-variant">
              <TrendingUp className="h-3.5 w-3.5 text-primary" />지금 급상승
            </h2>
            <Link href="/charts?type=rising" className="text-[11px] font-bold text-primary hover:underline">전체보기</Link>
          </div>
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {rising.map((r) => (
              <li key={r.id} className="relative">
                <Link href={`/tracks/${r.id}`} className="group block">
                  <div className="aspect-square overflow-hidden rounded-xl border border-outline-variant/15 bg-surface-container-lowest">
                    {r.coverUrl ? <img src={r.coverUrl} alt="" className="h-full w-full object-cover transition-transform group-hover:scale-105" /> : <div className="flex h-full items-center justify-center"><Music className="h-6 w-6 text-on-surface-variant/40" /></div>}
                  </div>
                  <span className="mt-1.5 block truncate text-xs font-semibold text-on-surface group-hover:text-primary">{r.title}</span>
                  <span className="block truncate text-[10px] text-on-surface-variant/80">{r.artistName} · 청취자 +{r.gain}명</span>
                </Link>
                <ShareTrackButton track={{ id: r.id, title: r.title, artist: r.artistName }} className="absolute right-1 top-1 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-background/70 text-on-surface hover:text-primary" />
              </li>
            ))}
          </ul>
        </section>
      )}
      {categories.length > 0 && (
        <section aria-label="상황별로 듣기" className="space-y-4">
          <h2 className="text-xs font-black uppercase tracking-widest text-on-surface-variant">상황별로 듣기</h2>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <Link key={c.id} href={`/charts?category=${c.id}`} className="rounded-full border border-outline-variant/10 bg-surface-container-low px-3.5 py-1.5 text-xs font-semibold text-on-surface-variant transition-colors hover:border-primary/40 hover:text-on-surface">
                {c.ko}
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
