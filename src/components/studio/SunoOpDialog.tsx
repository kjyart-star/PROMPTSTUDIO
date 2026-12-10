'use client'

import { useEffect, useRef, useState } from 'react'
import { PaidConfirm, PriceBadge } from './PaidConfirm'
import { suiteHref } from '@/lib/basePath'
import { resolveStudioAudioUrl } from '@/lib/studio/audioUrl'
import { SUNO_MODEL_VERSIONS } from '@/lib/suno/versions'
import { MIN_REPLACE_SEC, OP_LABEL, validateContinueAt, validateReplaceRange, type SunoOpKind } from '@/lib/suno/ops'

type Phase = 'form' | 'confirm' | 'processing' | 'done' | 'failed'

const INTRO: Record<SunoOpKind, string> = {
  extend: '곡의 원하는 지점부터 이어서 더 만들어요. 원곡은 그대로 두고, 이어 만든 곡 2개가 보관함에 새 곡으로 저장돼요.',
  replace: '곡의 한 구간만 새로 만들어요. 원곡은 그대로 두고, 바뀐 곡 2개가 보관함에 새 곡으로 저장돼요.',
  remix: '이 곡의 멜로디를 살려 다른 스타일로 다시 불러요. 파일을 올릴 필요 없이 바로 만들어요.',
  add_vocals: '연주곡에 보컬을 얹어요. 부를 가사나 보컬 느낌을 적어 주세요.',
  add_instrumental: '이 곡의 보컬에 맞춰 새 반주를 만들어요. 원하는 반주 스타일을 적어 주세요.',
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const input = 'mt-1 w-full font-normal rounded-xl bg-[#0a0a0a] border border-[#1a1a1a] p-2.5 text-sm text-zinc-100 focus:outline-none focus:border-primary/60'

export default function SunoOpDialog({
  song, kind, priceMilli, onClose, onChanged, onBalance,
}: {
  song: any
  kind: SunoOpKind
  priceMilli: number | null | undefined
  onClose: () => void
  /** 새 곡이 저장되면 보관함을 다시 읽게 한다 */
  onChanged: () => void
  onBalance?: (milli: number) => void
}) {
  const [phase, setPhase] = useState<Phase>('form')
  const [msg, setMsg] = useState('')
  const [title, setTitle] = useState(`${String(song.title || '제목 없음').slice(0, 60)} (${OP_LABEL[kind]})`)
  const [style, setStyle] = useState<string>(song.prompt || '')
  const [prompt, setPrompt] = useState<string>(kind === 'replace' ? '' : song.lyrics || '')
  const [lyrics, setLyrics] = useState<string>(song.lyrics || '')
  const [model, setModel] = useState('V6')
  const [gender, setGender] = useState('')
  const [instrumental, setInstrumental] = useState(false)
  const [duration, setDuration] = useState(0)
  const [src, setSrc] = useState('')
  const [at, setAt] = useState(0)
  const [range, setRange] = useState<[number, number]>([0, 0])
  const audio = useRef<HTMLAudioElement>(null)
  const requestId = useRef(crypto.randomUUID())
  const dead = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    dead.current = false
    resolveStudioAudioUrl(song.audio_url).then((u) => { if (!dead.current) setSrc(u || song.audio_url) })
    return () => { dead.current = true; if (timer.current) clearTimeout(timer.current) }
  }, [song.audio_url])

  const onMeta = () => {
    const d = Math.floor(audio.current?.duration || 0)
    if (!d) return
    setDuration(d)
    setAt((v) => v || Math.max(1, d - 10))
    const len = Math.max(MIN_REPLACE_SEC, Math.min(Math.floor(d / 2), 20))
    setRange(([a, b]) => (b ? [a, b] : [Math.min(Math.floor(d / 4), d - len), Math.min(Math.floor(d / 4), d - len) + len]))
  }
  const now = () => Math.round((audio.current?.currentTime || 0) * 10) / 10

  const problem = (() => {
    if (!duration) return '곡 길이를 불러오는 중이에요.'
    if (kind === 'extend') return validateContinueAt(at, duration)
    if (kind === 'replace') return validateReplaceRange(range[0], range[1], duration)
    return null
  })()
  const missing =
    kind === 'extend' ? (!style.trim() || !prompt.trim() ? '스타일과 이어질 내용을 적어 주세요.' : '')
    : kind === 'replace' ? (!prompt.trim() || !style.trim() || !lyrics.trim() ? '바꿀 내용·스타일·전체 가사를 모두 적어 주세요.' : '')
    : kind === 'remix' ? (!style.trim() ? '바꿀 스타일을 적어 주세요.' : !instrumental && !prompt.trim() ? '가사를 적거나 「연주곡」을 선택해 주세요.' : '')
    : kind === 'add_vocals' ? (!style.trim() || !prompt.trim() ? '스타일과 부를 내용을 적어 주세요.' : '')
    : (!style.trim() ? '반주 스타일을 적어 주세요.' : '')
  const needsDuration = kind === 'extend' || kind === 'replace'
  const blocked = (needsDuration && problem) || missing

  const poll = (taskId: string, n = 0) => {
    timer.current = setTimeout(async () => {
      if (dead.current) return
      try {
        const d = await (await fetch(`/api/suno/status?taskId=${encodeURIComponent(taskId)}&historyId=${requestId.current}`)).json()
        if (d.status === 'completed') { setPhase('done'); onChanged(); return }
        if (d.status === 'failed') { setPhase('failed'); setMsg(d.refunded ? '만들지 못했어요. 크레딧은 돌려드렸어요.' : '만들지 못했어요. 크레딧 환불을 처리 중이에요.'); onChanged(); return }
      } catch { /* 다음 확인에서 다시 */ }
      if (n > 120) { setMsg('시간이 오래 걸리고 있어요. 창을 닫아도 보관함에서 확인할 수 있어요.'); return }
      poll(taskId, n + 1)
    }, n === 0 ? 3000 : 5000)
  }

  const start = async () => {
    setMsg(''); setPhase('processing')
    const common = { op: kind, historyId: song.id, requestId: requestId.current, durationSec: duration }
    const byKind: Record<string, unknown> =
      kind === 'extend' ? { continueAt: Math.floor(at), style, prompt, title, modelVersion: model }
      : kind === 'replace' ? { start: range[0], end: range[1], style, prompt, lyrics, title }
      : kind === 'remix' ? { style, prompt, title, instrumental, vocalGender: gender, modelVersion: model }
      : kind === 'add_vocals' ? { style, prompt, title, vocalGender: gender, modelVersion: model }
      : { style, title, vocalGender: gender, modelVersion: model }
    try {
      const res = await fetch('/api/suno/ops', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...common, ...byKind }) })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) {
        setPhase('failed')
        setMsg(res.status === 402 ? '크레딧이 모자라요. 충전한 뒤 다시 시도해 주세요.' : failText(d))
        requestId.current = crypto.randomUUID() // 실패한 요청 번호는 다시 쓰지 않는다
        return
      }
      if (typeof d.balance === 'number') onBalance?.(d.balance)
      onChanged(); poll(d.taskId)
    } catch {
      setPhase('failed'); setMsg('연결이 끊겼어요. 크레딧이 빠졌다면 자동으로 돌려드려요.')
    }
  }

  const label = (text: string, children: React.ReactNode) => <label className="block text-xs font-bold text-zinc-300">{text}{children}</label>
  const numBtn = 'px-2.5 py-1.5 rounded-lg border border-[#262626] text-[11px] font-bold text-zinc-300 hover:text-white cursor-pointer'

  return (
    <div role="dialog" aria-modal="true" aria-label={OP_LABEL[kind]} className="fixed inset-0 z-[120] flex items-center justify-center bg-black/85 p-4" onClick={onClose}>
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-[#232323] bg-[#141414] p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-sm font-bold text-white truncate">{OP_LABEL[kind]} · {song.title || '제목 없음'}</h3>

        {phase === 'form' && (
          <div className="space-y-3">
            <p className="text-xs text-zinc-400">{INTRO[kind]}</p>

            {needsDuration && (
              <div className="rounded-xl border border-[#232323] bg-[#0f0f0f] p-3 space-y-2">
                <audio ref={audio} src={src || undefined} controls preload="metadata" onLoadedMetadata={onMeta} className="w-full h-9" />
                {kind === 'extend' && duration > 0 && (
                  <>
                    <div className="flex items-center gap-2 text-xs text-zinc-300">
                      <span className="font-bold">이어 만들 지점</span>
                      <span className="ml-auto tabular-nums text-primary font-bold">{fmt(at)}</span>
                      <span className="text-zinc-500">/ {fmt(duration)}</span>
                    </div>
                    <input aria-label="이어 만들 지점(초)" type="range" min={1} max={duration} step={1} value={at} onChange={(e) => setAt(Number(e.target.value))} className="w-full accent-primary" />
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={numBtn} onClick={() => setAt(Math.min(duration, Math.max(1, Math.floor(now()))))}>지금 듣는 위치로</button>
                      <button type="button" className={numBtn} onClick={() => setAt(duration)}>곡 끝에서 이어 만들기</button>
                    </div>
                  </>
                )}
                {kind === 'replace' && duration > 0 && (
                  <>
                    <div className="flex items-center gap-2 text-xs text-zinc-300">
                      <span className="font-bold">다시 만들 구간</span>
                      <span className="ml-auto tabular-nums text-primary font-bold">{fmt(range[0])} – {fmt(range[1])}</span>
                      <span className="text-zinc-500">({Math.round((range[1] - range[0]) * 10) / 10}초)</span>
                    </div>
                    <label className="block text-[11px] text-zinc-400">시작
                      <input aria-label="구간 시작(초)" type="range" min={0} max={duration} step={1} value={range[0]} onChange={(e) => setRange([Number(e.target.value), range[1]])} className="w-full accent-primary" />
                    </label>
                    <label className="block text-[11px] text-zinc-400">끝
                      <input aria-label="구간 끝(초)" type="range" min={0} max={duration} step={1} value={range[1]} onChange={(e) => setRange([range[0], Number(e.target.value)])} className="w-full accent-primary" />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={numBtn} onClick={() => setRange([Math.floor(now()), range[1]])}>지금 위치를 시작으로</button>
                      <button type="button" className={numBtn} onClick={() => setRange([range[0], Math.ceil(now())])}>지금 위치를 끝으로</button>
                    </div>
                    <p className="text-[11px] text-zinc-500">구간은 {MIN_REPLACE_SEC}초 이상, 곡 길이의 절반 이하여야 해요.</p>
                  </>
                )}
                {problem && <p role="alert" className="text-xs text-amber-400">{problem}</p>}
              </div>
            )}

            {label('새 곡 제목', <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} className={input} />)}
            {label(kind === 'add_instrumental' ? '반주 스타일' : kind === 'replace' ? '바꿀 구간의 스타일' : '스타일', <input value={style} maxLength={1000} onChange={(e) => setStyle(e.target.value)} placeholder="예: K-pop, 밝은, 신스" className={input} />)}
            {kind !== 'add_instrumental' && label(
              kind === 'replace' ? '바꿀 구간에 들어갈 내용' : kind === 'add_vocals' ? '부를 가사 · 보컬 느낌' : kind === 'remix' ? '가사' : '이어질 가사 · 분위기',
              <textarea value={prompt} rows={5} maxLength={5000} onChange={(e) => setPrompt(e.target.value)} className={`${input} font-mono text-xs`} />,
            )}
            {kind === 'replace' && label('바뀐 뒤 전체 가사 (안 바뀐 부분도 그대로 포함)', <textarea value={lyrics} rows={6} maxLength={5000} onChange={(e) => setLyrics(e.target.value)} className={`${input} font-mono text-xs`} />)}
            {kind === 'remix' && (
              <label className="flex items-center gap-2 text-xs font-bold text-zinc-300 cursor-pointer">
                <input type="checkbox" checked={instrumental} onChange={(e) => setInstrumental(e.target.checked)} className="accent-primary" /> 연주곡으로 만들기
              </label>
            )}
            <div className="grid grid-cols-2 gap-3">
              {kind !== 'replace' && label('버전', (
                <select value={model} onChange={(e) => setModel(e.target.value)} className={input}>
                  {SUNO_MODEL_VERSIONS.map((v) => <option key={v.value} value={v.value}>{v.label.replace('Suno ', '')}</option>)}
                </select>
              ))}
              {kind !== 'extend' && kind !== 'replace' && !(kind === 'remix' && instrumental) && label('보컬 성별', (
                <select value={gender} onChange={(e) => setGender(e.target.value)} className={input}>
                  <option value="">자동</option><option value="f">여성</option><option value="m">남성</option>
                </select>
              ))}
            </div>
            {missing && <p className="text-xs text-zinc-500">{missing}</p>}
            <button type="button" disabled={!!blocked} onClick={() => setPhase('confirm')} className="px-4 py-2 rounded-xl bg-primary text-black text-xs font-extrabold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
              {OP_LABEL[kind]} <PriceBadge milli={priceMilli} className="ml-1 !bg-black/20 !text-black" />
            </button>
          </div>
        )}
        {phase === 'confirm' && <PaidConfirm milli={priceMilli} what={OP_LABEL[kind]} onYes={start} onNo={() => setPhase('form')} />}
        {phase === 'processing' && <p role="status" className="text-xs text-zinc-300">만드는 중이에요… 1~3분쯤 걸려요. 창을 닫아도 계속 진행되고, 끝나면 보관함에 저장돼요.</p>}
        {phase === 'done' && <p role="status" className="text-xs text-zinc-200">완성됐어요. 보관함에 새 곡으로 저장했어요. 원곡은 그대로예요.</p>}
        {phase === 'failed' && (
          <button type="button" onClick={() => { setPhase('form'); setMsg('') }} className="px-4 py-2 rounded-xl border border-[#262626] text-xs font-bold text-zinc-300 cursor-pointer">다시 시도</button>
        )}
        {msg && <p role="alert" className="text-xs text-red-400">{msg}</p>}
        {msg.includes('크레딧이 모자라요') && <a href={suiteHref('/pricing')} className="inline-block text-xs font-bold text-primary hover:underline">크레딧 충전하러 가기 →</a>}
        <div className="flex justify-end"><button type="button" onClick={onClose} className="px-4 py-2 text-xs font-bold text-zinc-300 rounded-xl border border-[#262626] cursor-pointer">닫기</button></div>
      </div>
    </div>
  )
}

function failText(d: any): string {
  const base = d.error || '시작하지 못했어요.'
  if (/크레딧/.test(base)) return base
  return `${base}${d.refunded ? ' 크레딧은 돌려드렸어요.' : ' 크레딧은 빠지지 않았어요.'}`
}
