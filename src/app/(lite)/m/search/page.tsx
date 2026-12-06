import { createClient } from '@/lib/supabase/server'
import { loadLatestTracks, searchLite } from '@/lib/lite/data'
import { SearchBox } from '@/components/lite/SearchBox'
import { Section, Empty } from '@/components/lite/Section'
import { TrackList } from '@/components/lite/TrackList'
import { AlbumGrid } from '@/components/lite/AlbumGrid'
import { withBase } from '@/lib/basePath'

export const dynamic = 'force-dynamic'

export default async function LiteSearch({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = '' } = await searchParams
  const sb = await createClient()
  const query = q.trim()

  if (!query) {
    const latest = await loadLatestTracks(sb, 20)
    return (
      <>
        <SearchBox initial="" />
        <Section title="최신 음악">
          <TrackList items={latest.map((track) => ({ track }))} />
        </Section>
      </>
    )
  }

  const { tracks, albums, artists } = await searchLite(sb, query)
  const none = !tracks.length && !albums.length && !artists.length
  return (
    <>
      <SearchBox initial={query} />
      {none && <Empty>「{query}」 검색 결과가 없어요</Empty>}
      {tracks.length > 0 && (
        <Section title="곡">
          <TrackList listenAll items={tracks.map((track) => ({ track }))} />
        </Section>
      )}
      {albums.length > 0 && (
        <Section title="앨범"><AlbumGrid albums={albums} /></Section>
      )}
      {artists.length > 0 && (
        <Section title="아티스트">
          {artists.map((a) => (
            <a key={a.id} href={withBase(`/artists/${a.slug}`)} className="flex items-center gap-3 min-h-14 border-b border-outline-variant/60">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={a.avatar_url || withBase('/default-album.png')} alt="" loading="lazy" className="w-11 h-11 rounded-full object-cover bg-surface-container-lowest" />
              <span className="text-[14px] font-semibold text-on-surface truncate">{a.name}</span>
            </a>
          ))}
        </Section>
      )}
    </>
  )
}
