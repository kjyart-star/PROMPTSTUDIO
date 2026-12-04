import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import { serviceDb } from '@/lib/community/db'
import { listPosts, getHotPosts, getCategoryCounts, type ListResult } from '@/lib/community/read'
import { CategoryTabs, SortAndSearch, PostTable, EmptyState, Pager, Sidebar } from '@/components/community/CommunityParts'

export const revalidate = 0

const ORIGIN = 'https://cookieplay.app'
export const metadata: Metadata = {
  title: '커뮤니티 | 쿠키뮤직',
  description: '쿠키뮤직 사랑방 — 만든 곡을 들려주고, 궁금한 걸 묻고, 곡 만드는 법을 나눠 보세요.',
  alternates: { canonical: `${ORIGIN}/music/community` },
}

interface PageProps { searchParams: Promise<{ category?: string; sort?: string; q?: string; page?: string }> }

export default async function CommunityPage({ searchParams }: PageProps) {
  const sp = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const db = serviceDb()
  const empty: ListResult = { notices: [], posts: [], page: 1, hasNext: false, category: 'all', sort: 'new', q: '' }
  const [list, hot, counts] = await Promise.all([
    db ? listPosts(db, { category: sp.category, sort: sp.sort, q: sp.q, page: Number(sp.page) }).catch(() => empty) : empty,
    getHotPosts().catch(() => []),
    getCategoryCounts().catch(() => ({} as Record<string, number>)),
  ])
  const query = { category: list.category, sort: list.sort, q: list.q }
  const writeHref = user ? '/community/write' : '/login?next=/community/write'
  const filtered = list.category !== 'all' || !!list.q

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
      <header className="mb-6">
        <h1 className="text-2xl font-black text-on-surface sm:text-3xl">커뮤니티</h1>
        <p className="mt-1 text-sm text-on-surface-variant">만든 곡을 들려주고, 궁금한 걸 묻고, 곡 만드는 법을 나눠요.</p>
      </header>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-4">
          <CategoryTabs query={query} counts={counts} />
          <SortAndSearch query={query} />
          {list.q && <p className="text-xs text-on-surface-variant">‘{list.q}’ 검색 결과</p>}
          {list.notices.length + list.posts.length === 0
            ? <EmptyState filtered={filtered} writeHref={writeHref} />
            : <PostTable notices={list.notices} posts={list.posts} />}
          <Pager query={query} page={list.page} hasNext={list.hasNext} />
        </div>
        <Sidebar writeHref={writeHref} signedIn={!!user} hot={hot} />
      </div>
    </div>
  )
}
