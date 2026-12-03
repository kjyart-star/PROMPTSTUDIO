'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Bell, Check } from 'lucide-react'
import { withBase } from '@/lib/basePath'

/** 「열리면 알려 주세요」 — 로그인 사용자 1클릭 기록(이미 신청했으면 표시만) */
export function WaitlistButton({ kind, loggedIn, label }: { kind: 'listener' | 'creator'; loggedIn: boolean; label: string }) {
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    if (!loggedIn) return
    fetch(withBase('/api/membership/waitlist')).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d?.kinds?.includes(kind)) setDone(true) }).catch(() => {})
  }, [kind, loggedIn])
  if (!loggedIn) return <Link href="/login" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#262626] text-xs font-black text-zinc-200 hover:text-white">로그인하고 신청하기</Link>
  if (done) return <span role="status" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-emerald-500/40 text-xs font-black text-emerald-400"><Check className="w-3.5 h-3.5" />신청했어요. 열리면 알려 드려요</span>
  return (
    <>
      <button type="button" disabled={busy} onClick={async () => {
        setBusy(true); setErr(null)
        try {
          const r = await fetch(withBase('/api/membership/waitlist'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind }) })
          if (!r.ok) throw new Error()
          setDone(true)
        } catch { setErr('신청하지 못했어요. 잠시 뒤 다시 시도해 주세요.') } finally { setBusy(false) }
      }} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-black text-xs font-black cursor-pointer disabled:opacity-50">
        <Bell className="w-3.5 h-3.5" />{label}
      </button>
      {err && <p role="alert" className="text-[11px] font-bold text-rose-400 mt-1">{err}</p>}
    </>
  )
}
