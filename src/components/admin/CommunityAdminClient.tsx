'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { withBase } from '@/lib/basePath'

interface HiddenPost { id: string; title: string; category: string; hidden_reason: string | null; report_count: number; created_at: string }
interface HiddenComment { id: string; post_id: string; body: string; hidden_reason: string | null; report_count: number; created_at: string }

/** 커뮤니티 관리 — 소식 쓰기, 신고로 가려진 글·댓글 복구/삭제. 모든 요청은 서버가 관리자 2차 인증까지 확인한다. */
export function CommunityAdminClient() {
  const [posts, setPosts] = useState<HiddenPost[]>([])
  const [comments, setComments] = useState<HiddenComment[]>([])
  const [msg, setMsg] = useState('')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')

  const load = useCallback(async () => {
    const r = await fetch(withBase('/api/community/admin'))
    if (!r.ok) { setMsg(r.status === 403 ? '관리자 2차 인증을 마친 뒤에 쓸 수 있어요.' : '목록을 불러오지 못했어요.'); return }
    const d = await r.json()
    setPosts(d.posts ?? []); setComments(d.comments ?? [])
  }, [])
  useEffect(() => { load() }, [load])

  const act = async (action: 'restore' | 'delete', type: 'post' | 'comment', id: string) => {
    if (action === 'delete' && !window.confirm('삭제할까요?')) return
    const r = await fetch(withBase('/api/community/admin'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, type, id }) })
    setMsg(r.ok ? '처리했어요.' : '처리하지 못했어요.')
    if (r.ok) load()
  }
  const postNotice = async (e: React.FormEvent) => {
    e.preventDefault()
    const r = await fetch(withBase('/api/community/posts'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ category: 'notice', title, body }) })
    const d = await r.json().catch(() => ({}))
    setMsg(r.ok ? '소식을 올렸어요.' : d.error || '올리지 못했어요.')
    if (r.ok) { setTitle(''); setBody('') }
  }
  const btn = 'cursor-pointer rounded-lg border border-[#232323] px-3 py-1.5 text-xs font-bold text-slate-300 hover:border-primary/50 hover:text-white'
  const field = 'w-full rounded-xl border border-[#232323] bg-[#0d0d0d] px-4 py-2.5 text-sm text-[#e4e4e4] focus:border-primary/60 focus:outline-none'

  return (
    <div className="max-w-3xl space-y-8">
      <h1 className="text-xl font-black text-white">커뮤니티 관리</h1>
      {msg && <p role="status" className="text-xs font-semibold text-slate-300">{msg}</p>}

      <section className="space-y-3 rounded-xl border border-[#232323] bg-[#161616] p-5">
        <h2 className="text-sm font-bold text-white">소식 쓰기</h2>
        <form onSubmit={postNotice} className="space-y-3">
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} required placeholder="제목" className={field} />
          <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={5000} required rows={6} placeholder="내용" className={field} />
          <button type="submit" className="cursor-pointer rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-white hover:brightness-110">소식 올리기</button>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-bold text-white">가려진 글 {posts.length}</h2>
        {posts.length === 0 && <p className="text-xs text-slate-500">가려진 글이 없어요.</p>}
        {posts.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[#232323] bg-[#161616] p-3">
            <Link href={`/community/${p.id}`} className="min-w-0 flex-1 truncate text-sm font-semibold text-white hover:text-primary">{p.title}</Link>
            <span className="text-[11px] text-slate-500">{p.hidden_reason === 'admin' ? '관리자 숨김' : `신고 ${p.report_count}`}</span>
            <button className={btn} onClick={() => act('restore', 'post', p.id)}>복구</button>
            <button className={btn} onClick={() => act('delete', 'post', p.id)}>삭제</button>
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-bold text-white">가려진 댓글 {comments.length}</h2>
        {comments.length === 0 && <p className="text-xs text-slate-500">가려진 댓글이 없어요.</p>}
        {comments.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[#232323] bg-[#161616] p-3">
            <p className="min-w-0 flex-1 truncate text-sm text-slate-300">{c.body}</p>
            <span className="text-[11px] text-slate-500">신고 {c.report_count}</span>
            <button className={btn} onClick={() => act('restore', 'comment', c.id)}>복구</button>
            <button className={btn} onClick={() => act('delete', 'comment', c.id)}>삭제</button>
          </div>
        ))}
      </section>
    </div>
  )
}
