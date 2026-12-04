'use client'

import { useState } from 'react'
import { withBase } from '@/lib/basePath'

const input = 'w-full rounded-xl border border-[#262626] bg-[#0f0f0f] px-3 py-2 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-primary'
const label = 'block text-xs font-bold text-zinc-300 mb-1'

/** 권리자 통지 양식 — 로그인 없이 낼 수 있다. 서버가 모든 칸을 다시 확인한다. */
export function RightsNoticeForm() {
  const [f, setF] = useState({ kind: 'copyright', claimantName: '', claimantContact: '', targetUrl: '', basis: '', description: '', declaration: false })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const set = (k: keyof typeof f, v: string | boolean) => setF((p) => ({ ...p, [k]: v }))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setMsg(null)
    try {
      const r = await fetch(withBase('/api/rights/notice'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) })
      const d = await r.json().catch(() => ({}))
      setMsg(r.ok ? { ok: true, text: `접수했어요. 접수번호는 ${d.receipt} 예요. 해당 곡은 비공개로 바뀌고, 올린 분께 알려요.` } : { ok: false, text: d.error || '접수하지 못했어요.' })
    } catch { setMsg({ ok: false, text: '접수하지 못했어요. 잠시 뒤 다시 시도해 주세요.' }) } finally { setBusy(false) }
  }

  return (
    <form onSubmit={submit} className="rounded-2xl border border-[#262626] bg-[#161616] p-5 space-y-4" aria-label="권리 침해 신고 양식">
      <fieldset className="flex flex-wrap gap-4 text-xs text-zinc-200">
        <legend className={label}>신고 종류</legend>
        <label className="flex items-center gap-2 cursor-pointer"><input type="radio" name="kind" checked={f.kind === 'copyright'} onChange={() => set('kind', 'copyright')} />저작권·저작인접권 침해</label>
        <label className="flex items-center gap-2 cursor-pointer"><input type="radio" name="kind" checked={f.kind === 'privacy'} onChange={() => set('kind', 'privacy')} />명예훼손·사생활 침해</label>
      </fieldset>
      <div><label className={label} htmlFor="rn-name">권리자(또는 대리인) 이름</label><input id="rn-name" className={input} value={f.claimantName} onChange={(e) => set('claimantName', e.target.value)} maxLength={100} /></div>
      <div><label className={label} htmlFor="rn-contact">연락처 (이메일 또는 전화번호)</label><input id="rn-contact" className={input} value={f.claimantContact} onChange={(e) => set('claimantContact', e.target.value)} maxLength={200} /></div>
      <div><label className={label} htmlFor="rn-url">침해가 의심되는 곡 주소</label><input id="rn-url" className={input} placeholder="곡 페이지의 주소를 붙여 넣어 주세요" value={f.targetUrl} onChange={(e) => set('targetUrl', e.target.value)} maxLength={500} /></div>
      <div><label className={label} htmlFor="rn-basis">권리를 가지고 있다는 근거</label><textarea id="rn-basis" className={input} rows={3} value={f.basis} onChange={(e) => set('basis', e.target.value)} maxLength={1000} /></div>
      <div><label className={label} htmlFor="rn-desc">어떤 점이 침해인지</label><textarea id="rn-desc" className={input} rows={4} value={f.description} onChange={(e) => set('description', e.target.value)} maxLength={3000} /></div>
      <label className="flex items-start gap-2 text-xs text-zinc-200 cursor-pointer"><input type="checkbox" className="mt-0.5" checked={f.declaration} onChange={(e) => set('declaration', e.target.checked)} />위 내용이 사실이며, 사실과 다르면 그에 따른 책임을 지겠습니다.</label>
      <button type="submit" disabled={busy} className="px-5 py-2.5 rounded-xl bg-primary text-black text-sm font-black cursor-pointer disabled:opacity-40">{busy ? '접수하는 중' : '신고 접수'}</button>
      {msg && <p role="status" className={`text-xs font-bold ${msg.ok ? 'text-emerald-400' : 'text-rose-400'}`}>{msg.text}</p>}
    </form>
  )
}
