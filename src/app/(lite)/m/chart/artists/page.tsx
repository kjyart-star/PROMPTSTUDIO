import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { loadArtistChart } from '@/lib/charts/artistChart'
import { fmtCount } from '@/lib/lite/format'
import { withBase } from '@/lib/basePath'

export const dynamic = 'force-dynamic'

export default async function LiteArtistChart() {
  const sb = await createClient()
  const artists = await loadArtistChart(sb)
  return (
    <>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-[22px] font-extrabold text-on-surface">아티스트 차트</h1>
        <Link href="/m/chart" className="inline-flex items-center min-h-11 px-3 text-[13px] text-on-surface-variant">곡 차트</Link>
      </div>
      <ol>
        {artists.map((a, i) => (
          <li key={a.id}>
            <a href={withBase(`/artists/${a.slug}`)} className="flex items-center gap-3 min-h-16 border-b border-outline-variant/60">
              <span className={`w-9 text-center text-[15px] font-bold tabular-nums ${i < 3 ? 'text-primary' : 'text-on-surface'}`}>{i + 1}</span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={a.avatar_url || withBase('/default-album.png')} alt="" loading="lazy" className="w-12 h-12 rounded-full object-cover bg-surface-container-lowest" />
              <span className="flex-1 min-w-0 text-[14px] font-semibold text-on-surface truncate">{a.name}</span>
              <span className="text-[12px] text-on-surface-variant pr-1">팔로워 {fmtCount(a.followers)}</span>
            </a>
          </li>
        ))}
      </ol>
    </>
  )
}
