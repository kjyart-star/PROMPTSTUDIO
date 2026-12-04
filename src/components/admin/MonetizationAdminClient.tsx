'use client'

/** 관리자 「수익 운영」 — 심사 보류 목록(통과·반려), 신고, 정산 회차, 설정값. 모든 쓰기는 서버가 관리자 권한을 다시 확인한다. */
import { useCallback, useEffect, useState } from 'react'
import { withBase } from '@/lib/basePath'

type Held = { id: string; user_id: string; title: string; created_at: string; reasons: { code: string; message: string }[]; ai_tools: string[]; appeal_note: string | null; audio: string | null }
type Reported = { song_id: string; title: string; count: number; reasons: Record<string, number>; last: string; is_published: boolean; review: string | null }
type Log = { id: number; user_id: string; title: string; verdict: string; reasons: { message: string }[]; appealed: boolean; created_at: string }
type Run = { id: number; month: string; pool_krw: number | null; rate: number | null; total_valid: number; mode: string; anomalies: { code: string; creator_id: string; detail: string }[]; created_at: string }
type Settings = { eventActive: boolean; eventEndsOn: string | null; prices: { listenerSupport: number | null; creatorPlus: number | null }; settlement: { revenueShareRate: number | null; monthlyPoolKrw: number | null; carryoverMinKrw: number | null }; settlementFilter?: { loggedInOnly: boolean; excludeAdmin: boolean; uploadOnly: boolean } }

const card = 'rounded-2xl border border-[#232323] bg-[#161616] p-5'
const input = 'rounded-lg border border-[#262626] bg-[#0f0f0f] px-3 py-2 text-sm text-white w-full'
const TABS = [['held', '심사 보류'], ['reports', '신고'], ['runs', '정산 회차'], ['settings', '설정값'], ['rights', '권리 통지'], ['cleanup', '정리 대기'], ['log', '심사 기록']] as const
const RIGHTS_STATUS: Record<string, string> = { received: '접수(곡 못 찾음)', hidden: '숨김', counter: '재개 요구', suit: '소송 제기 통지', restored: '복원됨', confirmed: '침해 확인', closed: '종결' }
const MODE: Record<string, string> = { ratio_only: '비율만(풀 미정)', event_record: '이벤트 기록만', mock_pay: '모의 지급' }
const VERDICT: Record<string, string> = { pass: '통과', reject: '반려', hold: '보류', hidden: '신고 숨김', appeal: '이의 제기', admin_approve: '관리자 통과', admin_reject: '관리자 반려', restore: '복구' }

async function api(path: string, init?: RequestInit) {
  const r = await fetch(withBase(path), { cache: 'no-store', ...init })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error || `오류 ${r.status}`)
  return d
}

