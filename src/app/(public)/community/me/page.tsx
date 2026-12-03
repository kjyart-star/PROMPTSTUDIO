import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { serviceDb } from '@/lib/community/db'
import { loadMyActivity, type MyActivity } from '@/lib/community/read'
import { PostTable } from '@/components/community/CommunityParts'
import { timeAgo } from '@/lib/community/format'

export const revalidate = 0
export const metadata: Metadata = { title: '내 활동 | 쿠키뮤직 커뮤니티', robots: { index: false, follow: false } }

export default async function MyActivityPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(`/login?next=${encodeURIComponent('/community/me')}`)
  const db = serviceDb()
  const a: MyActivity = db ? await loadMyActivity(db, user.id).catch(() => ({ posts: [], comments: [], liked: [] })) : { posts: [], comments: [], liked: [] }

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-8 sm:px-8">
      <p className="text-xs"><Link href="/community" className="font-semibold text-on-surface-variant hover:text-primary">← 커뮤니티</Link></p>
      <h1 className="text-2xl font-black text-on-surface">내 활동</h1>
      <section aria-label="내가 쓴 글" className="space-y-3">
        <h2 className="text-sm font-bold text-on-surface">내가 쓴 글 {a.posts.length}</h2>
        {a.posts.length ? <PostTable notices={[]} posts={a.posts} /> : <p className="text-xs text-on-surface-variant">아직 쓴 글이 없어요.</p>}
      </section>
      <section aria-label="내가 쓴 댓글" className="space-y-3">
        <h2 className="text-sm font-bold text-on-surface">내가 쓴 댓글 {a.comments.length}</h2>
        {a.comments.length ? (
          <ul className="space-y-2">
            {a.comments.map((c) => (
              <li key={c.id} className="rounded-xl border border-outline-variant/10 bg-surface-container-low p-3.5 text-xs">
                <Link href={`/community/${c.postId}`} className="font-bold text-on-surface hover:text-primary">{c.postTitle}</Link>
                <span className="ml-2 text-on-surface-variant/60">{timeAgo(c.createdAt)}</span>
                <p className="mt-1 whitespace-pre-wrap break-words text-on-surface-variant">{c.body}</p>
              </li>
            ))}
          </ul>
        ) : <p className="text-xs text-on-surface-variant">아직 쓴 댓글이 없어요.</p>}
      </section>
      <section aria-label="좋아요한 글" className="space-y-3">
        <h2 className="text-sm font-bold text-on-surface">좋아요한 글 {a.liked.length}</h2>
        {a.liked.length ? <PostTable notices={[]} posts={a.liked} /> : <p className="text-xs text-on-surface-variant">좋아요한 글이 없어요.</p>}
      </section>
    </div>
  )
}
