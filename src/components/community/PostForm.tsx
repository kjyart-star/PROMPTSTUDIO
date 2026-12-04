'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Music, Check } from 'lucide-react'
import { withBase } from '@/lib/basePath'
import { CATEGORIES, LIMITS, RULES } from '@/lib/community/constants'

interface Initial { id: string; category: string; title: string; body: string; wantsFeedback: boolean; songTitle?: string | null }
interface Song { id: string; title: string; coverUrl: string | null }

const writable = CATEGORIES.filter((c) => c.writable)

/** 글쓰기·수정 폼. 규칙 검사는 서버가 하고, 여기서는 사유를 그대로 보여 준다. */
export function PostForm({ initial, defaultCategory = 'free' }: { initial?: Initial; defaultCategory?: string }) {
  const router = useRouter()
  const editing = !!initial
  const [category, setCategory] = useState(initial?.category ?? defaultCategory)
  const [title, setTitle] = useState(initial?.title ?? '')
  const [body, setBody] = useState(initial?.body ?? '')
  const [wantsFeedback, setWantsFeedback] = useState(initial?.wantsFeedback ?? false)
  const [songId, setSongId] = useState('')
  const [songs, setSongs] = useState<Song[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (editing || category !== 'promo' || songs) return
    let alive = true
    fetch(withBase('/api/community/my-songs'))
      .then((r) => (r.ok ? r.json() : { songs: [] }))
      .then((d) => { if (alive) setSongs(d.songs ?? []) })
      .catch(() => { if (alive) setSongs([]) })
    return () => { alive = false }
  }, [category, editing, songs])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    setError('')
    if (category === 'promo' && !editing && !songId) { setError('홍보할 내 곡을 골라 주세요.'); return }
    setBusy(true)
    try {
      const res = await fetch(withBase(editing ? `/api/community/posts/${initial!.id}` : '/api/community/posts'), {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, title, body, songId: category === 'promo' ? songId : undefined, wantsFeedback }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setError(data.error || '글을 저장하지 못했어요.'); return }
      router.push(`/community/${editing ? initial!.id : data.id}`)
    } catch {
      setError('네트워크가 불안정해요. 잠시 뒤에 다시 해 주세요.')
    } finally {
      setBusy(false)
    }
  }

  const field = 'w-full rounded-xl border border-outline-variant/20 bg-surface-container-lowest px-4 py-3 text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary/60 focus:outline-none'

  return (
    <form onSubmit={submit} className="space-y-5">
      {!editing && (
        <fieldset>
          <legend className="mb-2 text-xs font-bold text-on-surface-variant">말머리</legend>
          <div className="flex flex-wrap gap-2">
            {writable.map((c) => (
              <button key={c.id} type="button" onClick={() => setCategory(c.id)} aria-pressed={category === c.id}
                className={`cursor-pointer rounded-full border px-4 py-2 text-xs font-bold transition-colors ${category === c.id ? 'border-primary bg-primary text-on-primary' : 'border-outline-variant/20 bg-surface-container-low text-on-surface-variant hover:border-primary/40'}`}>
                {c.label}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {category === 'promo' && (
        <fieldset className="rounded-xl border border-outline-variant/15 bg-surface-container-low p-4">
          <legend className="px-1 text-xs font-bold text-on-surface-variant">홍보할 내 곡</legend>
          {editing ? (
            <p className="text-sm text-on-surface">{initial?.songTitle || '붙인 곡'} <span className="text-xs text-on-surface-variant">(곡은 바꿀 수 없어요)</span></p>
          ) : songs === null ? (
            <p className="text-xs text-on-surface-variant">내 곡을 불러오는 중이에요…</p>
          ) : songs.length === 0 ? (
            <p className="text-xs leading-relaxed text-on-surface-variant">공개된 내 곡이 없어요. 내 채널의 음원 관리에서 곡을 공개로 바꾸면 여기서 고를 수 있어요.</p>
          ) : (
            <ul className="grid max-h-64 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
              {songs.map((s) => (
                <li key={s.id}>
                  <button type="button" onClick={() => setSongId(s.id)} aria-pressed={songId === s.id}
                    className={`flex w-full cursor-pointer items-center gap-3 rounded-lg border p-2 text-left transition-colors ${songId === s.id ? 'border-primary bg-primary/10' : 'border-outline-variant/15 hover:border-primary/40'}`}>
                    {s.coverUrl ? <img src={s.coverUrl} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover" /> : <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-surface-container-high"><Music className="h-4 w-4 text-on-surface-variant/50" /></span>}
                    <span className="min-w-0 flex-1 truncate text-xs font-semibold text-on-surface">{s.title}</span>
                    {songId === s.id && <Check className="h-4 w-4 shrink-0 text-primary" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs font-semibold text-on-surface">
            <input type="checkbox" checked={wantsFeedback} onChange={(e) => setWantsFeedback(e.target.checked)} className="h-4 w-4 accent-[var(--color-primary)]" />
            피드백 원해요
          </label>
          <p className="mt-2 text-[11px] text-on-surface-variant/70">「내 곡 들어봐요」는 계정당 24시간에 1번, 같은 곡은 7일에 1번까지 올릴 수 있어요.</p>
        </fieldset>
      )}

      <label className="block">
        <span className="mb-1.5 block text-xs font-bold text-on-surface-variant">제목</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={LIMITS.titleMax} required placeholder="제목을 입력하세요" className={field} />
      </label>
      <label className="block">
        <span className="mb-1.5 flex justify-between text-xs font-bold text-on-surface-variant"><span>내용</span><span className="font-normal text-on-surface-variant/60">{body.length}/{LIMITS.bodyMax}</span></span>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={LIMITS.bodyMax} required rows={12} placeholder="내용을 입력하세요 (글자만 쓸 수 있어요)" className={`${field} resize-y leading-relaxed`} />
      </label>

      <ul className="list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-on-surface-variant/70">
        {RULES.slice(1, 4).map((r) => <li key={r}>{r}</li>)}
      </ul>

      {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs font-semibold text-red-300">{error}</p>}

      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="cursor-pointer rounded-xl bg-primary px-6 py-3 text-sm font-bold text-on-primary transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">{busy ? '저장 중…' : editing ? '수정하기' : '올리기'}</button>
        <button type="button" onClick={() => router.back()} className="cursor-pointer rounded-xl border border-outline-variant/20 px-5 py-3 text-sm font-bold text-on-surface-variant hover:text-on-surface">취소</button>
      </div>
    </form>
  )
}
