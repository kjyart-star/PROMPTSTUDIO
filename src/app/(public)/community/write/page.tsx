import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect, notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { serviceDb } from '@/lib/community/db'
import { UUID_RE } from '@/lib/community/actor'
import { loadSongs } from '@/lib/community/read'
import { PostForm } from '@/components/community/PostForm'

export const revalidate = 0
export const metadata: Metadata = { title: '글쓰기 | 쿠키뮤직 커뮤니티', robots: { index: false, follow: false } }

interface PageProps { searchParams: Promise<{ edit?: string; category?: string }> }

export default async function WritePage({ searchParams }: PageProps) {
  const { edit, category } = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(`/login?next=${encodeURIComponent('/community/write')}`)

  let initial
  if (edit) {
    const db = serviceDb()
    if (!db || !UUID_RE.test(edit)) notFound()
    const { data: p } = await db.from('community_posts').select('id, author_id, category, title, body, wants_feedback, song_id, status').eq('id', edit).maybeSingle()
    if (!p || p.author_id !== user.id || p.status !== 'visible') notFound()
    const songs = p.song_id ? await loadSongs(db, [p.song_id]) : new Map()
    initial = { id: p.id, category: p.category, title: p.title, body: p.body, wantsFeedback: !!p.wants_feedback, songTitle: songs.get(p.song_id)?.title ?? null }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-8">
      <p className="mb-4 text-xs"><Link href="/community" className="font-semibold text-on-surface-variant hover:text-primary">← 커뮤니티</Link></p>
      <h1 className="mb-6 text-2xl font-black text-on-surface">{initial ? '글 수정' : '글쓰기'}</h1>
      <PostForm initial={initial} defaultCategory={category === 'promo' || category === 'tips' || category === 'question' ? category : 'free'} />
    </div>
  )
}
