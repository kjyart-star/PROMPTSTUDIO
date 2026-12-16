'use client'

/**
 * 기본(초보) 흐름 — 곡 열기 → 자동 분석·자동 적용(바로 재생) → 캐릭터 → 음량·넓이·선명도 노브 → 비교 → 내보내기.
 * 왼쪽 열 「스타일」 목록과 가운데 「스타일 · 자동」 패널. 적용된 값은 그냥 store.params 라서 전문 체인에도 그대로 보인다.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { create } from 'zustand'
import { Check, ChevronDown, ChevronRight, Library, FolderOpen, Play, Pause, Wand2, Sparkles, RotateCcw } from 'lucide-react'
import { withBase } from '@/lib/basePath'
import { SIMPLE_STYLES, GENRE_GROUPS, GENRE_PLAIN, recommendGenres, changeBars, composeChoice, imageSrc, TARGET_USE, type SimpleStyle, type TextureId } from '@/lib/mastering/compose'
import { destById, chainFor } from './destination'
import { TEMPLATES, type MasterTemplate } from '@/lib/mastering/templates'
import type { Analysis } from '@/lib/mastering/analyze'
import { Knob } from './controls'
import { useMastering } from './store'
import { withAiClean } from '@/lib/mastering/aiclean'
import { takeKeepSettings } from './handoff'
import { useUi, autoMatch, analyzeForAuto, playFromLoudest, getEngine, previewTemplate, endPreview } from './actions'
import { EqWithSpectrum } from './ModulePanel'
import type { ViewCtx } from './Shell'

// ───────────────────────── 선택 상태 ─────────────────────────

export type StylePick = { kind: 'auto' } | { kind: 'style'; id: string } | { kind: 'genre'; genre: string }

interface StyleSel {
  pick: StylePick
  character: TextureId | null
  strength: number
  set: (p: Partial<Omit<StyleSel, 'set'>>) => void
}
export const useStyleSel = create<StyleSel>(set => ({
  pick: { kind: 'auto' },
  character: null,
  strength: 70,
  set: p => set(p),
}))

export const CHARACTERS: { id: TextureId | null; label: string; help: string }[] = [
  { id: null, label: '투명', help: '색을 입히지 않고 스타일 그대로' },
  { id: 'tex-clean', label: '깔끔', help: '정리만 하고 맑게' },
  { id: 'tex-warm', label: '따뜻한 진공관', help: '저음이 살짝 두껍고 고음이 둥글게' },
  { id: 'tex-punch', label: '펀치', help: '킥·스네어가 앞으로' },
]

const genreLabel = (id: string) => TEMPLATES.find(t => t.id === id)?.label ?? id
const genreImage = (g: string) => GENRE_GROUPS.find(x => x.genres.includes(g))?.image ?? 'genre-other'

export function resolveStyle(pick: StylePick, src?: Analysis | null): SimpleStyle {
  if (pick.kind === 'style') return SIMPLE_STYLES.find(s => s.id === pick.id) ?? SIMPLE_STYLES[0]
  if (pick.kind === 'genre') return { id: `g-${pick.genre}`, title: genreLabel(pick.genre), plain: GENRE_PLAIN[pick.genre] ?? '', image: genreImage(pick.genre), genre: pick.genre, texture: null }
  const rec = src ? recommendGenres(src, 1)[0]?.id : undefined
  const g = rec ?? 'pop'
  return {
    id: 'auto', title: '자동 추천', image: genreImage(g), genre: g, texture: null,
    plain: rec ? `곡을 들어 보고 「${genreLabel(g)}」 느낌으로 골랐어요` : '곡을 들어 보고 어울리는 스타일을 골라요',
  }
}

/** 「이런 곡에 좋아요」 — 템플릿의 fit(있으면) 아니면 why */
export function fitLine(genre: string): string {
  const t = TEMPLATES.find(x => x.id === genre)
  return t?.fit ?? t?.why ?? ''
}

/** 스타일 미리듣기용 템플릿 — 적용했을 때와 같은 체인(강도·캐릭터·목표 반영) */
function previewTpl(pick: StylePick): MasterTemplate {
  const s = useMastering.getState()
  const sel = useStyleSel.getState()
  const src = activeSrc()
  const base = resolveStyle(pick, src)
  const style = { ...base, texture: sel.character ?? base.texture }
  const { tpl, params } = chainFor(style, destById(s.target.id), s.target.id, sel.strength, src)
  return { ...tpl, id: `preview:${pickKey(pick)}`, label: style.title, build: () => structuredClone(params) }
}

