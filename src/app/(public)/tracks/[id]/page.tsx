import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import { loadTrackDetail } from '@/lib/tracks/loadTrackDetail'
import { TrackDetailClient } from '@/components/track/TrackDetailClient'

export const revalidate = 0

const ORIGIN = 'https://cookieplay.app'
const load = cache(async (id: string) => loadTrackDetail(await createClient(), id))

interface PageProps { params: Promise<{ id: string }> }

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params
  const d = await load(id)
  // 검색 크롤러에는 진짜 404 상태로 나가도록 메타 단계에서도 notFound (일반 방문은 스트리밍이라 화면만 404)
  if (!d) notFound()
  const title = `${d.title} — ${d.artist.name} | 쿠키뮤직`
  const description = `${d.artist.name}의 AI 곡 「${d.title}」${d.tags.length ? ` · ${d.tags.slice(0, 4).join(', ')}` : ''}. 쿠키뮤직에서 바로 들어 보세요.`
  const url = `${ORIGIN}/music/tracks/${d.id}`
  const image = d.coverUrl && /^https?:\/\//.test(d.coverUrl) ? [{ url: d.coverUrl, alt: `${d.title} 커버` }] : undefined
  return {
    title,
    description,
    keywords: d.tags,
    alternates: { canonical: url },
    openGraph: { type: 'music.song', siteName: '쿠키뮤직', locale: 'ko_KR', title, description, url, images: image },
    twitter: { card: image ? 'summary_large_image' : 'summary', title, description, images: image?.map((i) => i.url) },
  }
}

export default async function TrackDetailPage({ params }: PageProps) {
  const { id } = await params
  const detail = await load(id)
  if (!detail) notFound()
  return <TrackDetailClient detail={detail} />
}
