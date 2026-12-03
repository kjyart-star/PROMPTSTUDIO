import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import { serviceDb } from '@/lib/community/db'
import { UUID_RE } from '@/lib/community/actor'
import { getPostDetail, listComments } from '@/lib/community/read'
import { PostDetailClient } from '@/components/community/PostDetailClient'

export const revalidate = 0
const ORIGIN = 'https://cookieplay.app'

const viewerOf = cache(async () => {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const db = serviceDb()
  const { data: p } = db ? await db.from('profiles').select('is_admin').eq('id', user.id).maybeSingle() : { data: null }
  return { id: user.id, isAdmin: !!p?.is_admin }
})
const load = cache(async (id: string) => {
  const db = serviceDb()
  if (!db || !UUID_RE.test(id)) return null
  return getPostDetail(db, id, await viewerOf())
})

interface PageProps { params: Promise<{ id: string }> }

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params
  const d = await load(id)
  if (!d) notFound()
  // 가려진 글은 검색에 노출하지 않는다
  const hidden = d.status !== 'visible'
  const title = `${d.title} | 쿠키뮤직 커뮤니티`
  const description = d.body.replace(/\s+/g, ' ').slice(0, 120)
  const url = `${ORIGIN}/music/community/${d.id}`
  return {
    title, description,
    alternates: { canonical: url },
    robots: hidden ? { index: false, follow: false } : undefined,
    openGraph: { type: 'article', siteName: '쿠키뮤직', locale: 'ko_KR', title, description, url, images: d.song?.coverUrl && /^https?:\/\//.test(d.song.coverUrl) ? [{ url: d.song.coverUrl }] : undefined },
  }
}

export default async function CommunityPostPage({ params }: PageProps) {
  const { id } = await params
  const post = await load(id)
  if (!post) notFound()
  const db = serviceDb()!
  const [comments, viewer] = await Promise.all([listComments(db, id), viewerOf()])
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-8">
      <p className="mb-4 text-xs"><Link href="/community" className="font-semibold text-on-surface-variant hover:text-primary">← 커뮤니티</Link></p>
      <PostDetailClient post={post} comments={comments} viewer={viewer ? { id: viewer.id } : null} liked={post.liked} />
    </div>
  )
}
