'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowRight, RefreshCw, Send } from 'lucide-react'
import { withBase } from '@/lib/basePath'
import { formatPriceCredits } from '@/lib/credits/format'
import {
  QUICK_REVISIONS, loadCompose, saveCompose,
  type ChatMsg, type ComposeDraft,
} from '@/lib/studio/composeChat'
import type { EasyDraft } from './EasyCreate'

const fieldClass = 'w-full bg-[#0a0a0a] border border-[#1f1f1f] rounded-lg px-3 py-2 text-[13px] text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-primary/60'

const GREETING: ChatMsg = {
  role: 'assistant',
  content: '어떤 노래를 만들고 싶으세요? 누구에게, 어떤 상황에서 들려줄 노래인지 편하게 말해 주세요. 가사와 스타일 초안을 바로 써 드릴게요.',
}

interface Props {
  userId: string
  /** 밀리크레딧. 모르면 null */
  turnPrice: number | null
  musicPrice: number | null
  onCreate: (draft: EasyDraft) => void
}

export default function ComposeChat({ userId, turnPrice, musicPrice, onCreate }: Props) {
  const [messages, setMessages] = useState<ChatMsg[]>([])
  const [draft, setDraft] = useState<ComposeDraft | null>(null)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)
  const inFlight = useRef(false)
  const logRef = useRef<HTMLDivElement>(null)

  // 이어하기 — 마운트 뒤에 브라우저 저장분을 읽는다(서버 렌더와 어긋나지 않게)
  useEffect(() => {
    const s = loadCompose(window.localStorage, userId)
    if (s) { setMessages(s.messages); setDraft(s.draft) }
    setReady(true)
  }, [userId])
  useEffect(() => {
    if (ready) saveCompose(window.localStorage, userId, { messages, draft })
  }, [ready, userId, messages, draft])
  useEffect(() => { const el = logRef.current; if (el) el.scrollTop = el.scrollHeight }, [messages, busy])

  const priceTag = typeof turnPrice === 'number' ? `✦${formatPriceCredits(turnPrice)}` : '유료'
  const priceTagMusic = typeof musicPrice === 'number' ? `✦${formatPriceCredits(musicPrice)}` : '유료'

  const send = async (text: string) => {
    const t = text.trim()
    if (!t || inFlight.current) return
    inFlight.current = true
    setError('')
    const next: ChatMsg[] = [...messages, { role: 'user', content: t }]
    setMessages(next)
    setInput('')
    setBusy(true)
    try {
      const res = await fetch(withBase('/api/studio/compose-chat'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: next, draft, requestId: crypto.randomUUID() }),
      })
      const d = await res.json().catch(() => ({}))
      if (res.ok && typeof d.reply === 'string') {
        setMessages([...next, { role: 'assistant', content: d.reply }])
        if (d.draft) setDraft(d.draft)
      } else {
        setMessages(messages) // 실패한 말은 거둔다 — 입력창에 되돌려 다시 보낼 수 있게
        setInput(t)
        setError(res.status === 401 ? '로그인이 필요해요.' : (d?.error || '답을 받지 못했어요. 잠시 후 다시 시도해 주세요.'))
      }
    } catch {
      setMessages(messages)
      setInput(t)
      setError('네트워크가 불안정해요. 잠시 후 다시 시도해 주세요.')
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  const reset = () => { setMessages([]); setDraft(null); setError(''); setInput('') }
  const edit = (key: keyof ComposeDraft, value: string) => setDraft((d) => (d ? { ...d, [key]: value } : d))
  const canCreate = !!draft && draft.title.trim() && draft.lyrics.trim().length >= 10 && draft.stylePrompt.trim()
  const shown = messages.length ? messages : [GREETING]

  return (
    <div className="space-y-4">
      <div className="cm-panel-console bg-[#111111] border border-[#1e1e1e] rounded-xl p-3 space-y-3">
        <div ref={logRef} role="log" aria-live="polite" aria-label="작곡 도우미 대화" className="max-h-[320px] overflow-y-auto overflow-x-hidden space-y-2 pr-1">
          {shown.map((m, i) => (
            <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <p className={`max-w-[85%] whitespace-pre-wrap break-words rounded-lg px-3 py-2 text-[13px] leading-relaxed ${m.role === 'user' ? 'bg-primary/15 text-zinc-100' : 'bg-[#1a1a1a] text-zinc-300'}`}>{m.content}</p>
            </div>
          ))}
          {busy && <p role="status" className="text-[12px] text-zinc-500">쓰는 중이에요…</p>}
        </div>

        {draft && (
          <div className="flex flex-wrap gap-1.5" aria-label="빠른 수정">
            {QUICK_REVISIONS.map((q) => (
              <button key={q} type="button" disabled={busy} onClick={() => send(q)} className="px-2.5 py-1 rounded-full border border-[#232323] bg-[#161616] text-[12px] text-zinc-400 hover:text-zinc-200 hover:border-zinc-600 cursor-pointer disabled:opacity-50">
                {q}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-end gap-2">
          <label htmlFor="compose-input" className="sr-only">도우미에게 보낼 말</label>
          <textarea
            id="compose-input"
            rows={2}
            maxLength={600}
            className={`${fieldClass} flex-1 min-w-0`}
            placeholder={draft ? '예) 후렴을 더 밝게 바꿔 줘' : '예) 졸업하는 친구에게 선물할 따뜻한 노래'}
            value={input}
            disabled={busy}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(input) } }}
          />
          <button type="button" disabled={busy || !input.trim()} onClick={() => send(input)} className="shrink-0 px-3 py-2 rounded-lg bg-primary text-black text-[13px] font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer inline-flex items-center gap-1.5">
            <Send className="w-3.5 h-3.5" />
            보내기 ({priceTag})
          </button>
        </div>
        {error && <p role="alert" className="text-[12px] text-red-400">{error}</p>}
        <p className="text-[12px] text-zinc-500">말을 보낼 때마다 크레딧이 들어요. 답을 받지 못하면 자동으로 돌려드려요. 대화는 이 브라우저에 저장돼 나중에 이어서 할 수 있어요.</p>
      </div>

      {draft && (
        <div className="cm-panel-console bg-[#111111] border border-[#1e1e1e] rounded-xl p-4 space-y-3">
          <p className="text-[13px] font-semibold text-zinc-200">지금까지의 초안 <span className="font-normal text-zinc-500">(직접 고쳐도 돼요)</span></p>
          <div className="space-y-1">
            <label htmlFor="compose-title" className="text-[13px] font-semibold text-zinc-200">제목</label>
            <input id="compose-title" className={fieldClass} maxLength={60} value={draft.title} onChange={(e) => edit('title', e.target.value)} />
          </div>
          <div className="space-y-1">
            <label htmlFor="compose-style" className="text-[13px] font-semibold text-zinc-200">스타일 <span className="font-normal text-zinc-500">(영어로 적혀요)</span></label>
            <textarea id="compose-style" rows={2} className={fieldClass} maxLength={500} value={draft.stylePrompt} onChange={(e) => edit('stylePrompt', e.target.value)} />
          </div>
          <div className="space-y-1">
            <label htmlFor="compose-lyrics" className="text-[13px] font-semibold text-zinc-200">가사</label>
            <textarea id="compose-lyrics" rows={12} className={`${fieldClass} font-mono leading-relaxed`} maxLength={3000} value={draft.lyrics} onChange={(e) => edit('lyrics', e.target.value)} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={reset} className="px-4 py-2 rounded-lg border border-[#232323] bg-[#161616] text-[13px] font-semibold text-zinc-300 hover:border-zinc-600 cursor-pointer inline-flex items-center gap-1.5">
              <RefreshCw className="w-3.5 h-3.5" />
              새로 시작하기
            </button>
            <button
              type="button"
              disabled={!canCreate || busy}
              onClick={() => draft && onCreate({ title: draft.title.trim(), style: draft.stylePrompt.trim(), lyrics: draft.lyrics.trim(), vocalGender: '' })}
              className="flex-1 min-w-[200px] px-4 py-2 rounded-lg bg-primary text-black text-[13px] font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer inline-flex items-center justify-center gap-1.5"
            >
              이 가사로 노래 만들기 ({priceTagMusic})
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[12px] text-zinc-500">확인한 뒤에만 노래를 만들어요. 노래를 만들지 못하면 사용한 크레딧은 자동으로 돌려드려요.</p>
        </div>
      )}
      {!draft && messages.length > 0 && (
        <button type="button" onClick={reset} className="text-[12px] font-semibold text-zinc-500 hover:text-zinc-300 underline underline-offset-2 cursor-pointer">대화 지우고 새로 시작</button>
      )}
    </div>
  )
}
