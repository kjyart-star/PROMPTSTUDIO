'use client'

/**
 * 스튜디오 「크리에이터 수익」 — 내 곡의 유효 재생·청취자·전체 대비 비율, 계산식, 월 정산서.
 * 가짜 금액은 만들지 않는다: 정산 풀·배분율이 정해지고 이벤트가 끝나기 전에는 비율만 보여 준다.
 */
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { BarChart3, Info, FileText } from 'lucide-react'
import { withBase } from '@/lib/basePath'
import { EventBanner } from '@/components/monetization/EventBanner'

type Row = { day: string; song_id: string; valid_plays: number; listeners: number }
type Stats = { days: number; rows: Row[]; songs: { id: string; title: string; is_published: boolean }[]; totals: { mine: number; platform: number; ratio: number }; event: { open: boolean; endsOn: string | null }; estimate: { poolReady: boolean } }
type Stmt = { id: number; run_id: number; month: string; kind: 'song' | 'creator'; song_title: string | null; valid_plays: number; ratio: number; gross_krw: number; carry_in_krw: number; withholding_krw: number; net_krw: number; status: string }

const card = 'rounded-2xl border border-[#262626] bg-[#161616] p-5'
const pct = (r: number) => (r > 0 && r < 0.0001 ? '0.01% 미만' : `${(r * 100).toFixed(r < 0.1 ? 2 : 1)}%`)
const won = (n: number) => `${n.toLocaleString('ko-KR')}원`
const STATUS: Record<string, string> = { event_record: '정산 없음 · 기록만', ratio_only: '정산 없음 · 비율만 기록', carryover: '이월', payout_pending: '지급 대기', hold: '확인 중(보류)' }

