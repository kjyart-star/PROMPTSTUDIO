'use client'

import { useEffect, useRef, useState } from 'react'
import { PaidConfirm, PriceBadge } from './PaidConfirm'
import { suiteHref, withBase } from '@/lib/basePath'
import { resolveStudioAudioUrl } from '@/lib/studio/audioUrl'
import { parseCompareStyles } from '@/lib/suno/ops'
import { formatPriceCredits } from '@/lib/credits/format'

type Entry = {
  style: string
  state: 'starting' | 'processing' | 'done' | 'failed'
  taskId?: string
  historyId?: string
  tracks: { audio_url: string; title?: string }[]
  note?: string
}

const input = 'w-full font-normal rounded-xl bg-[#0a0a0a] border border-[#1a1a1a] p-2.5 text-sm text-zinc-100 focus:outline-none focus:border-primary/60'

/** 결과 곡 하나 — 비공개 저장소 경로를 재생 주소로 바꿔 보여 준다 */
function Player({ path, label }: { path: string; label: string }) {
  const [url, setUrl] = useState('')
  useEffect(() => { let live = true; resolveStudioAudioUrl(path).then((u) => { if (live) setUrl(u || path) }); return () => { live = false } }, [path])
  return (
    <div className="space-y-1">
      <span className="text-[11px] text-zinc-400">{label}</span>
      <audio src={url || undefined} controls preload="none" className="w-full h-9" />
    </div>
  )
}

/**
 * 스타일 비교 만들기 — 같은 가사로 스타일 2~4개를 한 번에 만들어 나란히 듣는다.
 * 건마다 따로 차감하고(음악 생성 단가), 실패한 건만 돌려받는다. 결과는 보관함에 각각 새 곡으로 저장된다.
 */
