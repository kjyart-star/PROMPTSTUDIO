'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Heart, Eye, Flag, Pencil, Trash2, MessageSquare } from 'lucide-react'
import { withBase } from '@/lib/basePath'
import { LIMITS, categoryLabel } from '@/lib/community/constants'
import { timeAgo, fmt } from '@/lib/community/format'
import type { PostDetail, CommentItem } from '@/lib/community/read'
import { PromoTrack } from './PromoTrack'

type Viewer = { id: string } | null

async function call(path: string, method: string, body?: unknown): Promise<{ ok: boolean; status: number; data: any }> {
  try {
    const res = await fetch(withBase(path), { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
    return { ok: res.ok, status: res.status, data: await res.json().catch(() => ({})) }
  } catch {
    return { ok: false, status: 0, data: { error: '네트워크가 불안정해요. 잠시 뒤에 다시 해 주세요.' } }
  }
}

export function PostDetailClient({ post, comments, viewer, liked: initialLiked }: { post: PostDetail & { canSeeHidden?: boolean }; comments: CommentItem[]; viewer: Viewer; liked: boolean }) {
  const router = useRouter()
  const [liked, setLiked] = useState(initialLiked)
  const [likeCount, setLikeCount] = useState(post.likeCount)
  const [msg, setMsg] = useState('')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const mine = viewer?.id === post.authorId
  const loginHref = `/login?next=${encodeURIComponent(`/community/${post.id}`)}`

  // 화면이 열릴 때 조회 1회(서버가 같은 사람 1시간 1회로 거르고 묶어서 반영한다)
  useEffect(() => {
    fetch(withBase(`/api/community/posts/${post.id}/view`), { method: 'POST' }).catch(() => {})
  }, [post.id])

  const needLogin = () => { setMsg('로그인하면 쓸 수 있어요.'); return !viewer }

  const toggleLike = async () => {
    if (needLogin()) return
    const r = await call(`/api/community/posts/${post.id}/like`, 'POST')
    if (r.ok) { setLiked(r.data.liked); setLikeCount(r.data.likeCount); setMsg('') } else setMsg(r.data.error || '처리하지 못했어요.')
  }
  const report = async (path: string, label: string) => {
    if (needLogin()) return
    if (!window.confirm(`이 ${label}을 신고할까요?`)) return
    const r = await call(path, 'POST', {})
    setMsg(r.ok ? (r.data.already ? '이미 신고했어요.' : '신고를 접수했어요. 확인할게요.') : r.data.error || '신고하지 못했어요.')
    if (r.ok && r.data.hidden) router.refresh()
  }
  const removePost = async () => {
    if (!window.confirm('이 글을 삭제할까요?')) return
    const r = await call(`/api/community/posts/${post.id}`, 'DELETE')
    if (r.ok) router.push('/community'); else setMsg(r.data.error || '삭제하지 못했어요.')
  }
  const removeComment = async (id: string) => {
    if (!window.confirm('이 댓글을 삭제할까요?')) return
    const r = await call(`/api/community/comments/${id}`, 'DELETE')
    if (r.ok) router.refresh(); else setMsg(r.data.error || '삭제하지 못했어요.')
  }
  const submitComment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy || needLogin()) return
    setBusy(true)
    const r = await call(`/api/community/posts/${post.id}/comments`, 'POST', { body: text })
    setBusy(false)
    if (r.ok) { setText(''); setMsg(''); router.refresh() } else setMsg(r.data.error || '댓글을 쓰지 못했어요.')
  }

  const iconBtn = 'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-outline-variant/20 px-3 py-1.5 text-xs font-bold text-on-surface-variant transition-colors hover:border-primary/40 hover:text-on-surface'

  return (
    <article className="space-y-6">
      {post.canSeeHidden && <p className="rounded-lg border border-outline-variant/20 bg-surface-container-low px-4 py-2.5 text-xs text-on-surface-variant">신고가 쌓여 가려진 글이에요. 작성자와 관리자에게만 보여요.</p>}
      <header className="space-y-2 border-b border-outline-variant/15 pb-4">
        <div className="flex items-center gap-2">
          <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${post.category === 'notice' ? 'bg-primary/15 text-primary' : 'bg-surface-container-high text-on-surface-variant'}`}>{categoryLabel(post.category)}</span>
          {post.wantsFeedback && <span className="rounded-full border border-primary/40 px-2 py-0.5 text-[10px] font-bold text-primary">피드백 원해요</span>}
        </div>
        <h1 className="break-words text-xl font-black text-on-surface sm:text-2xl">{post.title}</h1>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-on-surface-variant">
          <span className="font-semibold text-on-surface">{post.author.name}</span>
          <span>{timeAgo(post.createdAt)}</span>
          <span className="inline-flex items-center gap-1"><Eye className="h-3 w-3" />{fmt(post.viewCount)}</span>
        </p>
      </header>

      {post.song && <PromoTrack song={post.song} artistName={post.author.name} />}
      {post.songGone && <p className="rounded-lg border border-outline-variant/15 bg-surface-container-low px-4 py-3 text-xs text-on-surface-variant">붙어 있던 곡이 지금은 공개가 아니에요.</p>}

      <p className="whitespace-pre-wrap break-words text-sm leading-7 text-on-surface">{post.body}</p>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={toggleLike} aria-pressed={liked} className={`${iconBtn} ${liked ? 'border-primary/50 text-primary' : ''}`}>
          <Heart className={`h-3.5 w-3.5 ${liked ? 'fill-current' : ''}`} />좋아요 {fmt(likeCount)}
        </button>
        {!mine && post.category !== 'notice' && <button type="button" onClick={() => report(`/api/community/posts/${post.id}/report`, '글')} className={iconBtn}><Flag className="h-3.5 w-3.5" />신고</button>}
        {mine && <Link href={`/community/write?edit=${post.id}`} className={iconBtn}><Pencil className="h-3.5 w-3.5" />수정</Link>}
        {mine && <button type="button" onClick={removePost} className={iconBtn}><Trash2 className="h-3.5 w-3.5" />삭제</button>}
        <Link href="/community" className={`${iconBtn} ml-auto`}>목록</Link>
      </div>
      {msg && <p role="status" className="text-xs font-semibold text-on-surface-variant">{msg}{!viewer && msg.includes('로그인') && <> <Link href={loginHref} className="text-primary underline">로그인하기</Link></>}</p>}

      <section aria-label="댓글" className="space-y-4 border-t border-outline-variant/15 pt-5">
        <h2 className="flex items-center gap-2 text-sm font-bold text-on-surface"><MessageSquare className="h-4 w-4" />댓글 {fmt(comments.length)}</h2>
        {comments.length === 0 && <p className="text-xs text-on-surface-variant">아직 댓글이 없어요. 첫 댓글을 남겨 보세요.</p>}
        <ul className="space-y-3">
          {comments.map((c) => (
            <li key={c.id} className="rounded-xl border border-outline-variant/10 bg-surface-container-low p-3.5">
              <div className="mb-1 flex items-center gap-2 text-xs">
                <span className="font-bold text-on-surface">{c.author.name}</span>
                <span className="text-on-surface-variant/60">{timeAgo(c.createdAt)}</span>
                <span className="ml-auto flex gap-3">
                  {viewer && viewer.id !== c.author.id && <button type="button" onClick={() => report(`/api/community/comments/${c.id}/report`, '댓글')} className="cursor-pointer text-on-surface-variant/60 hover:text-on-surface">신고</button>}
                  {viewer?.id === c.author.id && <button type="button" onClick={() => removeComment(c.id)} className="cursor-pointer text-on-surface-variant/60 hover:text-on-surface">삭제</button>}
                </span>
              </div>
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-on-surface-variant">{c.body}</p>
            </li>
          ))}
        </ul>
        <form onSubmit={submitComment} className="space-y-2">
          <label className="block">
            <span className="sr-only">댓글 쓰기</span>
            <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={LIMITS.commentMax} rows={3} required
              placeholder={viewer ? '댓글을 입력하세요' : '로그인하면 댓글을 쓸 수 있어요'} disabled={!viewer}
              className="w-full resize-y rounded-xl border border-outline-variant/20 bg-surface-container-lowest px-4 py-3 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary/60 focus:outline-none disabled:opacity-60" />
          </label>
          {viewer
            ? <button type="submit" disabled={busy || !text.trim()} className="cursor-pointer rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-on-primary hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">{busy ? '올리는 중…' : '댓글 올리기'}</button>
            : <Link href={loginHref} className="inline-block rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-on-primary hover:brightness-110">로그인하고 댓글 쓰기</Link>}
        </form>
      </section>
    </article>
  )
}
