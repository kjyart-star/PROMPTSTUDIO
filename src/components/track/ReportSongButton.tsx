'use client'

import { useState } from 'react'
import { Flag } from 'lucide-react'
import { withBase } from '@/lib/basePath'

const REASONS: [string, string][] = [['copyright', '저작권 침해'], ['impersonation', '가수·목소리 사칭'], ['defamation', '명예훼손·사생활 침해'], ['abuse', '욕설·혐오'], ['adult', '성인 내용'], ['spam', '광고·도배'], ['category', '카테고리가 안 맞아요'], ['other', '기타']]

/** 곡 신고 — 로그인한 사용자만(서버가 확인). 신고가 쌓이면 올린 곡은 자동으로 숨는다. */
export function ReportSongButton({ songId }: { songId: string }) {
  const [open, setOpen] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const send = async (reason: string) => {
    try {
      const r = await fetch(withBase('/api/songs/report'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ songId, reason }) })
      const d = await r.json().catch(() => ({}))
      setMsg(r.ok ? '신고를 접수했어요. 확인해서 조치할게요.' : r.status === 401 ? '로그인하면 신고할 수 있어요.' : d.error || '신고하지 못했어요.')
      setOpen(false)
    } catch { setMsg('신고하지 못했어요. 잠시 뒤 다시 시도해 주세요.') }
  }
  return (
    <span className="relative inline-flex flex-col">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-outline-variant/20 bg-surface-container-lowest px-4 py-2.5 text-xs font-bold text-on-surface-variant transition-all hover:border-primary/40 active:scale-95">
        <Flag className="h-3.5 w-3.5" />신고
      </button>
      {open && (
        <div role="menu" className="absolute left-0 top-full z-20 mt-1 w-52 rounded-xl border border-outline-variant/20 bg-surface-container-lowest p-1 shadow-xl">
          {REASONS.map(([k, label]) => <button key={k} role="menuitem" type="button" onClick={() => send(k)} className="block w-full cursor-pointer rounded-lg px-3 py-2 text-left text-xs font-bold text-on-surface hover:bg-primary/10">{label}</button>)}
        </div>
      )}
      {msg && <span role="status" className="absolute left-0 top-full mt-1 whitespace-nowrap text-[11px] font-bold text-on-surface-variant">{msg}</span>}
    </span>
  )
}
