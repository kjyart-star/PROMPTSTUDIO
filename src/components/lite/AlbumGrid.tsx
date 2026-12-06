import Link from 'next/link'
import type { LiteAlbum } from '@/lib/lite/data'

export function AlbumGrid({ albums }: { albums: LiteAlbum[] }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {albums.map((a) => (
        <Link key={a.id} href={`/m/a/${a.id}`} className="block min-w-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={a.cover_url} alt="" loading="lazy" className="w-full aspect-square rounded-[8px] object-cover bg-surface-container-lowest" />
          <p className="mt-2 text-[14px] font-semibold text-on-surface truncate">{a.title}</p>
          <p className="text-[12px] text-on-surface-variant truncate">{a.artistName}</p>
        </Link>
      ))}
    </div>
  )
}
