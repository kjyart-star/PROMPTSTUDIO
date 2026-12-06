import { notFound } from 'next/navigation'
import { createPublicClient } from '@/lib/supabase/public'
import { loadAlbumWithTracks } from '@/lib/lite/data'
import { TrackList } from '@/components/lite/TrackList'
import { Empty } from '@/components/lite/Section'

export const revalidate = 60

// 빌드 때 미리 만들 곡·앨범은 없다 — 처음 열릴 때 만들어 60초 동안 캐시(ISR)
export function generateStaticParams() {
  return []
}

export default async function LiteAlbum({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const data = await loadAlbumWithTracks(createPublicClient(), id)
  if (!data) notFound()
  return (
    <>
      <div className="flex items-end gap-4 mb-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={data.album.cover_url} alt="" className="w-28 h-28 rounded-[8px] object-cover bg-surface-container-lowest" />
        <div className="min-w-0">
          <h1 className="text-[20px] font-extrabold text-on-surface truncate">{data.album.title}</h1>
          <p className="text-[13px] text-on-surface-variant truncate">{data.album.artistName}</p>
        </div>
      </div>
      {data.tracks.length ? <TrackList listenAll items={data.tracks.map((track) => ({ track }))} /> : <Empty>수록곡이 없어요</Empty>}
    </>
  )
}
