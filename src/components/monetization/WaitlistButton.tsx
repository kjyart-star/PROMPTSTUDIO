'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Bell, Check } from 'lucide-react'
import { withBase } from '@/lib/basePath'

/** 「열리면 알려 주세요」 — 로그인 사용자 1클릭 기록(이미 신청했으면 표시만) */
export function WaitlistButton({ kind, loggedIn, label, featured = false }: { kind: 'listener' | 'creator'; loggedIn: boolean; label: string; featured?: boolean }) {
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    if (!loggedIn) return
    fetch(withBase('/api/membership/waitlist')).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d?.kinds?.includes(kind)) setDone(true) }).catch(() => {})
  }, [kind, loggedIn])
  if (!loggedIn) return <Link href="/login" className="inline-flex items-center justify-center gap-2 min-h-11 px-5 rounded-md border border-white/20 text-sm font-black text-zinc-100 hover:border-primary hover:text-white focus-visible:outline-2 focus-visible:outline-primary">로그인하고 신청하기</Link>
  if (done) return <span role="status" className="inline-flex items-center justify-center gap-2 min-h-11 px-5 rounded-md border border-emerald-500/40 text-sm font-black text-emerald-400"><Check className="w-4 h-4" />신청했어요. 열리면 알려 드려요</span>
  return (
    <>
      <button type="button" disabled={busy} onClick={async () => {
        setBusy(true); setErr(null)
        try {
          const r = await fetch(withBase('/api/membership/waitlist'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind }) })
          if (!r.ok) throw new Error()
          setDone(true)
        } catch { setErr('신청하지 못했어요. 잠시 뒤 다시 시도해 주세요.') } finally { setBusy(false) }
      }} className={`inline-flex items-center justify-center gap-2 min-h-11 px-5 rounded-md text-sm font-black text-[#0d0d0d] cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${featured ? 'bg-[image:var(--cm-brand-gradient)]' : 'bg-primary'}`}>
        <Bell className="w-4 h-4" />{label}
      </button>
      {err && <p role="alert" className="text-xs font-bold text-rose-400 mt-2">{err}</p>}
    </>
  )
}
