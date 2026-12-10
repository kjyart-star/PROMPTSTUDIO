'use client'

import { useEffect, useRef, useState } from 'react'
import { Sparkles, RefreshCw, ArrowRight } from 'lucide-react'
import { withBase } from '@/lib/basePath'
import { formatPriceCredits } from '@/lib/credits/format'
import { pickEasyPrompts } from '@/lib/studio/easyPrompts'
import ComposeChat from './ComposeChat'

/** 장르 칩 — 고르지 않아도 된다. label 은 화면, en 은 스타일 문장에 들어가는 영어 */
export const EASY_GENRES = [
  { label: '발라드', en: 'Ballad' },
  { label: '케이팝', en: 'K-Pop' },
  { label: '어쿠스틱', en: 'Acoustic' },
  { label: '시티팝', en: 'City Pop' },
  { label: '힙합', en: 'Hip Hop' },
  { label: '록', en: 'Rock' },
  { label: '트로트', en: 'Trot' },
  { label: '재즈', en: 'Jazz' },
  { label: '댄스', en: 'Dance' },
  { label: '로파이', en: 'Lo-fi' },
] as const

/** 보컬 칩 — gender 는 상세 모드의 보컬 성별 칸에 넘긴다(듀엣·합창은 비움) */
export const EASY_VOCALS = [
  { label: '맑은 여성', en: 'clear female vocal', gender: 'Female' },
  { label: '허스키 여성', en: 'husky female vocal', gender: 'Female' },
  { label: '따뜻한 남성', en: 'warm male vocal', gender: 'Male' },
  { label: '저음 남성', en: 'deep low male vocal', gender: 'Male' },
  { label: '랩 + 보컬', en: 'rap verses with sung hook', gender: '' },
  { label: '듀엣', en: 'male and female duet', gender: '' },
] as const

export interface EasyDraft {
  title: string
  style: string
  lyrics: string
  /** 상세 모드 보컬 성별 칸에 넘길 값(없으면 빈 문자열) */
  vocalGender: string
}

interface Version { title: string; stylePrompt: string; lyrics: string }
type Slot = 'A' | 'B'

interface Props {
  user: any
  /** 가사 초안은 AI 기능이다 — 열려 있지 않으면 안내만 보인다 */
  canUseAi: boolean
  /** 밀리크레딧. 모르면 null */
  draftPrice: number | null
  musicPrice: number | null
  onCreate: (draft: EasyDraft) => void
  onSwitchDetail: () => void
}

const fieldClass = 'w-full bg-[#0a0a0a] border border-[#1f1f1f] rounded-lg px-3 py-2 text-[13px] text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-primary/60'

function chipClass(on: boolean) {
  return `px-3 py-1.5 rounded-full border text-[13px] font-semibold cursor-pointer transition-colors motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-primary/60 ${on ? 'bg-primary/15 border-primary/60 text-primary' : 'bg-[#161616] border-[#232323] text-zinc-300 hover:border-zinc-600'}`
}