const pickKey = (p: StylePick) => (p.kind === 'auto' ? 'auto' : p.kind === 'style' ? p.id : `g-${p.genre}`)
const activeSrc = () => { const s = useMastering.getState(); return s.activeId ? s.srcAnalysis[s.activeId] : undefined }

/** 지금 고른 스타일·캐릭터·강도·목표로 체인을 만든다. keepGain: 리미터 게인(음량 맞춘 값)은 그대로 */
export function applyStyle(key = 'template', srcOverride?: Analysis | null, keepGain = false) {
  const s = useMastering.getState()
  const sel = useStyleSel.getState()
  const src = srcOverride ?? activeSrc()
  const base = resolveStyle(sel.pick, src)
  const style = { ...base, texture: sel.character ?? base.texture }
  const d = destById(s.target.id)
  const { params } = chainFor(style, d, s.target.id, sel.strength, src)
  // 스타일은 「AI 곡 고음 정리」(켜짐·강도)를 건드리지 않는다 — 곡을 열 때 정한 값을 지킨다
  const keepAi = withAiClean(params, s.params.bypass.aiclean ? null : s.params.aiclean.mode)
  const next = {
    ...keepAi,
    limiter: { ...params.limiter, ceiling: d ? d.tp : s.target.tp, truePeak: true, gain: keepGain ? s.params.limiter.gain : params.limiter.gain },
    listenOriginal: s.params.listenOriginal, originalTrim: s.params.originalTrim,
  }
  s.setParams(() => next, key)
  if (d) s.setTarget({ id: d.id, label: d.label, lufs: d.lufs, tp: d.tp })
  s.setTemplateId(`style:${pickKey(sel.pick)}:${style.genre}:${sel.character ?? '-'}`)
  useUi.getState().set({ templateParams: next })
}

/** 적용 → 미터 초기화 → 가장 큰 부분부터 재생 → 목표 음량에 맞춤 */
export async function oneClickMaster(src?: Analysis | null, key = 'template') {
  applyStyle(key, src)
  getEngine()?.resetMeters()
  void playFromLoudest()
  if (!activeSrc()) return
  await autoMatch()
  useUi.getState().set({ templateParams: useMastering.getState().params })
}

const isStyleApplied = (tid: string | null) => !!tid && tid.startsWith('style:')

// ───────────────────────── 왼쪽: 스타일 목록 ─────────────────────────

const autoDone = new Set<string>()

