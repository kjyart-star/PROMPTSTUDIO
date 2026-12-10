'use client'

import { useEffect, useRef, useState } from 'react'
import { Scissors } from 'lucide-react'
import { withBase } from '@/lib/basePath'
import { formatPriceCredits } from '@/lib/credits/format'
import { addStemBlobs } from './actions'

type Phase = 'checking' | 'unavailable' | 'ready' | 'confirm' | 'processing' | 'done' | 'failed'

/**
 * 「자동으로 나누기」 — 곡 ⋯ 메뉴의 스템 분리(보컬/악기)와 같은 기능을 믹서에서 버튼 하나로.
 * 이미 나눈 곡은 돈 없이 채널만 만든다. 나눌 수 없는 곡(올린 파일·예전 곡)은 안내만 한다.
 */
export function AutoSplit({ trackId, songId }: { trackId: string; songId?: string }) {
  const [phase, setPhase] = useState<Phase>(songId ? 'checking' : 'unavailable')
  const [milli, setMilli] = useState<number | null>(null)
  const [msg, setMsg] = useState('')
  const [already, setAlready] = useState(false)
  const dead = useRef(false)

  const fill = async (d: { vocalsUrl?: string; instrumentalUrl?: string }) => {
    try {
      const [v, i] = await Promise.all([fetch(d.vocalsUrl!), fetch(d.instrumentalUrl!)])
      if (!v.ok || !i.ok) throw new Error('download')
      addStemBlobs(trackId, [{ title: '보컬', blob: await v.blob() }, { title: '반주', blob: await i.blob() }])
      setPhase('done')
    } catch {
      setPhase('failed'); setMsg('나눈 파일을 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요.')
    }
  }

  const poll = (n = 0) => {
    setTimeout(async () => {
      if (dead.current) return
      try {
        const d = await (await fetch(withBase(`/api/suno/stem?historyId=${songId}`))).json()
        if (d.status === 'done') { await fill(d); return }
        if (d.status === 'failed') { setPhase('failed'); setMsg(d.refunded ? '나누지 못했어요. 크레딧은 돌려드렸어요.' : '나누지 못했어요. 크레딧 환불을 처리 중이에요.'); return }
      } catch { /* 다음 확인에서 다시 */ }
      if (n > 90) { setPhase('failed'); setMsg('시간이 오래 걸리고 있어요. 잠시 뒤 다시 열어 확인해 주세요.'); return }
      poll(n + 1)
    }, n === 0 ? 1500 : 4000)
  }

  useEffect(() => {
    dead.current = false
    if (!songId) return
    ;(async () => {
      try {
        const [stem, me] = await Promise.all([
          fetch(withBase(`/api/suno/stem?historyId=${songId}`)).then(r => r.json()),
          fetch(withBase('/api/credits/me'), { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null),
        ])
        if (dead.current) return
        const price = me?.prices?.['music.stem2']
        if (typeof price === 'number') setMilli(price)
        if (stem.status === 'done') { setAlready(true); setPhase('ready') }
        else if (stem.status === 'processing') { setPhase('processing'); poll() }
        else setPhase(stem.status === 'none' && stem.available === false ? 'unavailable' : 'ready')
      } catch { if (!dead.current) setPhase('unavailable') }
    })()
    return () => { dead.current = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [songId])

  const start = async () => {
    setMsg(''); setPhase('processing')
    try {
      const res = await fetch(withBase('/api/suno/stem'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ historyId: songId }) })
      const d = await res.json().catch(() => ({}))
      if (res.status === 402) { setPhase('failed'); setMsg('크레딧이 모자라요. 충전한 뒤 다시 시도해 주세요.'); return }
      if (!res.ok) { setPhase('failed'); setMsg(d.error || '시작하지 못했어요.'); return }
      if (d.status === 'done') { poll(0); return }
      poll()
    } catch { setPhase('failed'); setMsg('연결이 끊겼어요. 크레딧이 빠졌다면 자동으로 돌려드려요.') }
  }

  if (phase === 'checking') return <p className="dim">나눌 수 있는지 확인하는 중…</p>
  if (phase === 'unavailable') return <p className="dim">이 곡은 자동으로 나눌 수 없어요. 스템 파일을 직접 추가해 주세요.</p>
  if (phase === 'done') return <p className="dim">보컬·반주 채널을 만들었어요.</p>
  if (phase === 'processing') return <p className="dim" role="status">나누는 중이에요… 20~60초쯤 걸려요.</p>
  if (phase === 'confirm') {
    return (
      <div role="alertdialog" aria-label="크레딧 사용 확인" className="flex flex-wrap items-center gap-2">
        <span className="dim">{typeof milli === 'number' ? `✦${formatPriceCredits(milli)}` : '크레딧'}이 사용돼요. 만들지 못하면 돌려드려요.</span>
        <button type="button" className="ms-btn" disabled={typeof milli !== 'number'} onClick={start}>사용하고 나누기</button>
        <button type="button" className="ms-btn" onClick={() => setPhase('ready')}>취소</button>
      </div>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="ms-btn" onClick={() => { if (already) { setPhase('processing'); poll(0) } else setPhase('confirm') }}>
        <Scissors className="w-3.5 h-3.5" /> {already ? '나눈 결과로 채널 만들기' : `자동으로 나누기${typeof milli === 'number' ? ` ✦${formatPriceCredits(milli)}` : ''}`}
      </button>
      {msg && <span role="alert" className="dim">{msg}</span>}
    </div>
  )
}
