import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { loadTrackById } from '@/lib/lite/data'
import { trackArtist, trackCover } from '@/lib/lite/format'
import { TrackHero } from '@/components/lite/TrackHero'

export const revalidate = 60

// 빌드 때 미리 만들 곡·앨범은 없다 — 처음 열릴 때 만들어 60초 동안 캐시(ISR)
export function generateStaticParams() {
  return []
}

const ORIGIN = 'https://cookieplay.app'
const abs = (u: string) => (/^https?:\/\//i.test(u) ? u : `${ORIGIN}${u.startsWith('/') ? '' : '/'}${u}`)

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const t = await loadTrackById(id)
  if (!t) return { title: '곡을 찾을 수 없어요 | 쿠키뮤직' }
  const title = `${t.title} - ${trackArtist(t)} | 쿠키뮤직`
  const description = '쿠키뮤직에서 바로 들어보세요'
  const image = abs(trackCover(t))
  return {
    title,
    description,
    openGraph: { type: 'music.song', siteName: '쿠키뮤직', locale: 'ko_KR', title, description, url: `${ORIGIN}/music/m/t/${id}`, images: [{ url: image }] },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  }
}

export default async function LiteTrackPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const track = await loadTrackById(id)
  if (!track) notFound()
  return <TrackHero track={track} />
}