export function StyleList({ ctx }: { expanded?: boolean; ctx: ViewCtx }) {
  const pick = useStyleSel(s => s.pick)
  const activeId = useMastering(s => s.activeId)
  const src = useMastering(s => (s.activeId ? s.srcAnalysis[s.activeId] : undefined))
  const [more, setMore] = useState(false)
  const auto = useMemo(() => resolveStyle({ kind: 'auto' }, src), [src])

  // 원클릭: 곡 분석이 끝나면 한 번 자동 적용하고 바로 재생(저장된 모드와 무관하게 곡마다 1회)
  useEffect(() => {
    if (!activeId || !src || autoDone.has(activeId)) return
    autoDone.add(activeId)
    // 간단 마스터링에서 설정째 넘어온 곡은 그 설정을 덮지 않는다
    const song = useMastering.getState().tracks.find(t => t.id === activeId)?.song
    if (song && takeKeepSettings(song.id)) return
    oneClickMaster(src).catch(e => {
      console.error(e)
      useUi.getState().set({ notice: { kind: 'err', text: '자동으로 맞추지 못했어요. 스타일을 눌러 다시 시도해 주세요.' } })
    })
  }, [activeId, src])

  const choose = (p: StylePick) => {
    useStyleSel.getState().set({ pick: p })
    if (useMastering.getState().activeId) void oneClickMaster()
  }
  const isOn = (p: StylePick) => pickKey(p) === pickKey(pick)

  return (
    <div className="flex flex-col gap-1.5" aria-label="스타일">
      <div className="ms-colhead">스타일</div>
      <StyleRow img={auto.image} title="자동 추천" text={src ? auto.plain : '곡을 열면 들어 보고 골라요'} fit={src ? fitLine(auto.genre) : ''} on={isOn({ kind: 'auto' })} onClick={() => choose({ kind: 'auto' })} pick={{ kind: 'auto' }} ctx={ctx} icon />
      {SIMPLE_STYLES.map(s => (
        <StyleRow key={s.id} img={s.image} title={s.title} text={s.plain} fit={fitLine(s.genre)} on={isOn({ kind: 'style', id: s.id })} onClick={() => choose({ kind: 'style', id: s.id })} pick={{ kind: 'style', id: s.id }} ctx={ctx} />
      ))}
      <button type="button" className="ms-fold" aria-expanded={more} onClick={() => setMore(m => !m)}>
        {more ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />} 장르 더 보기
      </button>
      {more && (
        <div className="flex flex-col gap-2 px-1">
          {GENRE_GROUPS.map(g => (
            <div key={g.id}>
              <div className="text-[11px] dim mb-1">{g.title}</div>
              <div className="flex flex-wrap gap-1">
                {g.genres.map(id => (
                  <button key={id} type="button" className="ms-chipbtn" aria-pressed={isOn({ kind: 'genre', genre: id })} title={GENRE_PLAIN[id]} onClick={() => choose({ kind: 'genre', genre: id })}>{genreLabel(id)}</button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function StyleRow({ img, title, text, fit, on, onClick, icon, pick, ctx }: { img: string; title: string; text: string; fit: string; on: boolean; onClick: () => void; icon?: boolean; pick: StylePick; ctx: ViewCtx }) {
  const preview = useUi(s => s.preview)
  const hasTrack = useMastering(s => !!s.activeId)
  const playingThis = preview?.templateId === `preview:${pickKey(pick)}`
  return (
    <div className="ms-stylerow" aria-pressed={on}>
      <button type="button" className="main" onClick={onClick} aria-label={`${title} 스타일`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={withBase(imageSrc(img))} alt="" loading="lazy" />
        <span className="min-w-0 flex-1">
          <span className="t">{icon && <Sparkles className="w-3 h-3 inline mr-1 text-[var(--m-green)]" />}{title}{on && <Check className="w-3.5 h-3.5 inline ml-1 text-[var(--m-green)]" />}</span>
          <span className="d">{text}</span>
          {fit && <span className="f">이런 곡에 좋아요: {fit}</span>}
        </span>
      </button>
      <div className="flex items-center gap-1 pl-[64px] pb-1.5 pr-1.5">
        <button type="button" className="ms-btn" style={{ height: 24 }} disabled={!hasTrack} aria-label={playingThis ? `${title} 미리듣기 멈추기` : `${title} 미리듣기`}
          title="곡에서 가장 큰 10초를 이 스타일로 바로 들려줘요(적용은 안 돼요)"
          onClick={() => { if (playingThis) { endPreview(false); ctx.engine.pause() } else { ctx.setListenMode('b'); void previewTemplate(previewTpl(pick)) } }}>
          {playingThis ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />} {playingThis ? '멈추기' : '미리듣기'}
        </button>
        {playingThis && (
          <div className="ms-seg" role="group" aria-label="미리듣기 비교">
            <button type="button" aria-pressed={ctx.compare === 'a'} onClick={() => ctx.setListenMode('a')} title="원본(같은 크기로 맞춰)">원본</button>
            <button type="button" aria-pressed={ctx.compare === 'b'} onClick={() => ctx.setListenMode('b')}>적용</button>
          </div>
        )}
      </div>
    </div>
  )
}

// ───────────────────────── 가운데: 스타일 · 자동 ─────────────────────────

export function StyleCenter({ ctx }: { ctx: ViewCtx }) {
  const active = useMastering(s => s.tracks.find(t => t.id === s.activeId) ?? null)
  const target = useMastering(s => s.target)
  const params = useMastering(s => s.params)
  const setParams = useMastering(s => s.setParams)
  const tplParams = useUi(s => s.templateParams)
  const [hint, setHint] = useState<'lufs' | 'width' | 'excite' | 'eq'>('lufs')
  const lufsTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (lufsTimer.current) clearTimeout(lufsTimer.current) }, [])

  if (!active) {
    return (
      <div className="ms-empty">
        <h2>마스터링할 곡을 열어 주세요</h2>
        <p className="dim">보관함의 곡이나 이 컴퓨터의 파일(WAV·MP3)을 열면 곡을 들어 보고 바로 맞춰 들려줘요. 원곡은 바뀌지 않아요.</p>
        <div className="flex flex-wrap gap-2 justify-center">
          <button type="button" className="ms-bigbtn" onClick={ctx.openLibrary}><Library className="w-4 h-4" /> 보관함에서 고르기</button>
          <button type="button" className="ms-ghost" onClick={ctx.openFile}><FolderOpen className="w-4 h-4" /> 파일 열기</button>
        </div>
      </div>
    )
  }

  const setLufs = (v: number) => {
    const t = useMastering.getState().target
    useMastering.getState().setTarget({ ...t, id: 'custom', label: '직접 지정', lufs: v })
    if (lufsTimer.current) clearTimeout(lufsTimer.current)
    lufsTimer.current = setTimeout(() => { if (activeSrc()) void autoMatch() }, 300)
  }
  const exciteNow = params.bypass.saturation ? 0 : Math.max(0, Math.min(100, Math.round(params.saturation.drive / 0.12)))
  const setExcite = (v: number) => setParams(p => {
    const prevBoost = exciteNow * 0.02
    const hmf = { ...p.eq.hmf, on: true, gain: Math.round((p.eq.hmf.gain - prevBoost + v * 0.02) * 100) / 100 }
    if (v <= 0) return { ...p, bypass: { ...p.bypass, saturation: true }, eq: { ...p.eq, hmf } }
    return { ...p, bypass: { ...p.bypass, saturation: false, eq: false }, saturation: { ...p.saturation, mode: 'transformer', drive: Math.round(v * 0.12 * 100) / 100, mix: Math.round(30 + v * 0.3) }, eq: { ...p.eq, hmf } }
  }, 'excite')
  const setBand = (k: 'lf' | 'mf' | 'hf', v: number) => setParams(p => ({ ...p, bypass: { ...p.bypass, eq: false }, eq: { ...p.eq, [k]: { ...p.eq[k], on: true, gain: v } } }), 'slot:eq')

  const dest = destById(target.id)
  const bgmMidOn = params.eq.mf.on && Math.abs(params.eq.mf.freq - 2000) < 1 && params.eq.mf.gain <= -2
  const toggleBgmMid = () => setParams(p => ({ ...p, bypass: { ...p.bypass, eq: false }, eq: { ...p.eq, mf: bgmMidOn ? { ...p.eq.mf, gain: 0 } : { ...p.eq.mf, on: true, freq: 2000, gain: -2 } } }), 'bgm-mid')

  const HINTS = {
    lufs: '목표 음량 — 올리면 소리가 커지고 강약 차이는 줄어들어요',
    width: '소리 넓이 — 100%가 원래 그대로예요. 너무 넓히면 모노에서 소리가 빠져요',
    excite: '선명하게 — 배음을 더해 또렷하게 해요. 높이면 거칠어져요',
    eq: '저음·중음·고음 — 위 그래프의 점을 끌거나 노브로 조금씩 다듬어요',
  }
  const over = (k: keyof typeof HINTS) => ({ onPointerEnter: () => setHint(k), onFocus: () => setHint(k) })

  return (
    <div className="ms-stage">
      {dest?.bgmMode && (
        <div className="ms-note" role="note">
          <span className="min-w-0">대사와 섞일 음악이라 강약을 넓게 두고 중음을 살짝 비워요</span>
          <button type="button" className="ms-btn" aria-pressed={bgmMidOn} onClick={toggleBgmMid} title="2 kHz 근처를 2 dB 낮춰 말소리 자리를 비워요"
            style={bgmMidOn ? { color: 'var(--m-green)', borderColor: 'var(--m-green-dim)' } : undefined}>중음 비우기</button>
        </div>
      )}

      <section className="ms-card" aria-label="직접 다듬기">
        <div className="ms-cardhead">
          <span className="ms-rowlabel">스펙트럼 · 직접 다듬기(EQ)</span>
          <span className="ms-legend"><i style={{ background: 'var(--m-dim)' }} />처리 전<i style={{ background: 'var(--m-green)' }} />처리 후</span>
        </div>
        <div className="ms-spec"><EqWithSpectrum p={params} set={fn => setParams(fn, 'slot:eq')} engine={ctx.engine} /></div>
      </section>

      <section className="ms-card ms-kstrip" aria-label="주요 조절">
        <div className="ms-kcell main" {...over('lufs')}>
          <Knob label="목표 음량" value={target.lufs} min={-20} max={-6} def={-14} step={0.5} unit="LUFS" size={64} color="var(--m-green)" onChange={setLufs} />
        </div>
        <div className="ms-kcell wide" {...over('width')}>
          <Knob label="소리 넓이" value={params.stereo.width} min={0} max={200} def={100} step={1} unit="%" size={52} color="#b07be8"
            onChange={v => setParams(p => ({ ...p, bypass: { ...p.bypass, stereo: false }, stereo: { ...p.stereo, width: v } }), 'slot:stereo')} />
          <div className="side">
            <Correlation ctx={ctx} />
            <button type="button" className="ms-btn" aria-pressed={ctx.mono} onClick={() => ctx.setMono(!ctx.mono)}
              title="스피커로 가는 소리만 한 채널로 합쳐 들려줘요. 내보내기엔 영향 없어요"
              style={ctx.mono ? { color: 'var(--m-amber)', borderColor: 'var(--m-amber)' } : undefined}>모노로 확인</button>
          </div>
        </div>
        <div className="ms-kcell" {...over('excite')}>
          <Knob label="선명하게" value={exciteNow} min={0} max={100} def={0} step={1} unit="%" size={52} color="var(--m-amber)" onChange={setExcite} />
        </div>
        <div className="ms-kcell" {...over('eq')}>
          <Knob label="저음" value={params.eq.lf.gain} min={-6} max={6} def={0} step={0.5} unit="dB" size={52} bipolar color="var(--m-blue)" onChange={v => setBand('lf', v)} />
        </div>
        <div className="ms-kcell" {...over('eq')}>
          <Knob label="중음" value={params.eq.mf.gain} min={-6} max={6} def={0} step={0.5} unit="dB" size={52} bipolar color="var(--m-blue)" onChange={v => setBand('mf', v)} />
        </div>
        <div className="ms-kcell" {...over('eq')}>
          <Knob label="고음" value={params.eq.hf.gain} min={-6} max={6} def={0} step={0.5} unit="dB" size={52} bipolar color="var(--m-blue)" onChange={v => setBand('hf', v)} />
        </div>
        <div className="ms-hintline">
          <p>{HINTS[hint]}</p>
          <button type="button" className="ms-btn" disabled={!tplParams}
            title="직접 바꾼 값을 모두 버리고 마지막 템플릿 적용 결과로"
            onClick={() => tplParams && setParams(p => ({ ...structuredClone(tplParams), listenOriginal: p.listenOriginal, originalTrim: p.originalTrim }), 'template')}>
            <RotateCcw className="w-4 h-4" /> 전부 템플릿 값으로
          </button>
        </div>
      </section>

      {ctx.expanded && <ChangeCard />}
    </div>
  )
}

/** 왼쪽 맨 위 — 지금 적용된 스타일과 「다시 분석」「템플릿 값으로」 */
export function AutoCard() {
  const hasTrack = useMastering(s => !!s.activeId)
  const src = useMastering(s => (s.activeId ? s.srcAnalysis[s.activeId] : undefined))
  const templateId = useMastering(s => s.templateId)
  const busy = useUi(s => s.busy)
  const loopOn = useUi(s => s.loopOn)
  const { pick, character, strength } = useStyleSel()
  const [str, setStr] = useState(strength)
  const strTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (strTimer.current) clearTimeout(strTimer.current) }, [])
  if (!hasTrack) return null
  const style = resolveStyle(pick, src)
  const setStrength = (v: number) => {
    setStr(v)
    if (strTimer.current) clearTimeout(strTimer.current)
    strTimer.current = setTimeout(() => { useStyleSel.getState().set({ strength: v }); applyStyle('template', undefined, true) }, 150)
  }
  const setCharacter = (c: TextureId | null) => {
    useStyleSel.getState().set({ character: c })
    applyStyle('template', undefined, true)
  }
  const reanalyze = async () => {
    const a = await analyzeForAuto()
    if (a) await oneClickMaster(a, 'automaster')
  }
  return (
    <section className="ms-card ms-auto" aria-label="자동 맞춤">
      <div className="ms-cardhead">
        <span className="ms-rowlabel">자동 맞춤</span>
        <span className="ms-state">{isStyleApplied(templateId) ? <><Check className="w-3 h-3" /> 적용됨</> : '고른 스타일'}</span>
      </div>
      <div className="who">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={withBase(imageSrc(style.image))} alt="" />
        <div className="min-w-0">
          <h2>{style.title}</h2>
          <p>{style.plain}</p>
        </div>
      </div>
      <section aria-label="캐릭터">
        <div className="ms-rowlabel">캐릭터</div>
        <div className="flex flex-wrap gap-1.5">
          {CHARACTERS.map(c => (
            <button key={c.label} type="button" className="ms-chipbtn" aria-pressed={character === c.id} title={c.help} onClick={() => setCharacter(c.id)}>{c.label}</button>
          ))}
        </div>
      </section>
      <section aria-label="강도">
        <div className="flex items-baseline justify-between">
          <label htmlFor="ms-strength" className="ms-rowlabel">강도</label>
          <span className="mono ms-bigval">{str}%</span>
        </div>
        <input id="ms-strength" type="range" min={0} max={100} step={1} value={str} onChange={e => setStrength(Number(e.target.value))} className="w-full accent-[var(--m-green)]"
          title="원본(0%)과 템플릿(100%) 사이 — 음량 목표는 그대로" />
        <p className="ms-hint">0%는 원본 그대로, 100%는 템플릿 그대로예요</p>
      </section>
      <button type="button" className="ms-btn go" disabled={!!busy} onClick={reanalyze}
        title={loopOn ? '반복 구간을 다시 들어 보고 그 부분 기준으로 맞춰요' : '곡을 다시 들어 보고 스타일·목표 음량에 맞춰요'}>
        <Wand2 className="w-4 h-4" /> 다시 분석해서 맞추기{loopOn ? ' (반복 구간 기준)' : ''}
      </button>
    </section>
  )
}

/** 전후 변화 — 이 스타일·용도가 음량·밝기·넓이를 어느 쪽으로 옮기는지 */
export function ChangeCard() {
  const hasTrack = useMastering(s => !!s.activeId)
  const src = useMastering(s => (s.activeId ? s.srcAnalysis[s.activeId] : undefined))
  const target = useMastering(s => s.target)
  const { pick, character } = useStyleSel()
  if (!hasTrack) return null
  const style = resolveStyle(pick, src)
  const dest = destById(target.id)
  const bars = changeBars(composeChoice({ use: dest?.useId ?? TARGET_USE[target.id] ?? 'use-stream', genre: style.genre, texture: character ?? style.texture }), src)
  return (
    <section className="ms-meterbox" aria-label="비교">
      <div className="ms-rowlabel">전후 변화</div>
      <ChangeBars bars={bars} />
    </section>
  )
}

function Correlation({ ctx }: { ctx: ViewCtx }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let raf = 0, last = 0
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      if (now - last < 150) return
      last = now
      const m = ctx.engine.meters
      const el = ref.current
      if (!el) return
      if (!m || ctx.engine.paused) { el.textContent = '—'; el.style.color = 'var(--m-dim)'; return }
      const c = m.correlation
      el.textContent = (c > 0 ? '+' : '') + c.toFixed(2)
      el.style.color = c >= 0.5 ? 'var(--m-green)' : c >= 0 ? 'var(--m-amber)' : 'var(--m-red)'
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [ctx.engine])
  return (
    <div className="text-[11px]" title="상관도 — +1 가까우면 모노에서도 안전, 0 아래면 모노에서 소리가 빠져요">
      <span className="dim">상관도 </span><span ref={ref} className="mono text-[13px]">—</span>
    </div>
  )
}

function ChangeBars({ bars: b }: { bars: { loud: number; bright: number; width: number } }) {
  const rows: [string, number, number, string][] = [
    ['음량', b.loud, 12, b.loud > 0.5 ? '커져요' : b.loud < -0.5 ? '작아져요' : '그대로'],
    ['밝기', b.bright, 4, b.bright > 0.3 ? '밝아져요' : b.bright < -0.3 ? '부드러워져요' : '그대로'],
    ['넓이', b.width, 40, b.width > 3 ? '넓어져요' : b.width < -3 ? '좁아져요' : '그대로'],
  ]
  return (
    <div className="grid gap-1.5" style={{ gridTemplateColumns: '36px 1fr 72px' }} aria-label="전후 변화">
      {rows.map(([k, v, max, word]) => {
        const t = Math.max(-1, Math.min(1, v / max))
        return (
          <React.Fragment key={k}>
            <span className="text-[11px] dim">{k}</span>
            <div className="ms-bar self-center"><span className="mid" /><span className="v" style={{ left: t >= 0 ? '50%' : `${50 + t * 50}%`, width: `${Math.abs(t) * 50}%`, background: t >= 0 ? 'var(--m-green)' : 'var(--m-blue)' }} /></div>
            <span className="text-[11px] text-right">{word}</span>
          </React.Fragment>
        )
      })}
    </div>
  )
}