export function MonetizationAdminClient() {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('held')
  const [ov, setOv] = useState<{ held: Held[]; reported: Reported[]; log: Log[] } | null>(null)
  const [runs, setRuns] = useState<Run[]>([])
  const [settings, setSettings] = useState<Settings | null>(null)
  const [rights, setRights] = useState<{ id: number; song_id: string | null; song_title: string | null; kind: string; claimant_name: string; claimant_contact: string; target_url: string; basis: string; description: string; status: string; counter_text: string | null; restore_on: string | null; created_at: string }[]>([])
  const [fins, setFins] = useState<{ month: string; run_id: number }[]>([])
  const [holds, setHolds] = useState<{ id: number; month: string; creator_id: string; codes: string[]; status: string; appeal_text: string | null; appeal_due: string | null }[]>([])
  const [clean, setClean] = useState<{ keepDays: number; count: number; totalBytes: number; items: { id: number; title: string; size: number; created_at: string }[] } | null>(null)
  const [month, setMonth] = useState(() => new Date(Date.now() + 9 * 3600_000 - 20 * 86400_000).toISOString().slice(0, 7))
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const [o, r, s, c, rt] = await Promise.all([api('/api/admin/monetization/overview'), api('/api/admin/monetization/settlement'), api('/api/admin/monetization/settings'), api('/api/admin/monetization/cleanup'), api('/api/admin/monetization/rights')])
      setRights(rt.notices ?? []); setOv(o); setRuns(r.runs ?? []); setFins(r.finalizations ?? []); setHolds(r.holds ?? []); setSettings(s); setClean(c)
    } catch (e: any) { setMsg(e.message) }
  }, [])
  useEffect(() => { load() }, [load])

  const act = async (fn: () => Promise<any>, ok: string) => {
    setBusy(true); setMsg(null)
    try { await fn(); setMsg(ok); await load() } catch (e: any) { setMsg(e.message) } finally { setBusy(false) }
  }
  const decide = (songId: string, action: 'approve' | 'reject') => {
    const note = action === 'reject' ? window.prompt('반려 사유(사용자에게 보여요).') : ''
    if (action === 'reject' && note === null) return
    return act(() => api('/api/admin/monetization/review', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ songId, action, note }) }), action === 'approve' ? '통과 처리했어요.' : '반려 처리했어요.')
  }

  const num = (v: string): number | null => (v.trim() === '' ? null : Number(v))
  const saveSettings = (s: Settings) => act(() => api('/api/admin/monetization/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(s) }), '설정을 저장했어요.')

  return (
    <div className="p-6 space-y-5 max-w-5xl">
      <div><h1 className="text-xl font-black text-white">수익 운영</h1><p className="text-xs text-zinc-400 mt-1">업로드 심사·신고·정산 회차·설정값. 정산은 모의 실행이며 돈은 움직이지 않아요.</p></div>
      <div className="flex flex-wrap gap-2" role="tablist">{TABS.map(([id, label]) => (
        <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${tab === id ? 'bg-primary/15 border-primary text-primary' : 'border-[#262626] text-zinc-400 hover:text-white'}`}>
          {label}{id === 'held' && ov ? ` ${ov.held.length}` : ''}{id === 'reports' && ov ? ` ${ov.reported.length}` : ''}
        </button>))}</div>
      {msg && <p role="status" className="text-xs font-bold text-zinc-200 rounded-lg border border-[#262626] px-3 py-2">{msg}</p>}

      {tab === 'held' && (
        <div className="space-y-3">{ov?.held.length === 0 && <p className="text-xs text-zinc-500">보류 중인 곡이 없어요.</p>}
          {ov?.held.map((h) => (
            <div key={h.id} className={`${card} space-y-2`}>
              <p className="text-sm font-black text-white">{h.title} <span className="text-[11px] text-zinc-500 font-normal">· 올린 사람 {h.user_id.slice(0, 8)} · {h.created_at.slice(0, 16).replace('T', ' ')}</span></p>
              <ul className="text-xs text-amber-300 list-disc pl-5">{h.reasons.map((r, i) => <li key={i}>{r.message}</li>)}</ul>
              {h.appeal_note && <p className="text-xs text-zinc-300">이의 제기: {h.appeal_note}</p>}
              {h.ai_tools.length > 0 && <p className="text-[11px] text-zinc-500">AI 도구: {h.ai_tools.join(', ')}</p>}
              {h.audio && <audio src={h.audio} controls className="w-full" />}
              <div className="flex gap-2"><button disabled={busy} onClick={() => decide(h.id, 'approve')} className="px-3 py-1.5 rounded-lg bg-primary text-black text-xs font-black cursor-pointer disabled:opacity-40">통과</button><button disabled={busy} onClick={() => decide(h.id, 'reject')} className="px-3 py-1.5 rounded-lg border border-rose-500/50 text-rose-400 text-xs font-black cursor-pointer disabled:opacity-40">반려</button></div>
            </div>))}</div>)}

      {tab === 'reports' && (
        <div className={card}>{ov?.reported.length === 0 ? <p className="text-xs text-zinc-500">신고된 곡이 없어요.</p> : (
          <table className="w-full text-xs"><thead><tr className="text-zinc-500 text-left"><th className="py-1">곡</th><th>신고 수</th><th>사유</th><th>상태</th></tr></thead>
            <tbody>{ov?.reported.map((r) => <tr key={r.song_id} className="border-t border-[#232323] text-zinc-200"><td className="py-2">{r.title}</td><td>{r.count}</td><td>{Object.entries(r.reasons).map(([k, v]) => `${k} ${v}`).join(', ')}</td><td>{r.review === 'hidden' ? '숨김' : r.is_published ? '공개' : '비공개'}</td></tr>)}</tbody></table>)}</div>)}

      {tab === 'runs' && (
        <div className="space-y-4">
          <div className={`${card} flex flex-wrap items-end gap-3`}>
            <div><label className="block text-[11px] font-bold text-zinc-400 mb-1" htmlFor="run-month">정산 월</label><input id="run-month" type="month" className={input} value={month} onChange={(e) => setMonth(e.target.value)} /></div>
            <button disabled={busy} onClick={() => act(() => api('/api/admin/monetization/settlement', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ month }) }), '새 회차로 계산했어요. (원장은 고칠 수 없고, 다시 계산하면 또 새 회차가 생겨요)')} className="px-4 py-2 rounded-lg bg-primary text-black text-xs font-black cursor-pointer disabled:opacity-40">모의 정산 계산</button>
            <p className="text-[11px] text-zinc-500 basis-full">이벤트 기간이거나 정산 풀·배분율이 비어 있으면 금액 0, 비율만 기록돼요. 지급 실행은 연결되어 있지 않아요(지급 대기까지만).</p>
          </div>
          {holds.length > 0 && (
            <div className={`${card} space-y-2`}>
              <p className="text-sm font-black text-white">이상치 보류 · 소명 대기열 {holds.length}</p>
              {holds.map((h) => (
                <div key={h.id} className="border-t border-[#232323] pt-2 text-xs text-zinc-200 space-y-1">
                  <p>{h.month.slice(0, 7)} · 창작자 {h.creator_id.slice(0, 8)} · [{h.codes.join(', ')}] · {h.status === 'appealed' ? '소명 접수' : h.status === 'kept' ? '유지됨' : `소명 대기${h.appeal_due ? `(~${h.appeal_due.slice(0, 10)})` : ''}`}</p>
                  {h.appeal_text && <p className="text-amber-300">소명: {h.appeal_text}</p>}
                  {h.status !== 'kept' && <div className="flex gap-2">
                    {(['release', 'keep'] as const).map((d) => <button key={d} disabled={busy} onClick={() => { const note = window.prompt(d === 'release' ? '보류 해제 — 메모(선택)' : '보류 유지 — 사유(창작자에게 보여요)'); if (note === null) return; act(() => api('/api/admin/monetization/settlement', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'resolve_hold', holdId: h.id, decision: d, note }) }), d === 'release' ? '보류를 풀었어요.' : '보류를 유지로 정했어요.') }} className={`px-3 py-1.5 rounded-lg text-xs font-black cursor-pointer disabled:opacity-40 ${d === 'release' ? 'bg-primary text-black' : 'border border-rose-500/50 text-rose-400'}`}>{d === 'release' ? '해제' : '유지'}</button>)}
                  </div>}
                </div>))}
            </div>)}
          {runs.map((r) => (
            <div key={r.id} className={`${card} space-y-1.5`}>
              <p className="text-sm font-black text-white">회차 #{r.id} · {r.month.slice(0, 7)} · {MODE[r.mode] ?? r.mode}{fins.some((f) => f.run_id === r.id) && <span className="ml-2 text-[11px] text-emerald-400 font-bold">확정</span>}
                {!fins.some((f) => f.month === r.month) && <button disabled={busy} onClick={() => { if (window.confirm(`${r.month.slice(0, 7)} 정산을 회차 #${r.id} 로 확정할까요? 한 번 확정하면 되돌릴 수 없고, 이후 재계산은 다음 달 조정 줄로만 반영돼요.`)) act(() => api('/api/admin/monetization/settlement', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'finalize', runId: r.id }) }), '확정했어요.') }} className="ml-3 px-2.5 py-1 rounded-lg border border-[#262626] text-[11px] font-bold text-zinc-200 cursor-pointer disabled:opacity-40">이 회차로 확정</button>}</p>
              <p className="text-xs text-zinc-400">전체 유효 재생 {r.total_valid.toLocaleString('ko-KR')}회 · 풀 {r.pool_krw === null ? '미정' : `${r.pool_krw.toLocaleString('ko-KR')}원`} · 창작자 몫 {r.rate === null ? '미정' : `${Math.round(r.rate * 100)}%`} · {r.created_at.slice(0, 16).replace('T', ' ')}</p>
              {r.anomalies.length > 0 ? <ul className="text-xs text-amber-300 list-disc pl-5">{r.anomalies.map((a, i) => <li key={i}>[{a.code}] {a.creator_id.slice(0, 8)} — {a.detail}</li>)}</ul> : <p className="text-[11px] text-emerald-400">이상치 없음</p>}
            </div>))}
          {runs.length === 0 && <p className="text-xs text-zinc-500">아직 정산 회차가 없어요.</p>}
        </div>)}

      {tab === 'settings' && settings && <SettingsForm s={settings} busy={busy} onSave={saveSettings} num={num} />}

      {tab === 'rights' && (
        <div className="space-y-3">{rights.length === 0 && <p className="text-xs text-zinc-500">접수된 권리자 통지가 없어요.</p>}
          {rights.map((n) => {
            const done = ['restored', 'closed', 'confirmed'].includes(n.status)
            const decide = (action: string, label: string) => { const note = window.prompt(`${label} — 메모(선택)`); if (note === null) return; act(() => api('/api/admin/monetization/rights', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ noticeId: n.id, action, note }) }), `${label} 처리했어요.`) }
            return (
              <div key={n.id} className={`${card} space-y-1.5`}>
                <p className="text-sm font-black text-white">#{n.id} {n.song_title ?? '(곡 없음)'} <span className="text-[11px] font-normal text-zinc-500">· {RIGHTS_STATUS[n.status] ?? n.status} · {n.created_at.slice(0, 16).replace('T', ' ')}</span></p>
                <p className="text-xs text-zinc-300">권리자 {n.claimant_name} ({n.claimant_contact}) · {n.kind === 'privacy' ? '명예훼손·사생활' : '저작권'}</p>
                <p className="text-xs text-zinc-400">근거: {n.basis}</p><p className="text-xs text-zinc-400">설명: {n.description}</p>
                {n.counter_text && <p className="text-xs text-amber-300">올린 사람의 재개 요구({n.restore_on} 자동 재개 예정): {n.counter_text}</p>}
                {!done && <div className="flex flex-wrap gap-2 pt-1">
                  {n.status === 'counter' && <button disabled={busy} onClick={() => decide('suit', '소송 제기 통지 확인(자동 재개 중단)')} className="px-3 py-1.5 rounded-lg border border-[#262626] text-xs font-bold text-zinc-200 cursor-pointer disabled:opacity-40">권리자 소송 제기 통지</button>}
                  <button disabled={busy} onClick={() => decide('confirm', '침해 확인(올린 사람에게 제재 기록)')} className="px-3 py-1.5 rounded-lg border border-rose-500/50 text-rose-400 text-xs font-black cursor-pointer disabled:opacity-40">침해 확인</button>
                  <button disabled={busy} onClick={() => decide('restore', '복원(곡 다시 공개)')} className="px-3 py-1.5 rounded-lg bg-primary text-black text-xs font-black cursor-pointer disabled:opacity-40">복원</button>
                  <button disabled={busy} onClick={() => decide('close', '통지 종결(철회·잘못된 통지, 곡 복원)')} className="px-3 py-1.5 rounded-lg border border-[#262626] text-xs font-bold text-zinc-200 cursor-pointer disabled:opacity-40">종결</button>
                </div>}
              </div>)
          })}</div>)}

      {tab === 'cleanup' && (
        <div className={`${card} space-y-3`}>
          <p className="text-xs text-zinc-400">반려된 파일은 {clean?.keepDays ?? 30}일 동안 따로 보관해요(이의 제기용). 기간이 지난 파일만 여기에 올라오고, 파일은 아래 버튼을 눌러야만 지워져요.</p>
          <p className="text-sm font-black text-white">{clean?.count ?? 0}개 · {((clean?.totalBytes ?? 0) / 1024 / 1024).toFixed(1)}MB</p>
          {clean?.items.length === 0 && <p className="text-xs text-zinc-500">정리할 파일이 없어요.</p>}
          <ul className="space-y-2">{clean?.items.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-3 text-xs text-zinc-200 border-t border-[#232323] pt-2">
              <span>{i.title} · {(i.size / 1024 / 1024).toFixed(1)}MB · {i.created_at.slice(0, 10)}</span>
              <button disabled={busy} onClick={() => { if (window.confirm('이 반려 파일을 지울까요? 되돌릴 수 없어요.')) act(() => api('/api/admin/monetization/cleanup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reviewId: i.id }) }), '파일을 정리했어요.') }} className="px-3 py-1.5 rounded-lg border border-rose-500/50 text-rose-400 font-black cursor-pointer disabled:opacity-40">지우기</button>
            </li>))}</ul>
        </div>)}

      {tab === 'log' && (
        <div className={card}><table className="w-full text-xs"><thead><tr className="text-zinc-500 text-left"><th className="py-1">시각</th><th>곡</th><th>판정</th><th>사유</th></tr></thead>
          <tbody>{ov?.log.map((l) => <tr key={l.id} className="border-t border-[#232323] text-zinc-200 align-top"><td className="py-2 pr-2 whitespace-nowrap">{l.created_at.slice(5, 16).replace('T', ' ')}</td><td className="pr-2">{l.title}</td><td className="pr-2">{VERDICT[l.verdict] ?? l.verdict}{l.appealed ? ' (이의)' : ''}</td><td>{l.reasons.map((r) => r.message).join(' / ')}</td></tr>)}</tbody></table></div>)}
    </div>
  )
}

function SettingsForm({ s, busy, onSave, num }: { s: Settings; busy: boolean; onSave: (s: Settings) => void; num: (v: string) => number | null }) {
  const [f, setF] = useState({
    eventActive: s.eventActive, eventEndsOn: s.eventEndsOn ?? '',
    listenerSupport: s.prices.listenerSupport?.toString() ?? '', creatorPlus: s.prices.creatorPlus?.toString() ?? '',
    rate: s.settlement.revenueShareRate?.toString() ?? '', pool: s.settlement.monthlyPoolKrw?.toString() ?? '', carry: s.settlement.carryoverMinKrw?.toString() ?? '',
  })
  const [flt, setFlt] = useState(s.settlementFilter ?? { loggedInOnly: true, excludeAdmin: true, uploadOnly: true })
  const field = (label: string, k: keyof typeof f, hint: string) => (
    <div><label className="block text-[11px] font-bold text-zinc-400 mb-1" htmlFor={`set-${k}`}>{label}</label><input id={`set-${k}`} className={input} value={String(f[k])} onChange={(e) => setF({ ...f, [k]: e.target.value })} /><p className="text-[10px] text-zinc-600 mt-0.5">{hint}</p></div>
  )
  return (
    <div className={`${card} space-y-4`}>
      <label className="flex items-center gap-2 text-sm font-bold text-white cursor-pointer"><input type="checkbox" checked={f.eventActive} onChange={(e) => setF({ ...f, eventActive: e.target.checked })} />오픈 기념 무료 이벤트 켜짐</label>
      <div className="grid sm:grid-cols-2 gap-4">
        {field('이벤트 종료일 (YYYY-MM-DD)', 'eventEndsOn', '비우면 「이벤트 기간 동안」으로만 표시')}
        {field('리스너 멤버십 월 가격(원)', 'listenerSupport', '비우면 「준비 중」')}
        {field('크리에이터 상위 요금제 월 가격(원)', 'creatorPlus', '비우면 「준비 중」')}
        {field('창작자 몫 비율 (0~1, 예: 0.7)', 'rate', '비우면 「오픈 때 공개」·정산은 비율만')}
        {field('이번 달 정산 풀 — 멤버십 순매출(원)', 'pool', '비우면 금액 없이 비율만 기록')}
        {field('이월 기준 금액(원)', 'carry', '이 금액 미만이면 다음 달로 이월')}
      </div>
      <fieldset className="space-y-1.5"><legend className="text-[11px] font-bold text-zinc-400 mb-1">정산 대상 필터</legend>
        {([['loggedInOnly', '로그인한 계정의 재생만 센다 (비로그인은 재생 수 표시에만)'], ['excludeAdmin', '운영자(관리자) 계정의 곡은 제외'], ['uploadOnly', '올리기 곡만 (스튜디오 생성곡은 제외)']] as const).map(([k, label]) => (
          <label key={k} className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer"><input type="checkbox" checked={flt[k]} onChange={(e) => setFlt({ ...flt, [k]: e.target.checked })} />{label}</label>))}
      </fieldset>
      <button disabled={busy} onClick={() => onSave({ settlementFilter: flt, eventActive: f.eventActive, eventEndsOn: f.eventEndsOn.trim() || null, prices: { listenerSupport: num(f.listenerSupport), creatorPlus: num(f.creatorPlus) }, settlement: { revenueShareRate: num(f.rate), monthlyPoolKrw: num(f.pool), carryoverMinKrw: num(f.carry) } })} className="px-4 py-2 rounded-lg bg-primary text-black text-xs font-black cursor-pointer disabled:opacity-40">저장</button>
    </div>
  )
}