export default function StyleCompareDialog({
  song, priceMilli, onClose, onChanged, onBalance,
}: {
  song: any
  /** 음악 생성(music.generate) 1건 단가 — 스타일 수만큼 곱해 보여 준다 */
  priceMilli: number | null | undefined
  onClose: () => void
  onChanged: () => void
  onBalance?: (milli: number) => void
}) {
  const [styles, setStyles] = useState<string[]>([song.prompt || '', ''])
  const [lyrics, setLyrics] = useState<string>(song.lyrics || '')
  const [title, setTitle] = useState<string>(String(song.title || '제목 없음').slice(0, 60))
  const [confirming, setConfirming] = useState(false)
  const [entries, setEntries] = useState<Entry[] | null>(null)
  const dead = useRef(false)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])

  useEffect(() => { dead.current = false; return () => { dead.current = true; timers.current.forEach(clearTimeout) } }, [])

  const clean = parseCompareStyles(styles)
  const total = typeof priceMilli === 'number' ? priceMilli * clean.length : null
  const patch = (i: number, p: Partial<Entry>) => setEntries((cur) => cur && cur.map((e, k) => (k === i ? { ...e, ...p } : e)))

  const poll = (i: number, taskId: string, historyId: string, n = 0) => {
    const t = setTimeout(async () => {
      if (dead.current) return
      try {
        const d = await (await fetch(`/api/suno/status?taskId=${encodeURIComponent(taskId)}&historyId=${historyId}`)).json()
        if (d.status === 'completed') {
          const list: any[] = Array.isArray(d.results) && d.results.length ? d.results : [{ audio_url: d.audio_url }]
          patch(i, { state: 'done', tracks: list.filter((r) => r.audio_url).map((r) => ({ audio_url: r.audio_url, title: r.title })) })
          onChanged(); return
        }
        if (d.status === 'failed') { patch(i, { state: 'failed', note: d.refunded ? '만들지 못했어요. 크레딧은 돌려드렸어요.' : '만들지 못했어요. 크레딧 환불을 처리 중이에요.' }); onChanged(); return }
      } catch { /* 다음 확인에서 다시 */ }
      if (n > 120) { patch(i, { note: '시간이 오래 걸리고 있어요. 보관함에서 확인할 수 있어요.' }); return }
      poll(i, taskId, historyId, n + 1)
    }, n === 0 ? 4000 : 5000)
    timers.current.push(t)
  }

  /** 스타일 한 건 — 기록을 만들고 생성 요청을 낸다. 서버가 건마다 따로 차감·환불한다. */
  const runOne = async (i: number, style: string) => {
    try {
      const created = await fetch('/api/song-history', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: `${title} · ${style.slice(0, 24)}`, prompt: style, lyrics, notes: '', form: { compareOf: song.id } }),
      })
      if (!created.ok) { patch(i, { state: 'failed', note: '곡 기록을 만들지 못했어요. 크레딧은 빠지지 않았어요.' }); return }
      const historyId = (await created.json()).id as string
      const res = await fetch(withBase('/api/music/generate'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ historyId, requestId: crypto.randomUUID(), modelProvider: 'suno', modelVersion: 'V6', customMode: true, instrumentalOnly: false, prompt: lyrics, style, title: `${title} · ${style.slice(0, 24)}`, styleWeight: 0.5, weirdness: 0.3, audioWeight: 0.5 }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) {
        const note = res.status === 402 ? '크레딧이 모자라요.' : (d.error || '시작하지 못했어요. 크레딧은 빠지지 않았어요.')
        patch(i, { state: 'failed', note, historyId })
        if (!d.recorded) fetch(`/api/song-history?id=${historyId}&rollback=1`, { method: 'DELETE' }).catch(() => {})
        return
      }
      if (typeof d.balance === 'number') onBalance?.(d.balance)
      patch(i, { state: 'processing', taskId: d.taskId, historyId })
      poll(i, d.taskId, historyId)
    } catch {
      patch(i, { state: 'failed', note: '연결이 끊겼어요. 크레딧이 빠졌다면 자동으로 돌려드려요.' })
    }
  }

  const start = () => {
    setConfirming(false)
    setEntries(clean.map((s) => ({ style: s, state: 'starting', tracks: [] })))
    clean.forEach((s, i) => { void runOne(i, s) }) // 병렬 — 건마다 따로 차감
  }

  const noLyrics = !lyrics.trim()
  const insufficient = entries?.some((e) => e.note === '크레딧이 모자라요.')

  return (
    <div role="dialog" aria-modal="true" aria-label="스타일 비교 만들기" className="fixed inset-0 z-[120] flex items-center justify-center bg-black/85 p-4" onClick={onClose}>
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-[#232323] bg-[#141414] p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-sm font-bold text-white truncate">스타일 비교 만들기 · {song.title || '제목 없음'}</h3>

        {!entries && !confirming && (
          <div className="space-y-3">
            <p className="text-xs text-zinc-400">같은 가사로 스타일을 2~4개 골라 한 번에 만들어요. 스타일마다 곡 2개씩, 보관함에 새 곡으로 저장돼요.</p>
            <label className="block text-xs font-bold text-zinc-300">제목
              <input value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} className={`mt-1 ${input}`} />
            </label>
            <label className="block text-xs font-bold text-zinc-300">가사
              <textarea value={lyrics} rows={6} maxLength={5000} onChange={(e) => setLyrics(e.target.value)} className={`mt-1 ${input} font-mono text-xs`} />
            </label>
            <div className="space-y-2">
              <span className="block text-xs font-bold text-zinc-300">비교할 스타일 ({clean.length}/4)</span>
              {styles.map((s, i) => (
                <div key={i} className="flex gap-2">
                  <input aria-label={`스타일 ${i + 1}`} value={s} maxLength={1000} onChange={(e) => setStyles((cur) => cur.map((x, k) => (k === i ? e.target.value : x)))} placeholder="예: K-pop, 밝은, 신스" className={input} />
                  {styles.length > 2 && <button type="button" aria-label={`스타일 ${i + 1} 지우기`} onClick={() => setStyles((cur) => cur.filter((_, k) => k !== i))} className="shrink-0 px-3 rounded-xl border border-[#262626] text-xs font-bold text-zinc-300 cursor-pointer">지우기</button>}
                </div>
              ))}
              {styles.length < 4 && <button type="button" onClick={() => setStyles((cur) => [...cur, ''])} className="text-xs font-bold text-primary hover:underline cursor-pointer">+ 스타일 추가</button>}
            </div>
            {clean.length < 2 && <p className="text-xs text-zinc-500">서로 다른 스타일을 2개 이상 적어 주세요.</p>}
            {noLyrics && <p className="text-xs text-zinc-500">가사를 적어 주세요.</p>}
            <button type="button" disabled={clean.length < 2 || noLyrics || !title.trim()} onClick={() => setConfirming(true)}
              className="px-4 py-2 rounded-xl bg-primary text-black text-xs font-extrabold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
              {clean.length}개 스타일로 만들기 <PriceBadge milli={total} className="ml-1 !bg-black/20 !text-black" />
            </button>
          </div>
        )}
        {!entries && confirming && (
          <PaidConfirm milli={total} what={`스타일 ${clean.length}개 비교 생성(건마다 ✦${typeof priceMilli === 'number' ? formatPriceCredits(priceMilli) : ''}씩)`} onYes={start} onNo={() => setConfirming(false)} />
        )}

        {entries && (
          <div className="space-y-3">
            {entries.map((e, i) => (
              <section key={i} className="rounded-xl border border-[#232323] bg-[#0f0f0f] p-3 space-y-2" aria-label={`스타일 ${i + 1}`}>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-white break-words min-w-0">{e.style}</span>
                  <span className={`ml-auto shrink-0 text-[11px] font-bold ${e.state === 'done' ? 'text-primary' : e.state === 'failed' ? 'text-red-400' : 'text-zinc-400'}`}>
                    {e.state === 'done' ? '완성' : e.state === 'failed' ? '실패' : '만드는 중…'}
                  </span>
                </div>
                {e.tracks.map((t, k) => <Player key={t.audio_url} path={t.audio_url} label={`곡 ${k + 1}`} />)}
                {e.note && <p role={e.state === 'failed' ? 'alert' : 'status'} className={`text-xs ${e.state === 'failed' ? 'text-red-400' : 'text-zinc-400'}`}>{e.note}</p>}
              </section>
            ))}
            {entries.some((e) => e.state === 'starting' || e.state === 'processing') && <p role="status" className="text-xs text-zinc-400">창을 닫아도 계속 진행되고, 끝나면 보관함에 저장돼요.</p>}
            {insufficient && <a href={suiteHref('/pricing')} className="inline-block text-xs font-bold text-primary hover:underline">크레딧 충전하러 가기 →</a>}
          </div>
        )}
        <div className="flex justify-end"><button type="button" onClick={onClose} className="px-4 py-2 text-xs font-bold text-zinc-300 rounded-xl border border-[#262626] cursor-pointer">닫기</button></div>
      </div>
    </div>
  )
}