export function CreatorEarningsClient({ user, onOpenUpload }: { user: { id: string } | null; onOpenUpload?: () => void }) {
  const [days, setDays] = useState(30)
  const [data, setData] = useState<Stats | null>(null)
  const [stmts, setStmts] = useState<Stmt[]>([])
  const [err, setErr] = useState<string | null>(null)
  const [holds, setHolds] = useState<{ id: number; month: string; status: string; appeal_due: string | null; resolve_note: string | null }[]>([])
  const [adjs, setAdjs] = useState<{ month: string; apply_month: string; amount_krw: number; reason: string }[]>([])
  const [holdMsg, setHoldMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    setErr(null)
    fetch(withBase(`/api/creator/stats?days=${days}`)).then(async (r) => { if (!r.ok) throw new Error(); setData(await r.json()) }).catch(() => setErr('통계를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.'))
  }, [user, days])
  useEffect(() => {
    if (!user) return
    fetch(withBase('/api/creator/holds')).then((r) => (r.ok ? r.json() : { holds: [], adjustments: [] })).then((d) => { setHolds(d.holds ?? []); setAdjs(d.adjustments ?? []) }).catch(() => {})
    fetch(withBase('/api/creator/statements')).then((r) => (r.ok ? r.json() : { rows: [] })).then((d) => setStmts(d.rows ?? [])).catch(() => {})
  }, [user])

  async function appealHold(id: number) {
    const text = window.prompt('재생 기록이 한쪽으로 몰린 이유를 알려 주세요. 운영팀이 다음 계산과 함께 확인해요. (10자 이상)')
    if (text === null) return
    const r = await fetch(withBase('/api/creator/holds/appeal'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ holdId: id, text }) })
    const d = await r.json().catch(() => ({}))
    setHoldMsg(r.ok ? '소명을 접수했어요. 다음 계산에서 다시 확인해 알려 드려요.' : d.error || '접수하지 못했어요.')
    if (r.ok) setHolds((h) => h.map((x) => (x.id === id ? { ...x, status: 'appealed' } : x)))
  }

  const perDay = useMemo(() => {
    if (!data) return []
    const m = new Map<string, number>()
    for (const r of data.rows) m.set(r.day, (m.get(r.day) ?? 0) + r.valid_plays)
    const out: { day: string; n: number }[] = []
    for (let i = data.days - 1; i >= 0; i--) {
      const d = new Date(Date.now() + 9 * 3600_000 - i * 86400_000).toISOString().slice(0, 10)
      out.push({ day: d, n: m.get(d) ?? 0 })
    }
    return out
  }, [data])
  const perSong = useMemo(() => {
    if (!data) return []
    const t = new Map<string, { plays: number; listeners: number }>()
    for (const r of data.rows) { const c = t.get(r.song_id) ?? { plays: 0, listeners: 0 }; c.plays += r.valid_plays; c.listeners += r.listeners; t.set(r.song_id, c) }
    return data.songs.map((s) => ({ ...s, ...(t.get(s.id) ?? { plays: 0, listeners: 0 }) })).filter((s) => s.is_published || s.plays > 0).sort((a, b) => b.plays - a.plays)
  }, [data])
  const max = Math.max(1, ...perDay.map((d) => d.n))

  if (!user) return <div className={`${card} max-w-2xl mx-auto text-center text-sm text-zinc-300 font-bold`}>로그인하면 내 곡의 재생 기록을 볼 수 있어요.</div>

  const months = Array.from(new Set(stmts.map((s) => s.month)))
  return (
    <div className="w-full max-w-3xl mx-auto space-y-5 pb-10">
      <div>
        <h2 className="text-xl font-black text-white flex items-center gap-2"><BarChart3 className="w-5 h-5 text-primary" />크리에이터 수익</h2>
        <p className="text-xs text-zinc-400 mt-1">내 곡이 얼마나 들렸는지, 전체 중 얼마만큼인지 보여요.</p>
      </div>
      <EventBanner compact />
      <div className="rounded-xl border border-[#262626] bg-[#161616] px-4 py-3 flex gap-3 text-xs text-zinc-300 leading-relaxed">
        <Info className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
        <p>{data?.event.open !== false ? '이벤트 기간에는 현금 정산이 없어요. 유효 재생 기록은 지금부터 쌓이고, 정산이 열리면 기준이 공개돼요. 쌓인 기록이 나중에 정산에 쓰인다는 약속은 아니에요.' : '정산은 멤버십이 열리면 시작돼요. 정산 기준은 오픈 때 공개해요.'}</p>
      </div>

      <div className="flex gap-2" role="group" aria-label="기간">
        {[7, 30, 90].map((d) => <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)} className={`px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${days === d ? 'bg-primary/15 border-primary text-primary' : 'border-[#262626] text-zinc-400 hover:text-white'}`}>최근 {d}일</button>)}
      </div>
      {err && <p role="alert" className="text-xs font-bold text-rose-400">{err}</p>}

      <section className="grid grid-cols-3 gap-3" aria-label="요약">
        {[['내 유효 재생', data ? `${data.totals.mine.toLocaleString('ko-KR')}회` : '–'], ['일별 청취자 합계', data ? `${data.rows.reduce((t, r) => t + r.listeners, 0).toLocaleString('ko-KR')}명` : '–'], ['전체 중 내 비율', data ? pct(data.totals.ratio) : '–']].map(([k, v]) => (
          <div key={k} className={`${card} !p-4`}><p className="text-[11px] font-bold text-zinc-400">{k}</p><p className="text-lg font-black text-white mt-1 break-keep">{v}</p></div>
        ))}
      </section>

      <section className={card} aria-label="기간 그래프">
        <p className="text-xs font-black text-zinc-300 mb-3">일별 유효 재생</p>
        {data && data.totals.mine === 0 ? <p className="text-xs text-zinc-500">아직 유효 재생이 없어요. 곡을 공개하고 들려주면 여기에 그래프가 보여요.</p> : (
          <div className="flex items-end gap-px h-28" role="img" aria-label={`최근 ${days}일 일별 유효 재생 그래프`}>
            {perDay.map((d) => <div key={d.day} title={`${d.day} · ${d.n}회`} className="flex-1 min-w-0 bg-primary/70 rounded-t-sm" style={{ height: `${Math.max(d.n ? 6 : 1, (d.n / max) * 100)}%`, opacity: d.n ? 1 : 0.25 }} />)}
          </div>
        )}
      </section>

      <section className={card} aria-label="곡별">
        <p className="text-xs font-black text-zinc-300 mb-3">곡별 유효 재생</p>
        {perSong.length === 0 ? (
          <div className="text-xs text-zinc-500 space-y-2"><p>공개한 곡이 아직 없어요.</p>{onOpenUpload && <button type="button" onClick={onOpenUpload} className="px-3 py-1.5 rounded-lg bg-primary text-black text-xs font-black cursor-pointer">내 곡 올리기</button>}</div>
        ) : (
          <table className="w-full text-xs"><thead><tr className="text-zinc-500 text-left"><th className="py-1 font-bold">곡</th><th className="py-1 font-bold text-right">유효 재생</th><th className="py-1 font-bold text-right">청취자(일별 합)</th></tr></thead>
            <tbody>{perSong.map((s) => <tr key={s.id} className="border-t border-[#262626] text-zinc-200"><td className="py-2 pr-2 truncate max-w-[14rem]">{s.title}</td><td className="py-2 text-right">{s.plays.toLocaleString('ko-KR')}</td><td className="py-2 text-right">{s.listeners.toLocaleString('ko-KR')}</td></tr>)}</tbody></table>
        )}
      </section>

      <section className={`${card} space-y-2`} aria-label="수익 예상">
        <p className="text-xs font-black text-zinc-300">수익 예상 — 계산식</p>
        <p className="text-xs text-zinc-300 leading-relaxed">내 몫 = 이번 달 정산 재원 × 창작자 몫 비율 × (내 유효 재생 ÷ 전체 유효 재생)</p>
        <p className="text-xs text-zinc-500 leading-relaxed">유효 재생은 곡 길이의 절반 이상(최소 30초)을 실제로 들은 재생이에요. 내 곡 재생, 같은 곡 1시간 안 반복, 같은 기기의 여러 계정, 하루 10회를 넘는 재생은 세지 않아요.</p>
        {data?.estimate.poolReady ? <p className="text-xs text-zinc-400">정산 재원과 비율이 정해졌어요. 월 정산서에서 확정된 계산을 확인하세요.</p>
          : <p className="text-xs font-bold text-amber-400">정산은 멤버십이 열리면 시작돼요. 지금은 비율만 보여요(금액은 만들지 않아요).</p>}
        <p className="text-[11px] text-zinc-500">정산이 시작되면 원천징수 3.3%가 빠진 금액이 지급돼요. 자세한 기준은 <Link href="/guide" className="underline">업로드·정산 기준</Link>을 봐 주세요.</p>
      </section>

      {holds.filter((h) => h.status === 'hold' || h.status === 'appealed' || h.status === 'kept').map((h) => (
        <section key={h.id} className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5 space-y-2" aria-label="정산 확인 중">
          <p className="text-xs font-black text-amber-300">{h.month.slice(0, 7)} 정산이 확인 중이에요</p>
          <p className="text-xs text-zinc-300 leading-relaxed">재생 기록이 한쪽으로 크게 몰려 있어 이 달 몫을 잠시 보류했어요. 정상적으로 들은 재생이라면 소명해 주세요. 다음 계산에서 의심되는 재생을 뺀 결과로 다시 확인하고, 문제가 없으면 자동으로 풀려요.</p>
          {h.status === 'hold' && <button type="button" onClick={() => appealHold(h.id)} className="px-3 py-1.5 rounded-lg border border-amber-500/50 text-amber-300 text-xs font-black cursor-pointer">소명하기{h.appeal_due ? ` (${h.appeal_due.slice(0, 10)} 까지)` : ''}</button>}
          {h.status === 'appealed' && <p className="text-[11px] font-bold text-zinc-400">소명을 접수했어요. 운영팀이 확인 중이에요.</p>}
          {h.status === 'kept' && <p className="text-[11px] font-bold text-rose-400">확인 결과 보류가 유지됐어요{h.resolve_note ? ` — ${h.resolve_note}` : ''}.</p>}
        </section>))}
      {holdMsg && <p role="status" className="text-xs font-bold text-zinc-200">{holdMsg}</p>}

      <section className={card} aria-label="월 정산서">
        <p className="text-xs font-black text-zinc-300 mb-3 flex items-center gap-1.5"><FileText className="w-3.5 h-3.5" />월 정산서</p>
        {months.length === 0 ? <p className="text-xs text-zinc-500">아직 정산서가 없어요. 매달 계산이 끝나면 여기에 나타나요.</p> : months.map((m) => {
          const rows = stmts.filter((s) => s.month === m)
          const sum = rows.find((r) => r.kind === 'creator')
          return (
            <div key={m} className="border-t border-[#262626] first:border-0 py-3 text-xs text-zinc-200 space-y-1.5">
              <p className="font-black text-white">{m.slice(0, 7)} 정산서 <span className="ml-2 text-[11px] text-amber-400 font-bold">{STATUS[sum?.status ?? ''] ?? sum?.status}</span></p>
              {sum && <p className="text-zinc-400">유효 재생 {sum.valid_plays.toLocaleString('ko-KR')}회 · 전체 중 {pct(sum.ratio)}{sum.status !== 'event_record' && sum.status !== 'ratio_only' ? ` · 이월 ${won(sum.carry_in_krw)} · 합계 ${won(sum.gross_krw + sum.carry_in_krw)} · 원천징수 ${won(sum.withholding_krw)} · 지급 예정 ${won(sum.net_krw)}` : ' · 이 달은 정산이 없어요(기록만)'}</p>}
              <ul className="text-zinc-500">{rows.filter((r) => r.kind === 'song').map((r) => <li key={r.id}>{r.song_title ?? '곡'} · {r.valid_plays.toLocaleString('ko-KR')}회 · {pct(r.ratio)}</li>)}</ul>
            </div>
          )
        })}
        {adjs.length > 0 && (
          <div className="border-t border-[#262626] pt-3 mt-1 text-xs text-zinc-300 space-y-1">
            <p className="font-black text-white">조정 내역</p>
            <ul className="text-zinc-400">{adjs.map((a, i) => <li key={i}>{a.month.slice(0, 7)} 정산 → {a.apply_month.slice(0, 7)} 에 반영 · {a.amount_krw > 0 ? '+' : ''}{won(a.amount_krw)} · {a.reason}</li>)}</ul>
            <p className="text-[11px] text-zinc-500">확정된 정산서는 바뀌지 않아요. 다시 계산해 생긴 차액만 다음 달 조정 줄로 더해져요.</p>
          </div>)}
      </section>
    </div>
  )
}