export default function EasyCreate({ user, canUseAi, draftPrice, musicPrice, onCreate, onSwitchDetail }: Props) {
  const [mode, setMode] = useState<'chat' | 'quick'>('chat')
  const [phase, setPhase] = useState<'write' | 'drafting' | 'review'>('write')
  const [request, setRequest] = useState('')
  // 서버 렌더와 날짜가 어긋나지 않도록 마운트 뒤에 오늘 날짜로 고른다
  const [examples, setExamples] = useState<string[]>([])
  useEffect(() => { setExamples(pickEasyPrompts()) }, [])
  const [genre, setGenre] = useState<string>('')
  const [vocal, setVocal] = useState<string>('')
  const [error, setError] = useState('')
  const [drafts, setDrafts] = useState<Record<Slot, Version> | null>(null)
  const [slot, setSlot] = useState<Slot>('A')
  const inFlight = useRef(false)

  const vocalInfo = EASY_VOCALS.find((v) => v.label === vocal)
  const genreInfo = EASY_GENRES.find((g) => g.label === genre)
  const priceTag = (m: number | null) => (typeof m === 'number' ? `✦${formatPriceCredits(m)}` : '유료')

  const writeDraft = async () => {
    if (inFlight.current) return
    const text = request.trim()
    if (!text) { setError('어떤 노래를 만들지 한 줄로 적어 주세요.'); return }
    inFlight.current = true
    setError('')
    setPhase('drafting')
    try {
      const theme = vocalInfo ? `${text}\nPreferred vocal (describe it inside the style prompt): ${vocalInfo.en}` : text
      const res = await fetch(withBase('/api/generate-lyrics'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme, genre: genreInfo?.en ?? 'Pop', language: '한국어', guideText: '' }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.versionA && data.versionB) {
        setDrafts({ A: { ...data.versionA }, B: { ...data.versionB } })
        setSlot('A')
        setPhase('review')
      } else {
        setError(res.status === 401 ? '로그인이 필요해요.' : (data?.error || '가사를 만들지 못했어요. 잠시 후 다시 시도해 주세요.'))
        setPhase('write')
      }
    } catch {
      setError('네트워크가 불안정해요. 잠시 후 다시 시도해 주세요.')
      setPhase('write')
    } finally {
      inFlight.current = false
    }
  }

  const edit = (key: keyof Version, value: string) => {
    setDrafts((d) => (d ? { ...d, [slot]: { ...d[slot], [key]: value } } : d))
  }

  const cur = drafts?.[slot]
  const canCreate = !!cur && cur.title.trim().length > 0 && cur.lyrics.trim().length >= 10 && cur.stylePrompt.trim().length > 0

  const header = (
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-[18px] font-bold text-white">간편 만들기</h2>
      <button type="button" onClick={onSwitchDetail} className="text-[12px] font-semibold text-zinc-400 hover:text-zinc-200 underline underline-offset-2 cursor-pointer">
        상세 설정으로 만들기
      </button>
    </div>
  )

  const modeTabs = (
    <div className="flex flex-wrap gap-2" role="tablist" aria-label="만드는 방법">
      <button type="button" role="tab" aria-selected={mode === 'chat'} onClick={() => setMode('chat')} className={chipClass(mode === 'chat')}>대화로 만들기</button>
      <button type="button" role="tab" aria-selected={mode === 'quick'} onClick={() => setMode('quick')} className={chipClass(mode === 'quick')}>한 줄로 만들기</button>
    </div>
  )

  if (!user) {
    return (
      <div className="w-full max-w-4xl mx-auto space-y-4">
        {header}
        <p className="text-[13px] text-zinc-400">로그인하면 한 줄만 적어도 가사와 노래를 만들 수 있어요.</p>
      </div>
    )
  }

  if (!canUseAi) {
    return (
      <div className="w-full max-w-4xl mx-auto space-y-4">
        {header}
        <p className="text-[13px] text-zinc-400">간편 만들기는 아직 준비 중이에요. 지금은 상세 설정으로 만들 수 있어요.</p>
      </div>
    )
  }

  if (mode === 'chat') {
    return (
      <div className="w-full max-w-4xl mx-auto space-y-4">
        {header}
        {modeTabs}
        <p className="text-[13px] text-zinc-400">상황·인물·분위기를 이야기하면 가사와 스타일 초안을 써 드려요. 마음에 안 드는 곳은 말로 고쳐 달라고 하세요.</p>
        <ComposeChat userId={user.id} turnPrice={draftPrice} musicPrice={musicPrice} onCreate={onCreate} />
      </div>
    )
  }

  if (phase === 'review' && drafts && cur) {
    return (
      <div className="w-full max-w-4xl mx-auto space-y-4">
        {header}
        <p className="text-[13px] text-zinc-400">가사와 스타일을 읽어 보고 마음에 안 드는 곳은 고쳐 주세요. 확인한 뒤에만 노래를 만들어요.</p>

        <div className="flex flex-wrap gap-2" role="tablist" aria-label="초안 고르기">
          {(['A', 'B'] as Slot[]).map((s) => (
            <button key={s} type="button" role="tab" aria-selected={slot === s} onClick={() => setSlot(s)} className={chipClass(slot === s)}>
              {s === 'A' ? '신나고 쉬운 느낌' : '깊고 감성적인 느낌'}
            </button>
          ))}
        </div>

        <div className="cm-panel-console bg-[#111111] border border-[#1e1e1e] rounded-xl p-4 space-y-3">
          <div className="space-y-1">
            <label htmlFor="easy-title" className="text-[13px] font-semibold text-zinc-200">제목</label>
            <input id="easy-title" className={fieldClass} maxLength={60} value={cur.title} onChange={(e) => edit('title', e.target.value)} />
          </div>
          <div className="space-y-1">
            <label htmlFor="easy-style" className="text-[13px] font-semibold text-zinc-200">스타일 <span className="font-normal text-zinc-500">(영어로 적혀요)</span></label>
            <textarea id="easy-style" rows={2} className={fieldClass} maxLength={500} value={cur.stylePrompt} onChange={(e) => edit('stylePrompt', e.target.value)} />
          </div>
          <div className="space-y-1">
            <label htmlFor="easy-lyrics" className="text-[13px] font-semibold text-zinc-200">가사</label>
            <textarea id="easy-lyrics" rows={14} className={`${fieldClass} font-mono leading-relaxed`} maxLength={3000} value={cur.lyrics} onChange={(e) => edit('lyrics', e.target.value)} />
          </div>
        </div>

        {error && <p role="alert" className="text-[12px] text-red-400">{error}</p>}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => { setPhase('write'); setDrafts(null) }}
            className="px-4 py-2 rounded-lg border border-[#232323] bg-[#161616] text-[13px] font-semibold text-zinc-300 hover:border-zinc-600 cursor-pointer inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            처음으로 돌아가 다시 쓰기
          </button>
          <button
            type="button"
            disabled={!canCreate}
            onClick={() => onCreate({ title: cur.title.trim(), style: cur.stylePrompt.trim(), lyrics: cur.lyrics.trim(), vocalGender: vocalInfo?.gender ?? '' })}
            className="flex-1 min-w-[200px] px-4 py-2 rounded-lg bg-primary text-black text-[13px] font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer inline-flex items-center justify-center gap-1.5"
          >
            이 가사로 노래 만들기 ({priceTag(musicPrice)})
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <p className="text-[12px] text-zinc-500">노래를 만들지 못하면 사용한 크레딧은 자동으로 돌려드려요.</p>
      </div>
    )
  }

  const busy = phase === 'drafting'
  return (
    <div className="w-full max-w-4xl mx-auto space-y-4">
      {header}
      {modeTabs}
      <p className="text-[13px] text-zinc-400">어떤 노래가 필요한지 한 줄만 적어 주세요. 제목·스타일·가사 초안을 만들어 드려요.</p>

      <div className="cm-panel-console bg-[#111111] border border-[#1e1e1e] rounded-xl p-4 space-y-4">
        <div className="space-y-1">
          <label htmlFor="easy-request" className="text-[13px] font-semibold text-zinc-200">어떤 노래를 만들까요?</label>
          <textarea
            id="easy-request"
            rows={3}
            maxLength={300}
            className={fieldClass}
            placeholder="예) 비 오는 날 헤어진 연인을 그리워하는 노래"
            value={request}
            disabled={busy}
            onChange={(e) => setRequest(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) writeDraft() }}
          />
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {examples.map((ex) => (
              <button key={ex} type="button" disabled={busy} onClick={() => setRequest(ex)} className="px-2.5 py-1 rounded-full border border-[#232323] bg-[#161616] text-[12px] text-zinc-400 hover:text-zinc-200 hover:border-zinc-600 cursor-pointer">
                {ex}
              </button>
            ))}
            <span className="ml-auto text-[11px] text-zinc-500 tabular-nums">{request.length}/300</span>
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-[13px] font-semibold text-zinc-200">장르 <span className="font-normal text-zinc-500">(고르지 않아도 돼요)</span></p>
          <div className="flex flex-wrap gap-2">
            {EASY_GENRES.map((g) => (
              <button key={g.label} type="button" aria-pressed={genre === g.label} disabled={busy} onClick={() => setGenre(genre === g.label ? '' : g.label)} className={chipClass(genre === g.label)}>{g.label}</button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-[13px] font-semibold text-zinc-200">목소리 <span className="font-normal text-zinc-500">(고르지 않아도 돼요)</span></p>
          <div className="flex flex-wrap gap-2">
            {EASY_VOCALS.map((v) => (
              <button key={v.label} type="button" aria-pressed={vocal === v.label} disabled={busy} onClick={() => setVocal(vocal === v.label ? '' : v.label)} className={chipClass(vocal === v.label)}>{v.label}</button>
            ))}
          </div>
        </div>
      </div>

      {error && <p role="alert" className="text-[12px] text-red-400">{error}</p>}

      <button
        type="button"
        disabled={busy || !request.trim()}
        onClick={writeDraft}
        className="w-full px-4 py-2.5 rounded-lg bg-primary text-black text-[14px] font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer inline-flex items-center justify-center gap-1.5"
      >
        <Sparkles className="w-4 h-4" />
        {busy ? '가사를 쓰는 중이에요…' : `가사 초안 받기 (${priceTag(draftPrice)})`}
      </button>
      <p className="text-[12px] text-zinc-500">초안을 받은 뒤 고치고 확인해야 노래 만들기가 시작돼요. 초안을 만들지 못하면 크레딧은 자동으로 돌려드려요.</p>
    </div>
  )
}
