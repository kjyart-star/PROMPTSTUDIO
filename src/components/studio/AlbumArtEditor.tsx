'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  EXPORT_FALLBACK_SIZE, EXPORT_SIZE, FILTERS, FONTS, TEXT_POSITIONS,
  defaultCover, fitJpeg, hitText, renderCover,
  type CoverState, type TextBounds, type TextLayer,
} from '@/lib/studio/albumArtCanvas'

const PREVIEW = 720
const MAX_COVER_BYTES = 5 * 1024 * 1024
const SWATCHES = ['#ffffff', '#111111', '#ffd54a', '#ff6b9a', '#5ee6d0', '#8ab4ff']

type Img = { source: HTMLImageElement; w: number; h: number }

const row = 'flex flex-wrap items-center gap-2'
const chip = (on: boolean) => `px-2.5 py-1 rounded-full border text-[11px] font-bold cursor-pointer ${on ? 'bg-primary/15 border-primary/60 text-primary' : 'bg-[#161616] border-[#232323] text-zinc-300 hover:border-zinc-600'}`
const btn = 'px-3 py-1.5 rounded-lg border border-[#262626] text-xs font-bold text-zinc-300 cursor-pointer hover:border-zinc-500 disabled:opacity-40'
const input = 'w-full rounded-lg bg-[#0a0a0a] border border-[#1a1a1a] px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-primary/60'

function loadImage(src: string): Promise<Img> {
  return new Promise((resolve, reject) => {
    const im = new Image()
    im.crossOrigin = 'anonymous'
    im.onload = () => resolve({ source: im, w: im.naturalWidth, h: im.naturalHeight })
    im.onerror = () => reject(new Error('load'))
    im.src = src
  })
}

function Slider({ label, value, min, max, step, onChange, fmt }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; fmt?: (v: number) => string }) {
  return (
    <label className="flex items-center gap-2 text-[11px] text-zinc-400 min-w-0">
      <span className="w-16 shrink-0">{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="flex-1 min-w-0 accent-[var(--color-primary,#c4f04a)]" aria-label={label} />
      <span className="w-10 shrink-0 text-right tabular-nums text-zinc-500">{fmt ? fmt(value) : value}</span>
    </label>
  )
}

export default function AlbumArtEditor({
  title, artist, initialImageUrl, onApply,
}: {
  title: string
  artist: string
  /** AI 로 만든 그림·기존 표지 — 있으면 배경 사진으로 시작한다 */
  initialImageUrl?: string | null
  /** 곡 표지로 적용(JPEG 파일) */
  onApply: (file: File) => Promise<void>
}) {
  const [cover, setCover] = useState<CoverState>(() => defaultCover(title, artist))
  const [img, setImg] = useState<Img | null>(null)
  const [sel, setSel] = useState<TextLayer['id']>('title')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const boundsRef = useRef<TextBounds[]>([])
  const drag = useRef<{ kind: 'text' | 'bg'; id?: TextLayer['id']; lx: number; ly: number } | null>(null)
  const blobUrl = useRef<string | null>(null)

  const useImage = useCallback(async (src: string) => {
    try {
      const loaded = await loadImage(src)
      setImg(loaded)
      setCover((c) => ({ ...c, bg: { kind: 'image', zoom: 1, ox: 0, oy: 0, fallback: '#222222' } }))
      setMsg('')
    } catch {
      setMsg('이미지를 불러오지 못했어요. 다른 이미지로 시도해 주세요.')
    }
  }, [])

  useEffect(() => { if (initialImageUrl) useImage(initialImageUrl) }, [initialImageUrl, useImage])
  useEffect(() => () => { if (blobUrl.current) URL.revokeObjectURL(blobUrl.current) }, [])

  // 글꼴을 미리 불러 둬야 캔버스에 처음부터 제대로 그려진다
  const [fontTick, setFontTick] = useState(0)
  useEffect(() => {
    const fonts = (document as any).fonts
    if (!fonts?.load) return
    Promise.all(FONTS.map((f) => fonts.load(`${f.italic ? 'italic ' : ''}${f.weight} 40px ${f.stack.split(',')[0]}`).catch(() => null))).then(() => setFontTick((n) => n + 1))
  }, [])

  useEffect(() => {
    const c = canvasRef.current
    const ctx = c?.getContext('2d', { willReadFrequently: true })
    if (!c || !ctx) return
    boundsRef.current = renderCover(ctx, PREVIEW, cover, cover.bg.kind === 'image' ? img : null)
  }, [cover, img, fontTick])

  const patchText = (id: TextLayer['id'], p: Partial<TextLayer>) =>
    setCover((c) => ({ ...c, texts: c.texts.map((t) => (t.id === id ? { ...t, ...p } : t)) }))
  const layer = cover.texts.find((t) => t.id === sel)!

  const onFile = (f: File | undefined) => {
    if (!f) return
    if (!/^image\/(png|jpe?g|webp)$/.test(f.type)) { setMsg('PNG · JPG · WEBP 이미지만 쓸 수 있어요.'); return }
    if (blobUrl.current) URL.revokeObjectURL(blobUrl.current)
    blobUrl.current = URL.createObjectURL(f)
    useImage(blobUrl.current)
  }

  // ── 끌어 옮기기: 글자 위에서는 글자, 그 밖에서는 사진 위치 ──
  const toCanvas = (e: React.PointerEvent) => {
    const r = (e.currentTarget as HTMLCanvasElement).getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * PREVIEW, y: ((e.clientY - r.top) / r.height) * PREVIEW }
  }
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = toCanvas(e)
    const id = hitText(boundsRef.current, p.x, p.y)
    if (id) { setSel(id); drag.current = { kind: 'text', id, lx: p.x, ly: p.y } }
    else if (cover.bg.kind === 'image') drag.current = { kind: 'bg', lx: p.x, ly: p.y }
    else return
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current
    if (!d) return
    const p = toCanvas(e)
    const dx = p.x - d.lx, dy = p.y - d.ly
    d.lx = p.x; d.ly = p.y
    if (d.kind === 'text' && d.id) {
      setCover((c) => ({ ...c, texts: c.texts.map((t) => (t.id === d.id ? { ...t, x: Math.min(1, Math.max(0, t.x + dx / PREVIEW)), y: Math.min(1, Math.max(0, t.y + dy / PREVIEW)) } : t)) }))
    } else {
      if (img) {
        const side = Math.min(img.w, img.h) / Math.min(4, Math.max(1, cover.bg.kind === 'image' ? cover.bg.zoom : 1))
        const rx = (img.w - side) / 2, ry = (img.h - side) / 2
        setCover((c) => (c.bg.kind === 'image' ? { ...c, bg: { ...c.bg,
          ox: rx > 0 ? Math.min(1, Math.max(-1, c.bg.ox - (dx / PREVIEW) * side / rx)) : c.bg.ox,
          oy: ry > 0 ? Math.min(1, Math.max(-1, c.bg.oy - (dy / PREVIEW) * side / ry)) : c.bg.oy } } : c))
      }
    }
  }
  const up = () => { drag.current = null }

  // ── 저장 ──
  const exportCanvas = async (): Promise<HTMLCanvasElement | null> => {
    for (const size of [EXPORT_SIZE, EXPORT_FALLBACK_SIZE]) {
      try {
        const c = document.createElement('canvas')
        c.width = c.height = size
        const ctx = c.getContext('2d', { willReadFrequently: true })
        if (!ctx) continue
        renderCover(ctx, size, cover, cover.bg.kind === 'image' ? img : null)
        return c
      } catch { /* 메모리가 모자라면 더 작은 크기로 */ }
    }
    return null
  }
  const toBlob = (c: HTMLCanvasElement, type: string, q?: number) => new Promise<Blob | null>((res) => { try { c.toBlob((b) => res(b), type, q) } catch { res(null) } })

  const save = async (type: 'image/png' | 'image/jpeg') => {
    setBusy(true); setMsg('')
    try {
      const c = await exportCanvas()
      const blob = c ? await toBlob(c, type, 0.95) : null
      if (!c || !blob) { setMsg('저장하지 못했어요. 사진 주소가 막혀 있거나 기기 메모리가 모자랄 수 있어요. 사진을 직접 올려서 다시 시도해 주세요.'); return }
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `album-cover-${c.width}.${type === 'image/png' ? 'png' : 'jpg'}`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 4000)
      if (c.width < EXPORT_SIZE) setMsg(`기기 사정으로 ${c.width}×${c.width} 로 저장했어요.`)
    } finally { setBusy(false) }
  }

  const apply = async () => {
    setBusy(true); setMsg('')
    try {
      const c = await exportCanvas()
      const blob = c ? await fitJpeg((q) => toBlob(c, 'image/jpeg', q), MAX_COVER_BYTES) : null
      if (!blob) { setMsg('표지로 만들지 못했어요. 사진을 직접 올려서 다시 시도해 주세요.'); return }
      await onApply(new File([blob], 'cover.jpg', { type: 'image/jpeg' }))
    } finally { setBusy(false) }
  }

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
      <div className="space-y-2 min-w-0">
        <canvas
          ref={canvasRef} width={PREVIEW} height={PREVIEW} aria-label="앨범아트 미리보기"
          className="w-full aspect-square rounded-xl border border-[#232323] touch-none cursor-grab bg-[#0a0a0a]"
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        />
        <p className="text-[11px] text-zinc-500">글자를 끌어서 옮기고, 사진은 글자 밖을 끌어서 위치를 맞춰요.</p>
      </div>

      <div className="space-y-4 min-w-0 text-zinc-300">
        <section className="space-y-2" aria-label="배경">
          <p className="text-xs font-bold text-white">배경</p>
          <div className={row}>
            <label className={`${btn} inline-block`}>내 사진 고르기
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = '' }} />
            </label>
            <button type="button" className={chip(cover.bg.kind === 'solid')} onClick={() => setCover((c) => ({ ...c, bg: { kind: 'solid', color: c.bg.kind === 'solid' ? c.bg.color : '#1b1b2f' } }))}>단색</button>
            <button type="button" className={chip(cover.bg.kind === 'gradient')} onClick={() => setCover((c) => ({ ...c, bg: { kind: 'gradient', color: '#1d2b53', color2: '#7e2553', angle: 135 } }))}>그라데이션</button>
            {img && <button type="button" className={chip(cover.bg.kind === 'image')} onClick={() => setCover((c) => ({ ...c, bg: { kind: 'image', zoom: 1, ox: 0, oy: 0, fallback: '#222222' } }))}>사진</button>}
          </div>
          {cover.bg.kind === 'solid' && (
            <label className="flex items-center gap-2 text-[11px] text-zinc-400">색 <input type="color" value={cover.bg.color} onChange={(e) => setCover((c) => ({ ...c, bg: { kind: 'solid', color: e.target.value } }))} aria-label="배경 색" /></label>
          )}
          {cover.bg.kind === 'gradient' && (() => { const g = cover.bg; return (
            <div className="space-y-1.5">
              <div className={row}>
                <label className="flex items-center gap-1 text-[11px] text-zinc-400">시작색 <input type="color" value={g.color} onChange={(e) => setCover((c) => ({ ...c, bg: { ...g, color: e.target.value } }))} aria-label="시작 색" /></label>
                <label className="flex items-center gap-1 text-[11px] text-zinc-400">끝색 <input type="color" value={g.color2} onChange={(e) => setCover((c) => ({ ...c, bg: { ...g, color2: e.target.value } }))} aria-label="끝 색" /></label>
              </div>
              <Slider label="각도" value={g.angle} min={0} max={360} step={5} onChange={(v) => setCover((c) => ({ ...c, bg: { ...g, angle: v } }))} fmt={(v) => `${v}°`} />
            </div>
          ) })()}
          {cover.bg.kind === 'image' && (() => { const b = cover.bg; return (
            <div className="space-y-1.5">
              <Slider label="확대" value={b.zoom} min={1} max={3} step={0.05} onChange={(v) => setCover((c) => ({ ...c, bg: { ...b, zoom: v } }))} fmt={(v) => `${v.toFixed(1)}×`} />
              <Slider label="가로 위치" value={b.ox} min={-1} max={1} step={0.05} onChange={(v) => setCover((c) => ({ ...c, bg: { ...b, ox: v } }))} fmt={(v) => v.toFixed(1)} />
              <Slider label="세로 위치" value={b.oy} min={-1} max={1} step={0.05} onChange={(v) => setCover((c) => ({ ...c, bg: { ...b, oy: v } }))} fmt={(v) => v.toFixed(1)} />
            </div>
          ) })()}
          <p className="text-[11px] text-zinc-500">정사각으로 잘려요. 정사각이 아닌 사진은 가운데를 기준으로 자르고, 위치로 옮길 수 있어요.</p>
        </section>

        <section className="space-y-2" aria-label="글자">
          <p className="text-xs font-bold text-white">글자</p>
          <div className={row} role="tablist" aria-label="글자 고르기">
            {cover.texts.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={sel === t.id} className={chip(sel === t.id)} onClick={() => setSel(t.id)}>{t.id === 'title' ? '제목' : '아티스트'}</button>
            ))}
          </div>
          <textarea rows={2} maxLength={80} value={layer.text} onChange={(e) => patchText(sel, { text: e.target.value })} className={input} aria-label={sel === 'title' ? '제목 글자' : '아티스트 글자'} placeholder="줄을 바꾸려면 Enter" />
          <select value={layer.font} onChange={(e) => patchText(sel, { font: e.target.value })} className={input} aria-label="글꼴">
            {FONTS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
          </select>
          <div className={row} aria-label="글자 색">
            {SWATCHES.map((c) => (
              <button key={c} type="button" aria-label={`글자 색 ${c}`} aria-pressed={layer.color === c} onClick={() => patchText(sel, { color: c })} className={`w-6 h-6 rounded-full border cursor-pointer ${layer.color === c ? 'border-primary ring-2 ring-primary/40' : 'border-[#333]'}`} style={{ background: c }} />
            ))}
            <input type="color" value={layer.color} onChange={(e) => patchText(sel, { color: e.target.value })} aria-label="글자 색 직접 고르기" />
            <label className="flex items-center gap-1 text-[11px] text-zinc-400 cursor-pointer"><input type="checkbox" checked={layer.shadow} onChange={(e) => patchText(sel, { shadow: e.target.checked })} /> 그림자</label>
          </div>
          <Slider label="크기" value={layer.size} min={0.03} max={0.22} step={0.005} onChange={(v) => patchText(sel, { size: v })} fmt={(v) => `${Math.round(v * 100)}`} />
          <Slider label="회전" value={layer.rotation} min={-90} max={90} step={1} onChange={(v) => patchText(sel, { rotation: v })} fmt={(v) => `${v}°`} />
          <div className={row} aria-label="위치 고르기">
            {TEXT_POSITIONS.map((p) => (
              <button key={p.key} type="button" className={chip(false)} onClick={() => patchText(sel, { x: p.x, y: p.y })}>{p.label}</button>
            ))}
          </div>
        </section>

        <section className="space-y-2" aria-label="필터">
          <p className="text-xs font-bold text-white">필터와 질감</p>
          <div className={row}>
            {FILTERS.map((f) => <button key={f.key} type="button" aria-pressed={cover.filter === f.key} className={chip(cover.filter === f.key)} onClick={() => setCover((c) => ({ ...c, filter: f.key }))}>{f.label}</button>)}
          </div>
          <Slider label="필름 그레인" value={cover.grain} min={0} max={1} step={0.05} onChange={(v) => setCover((c) => ({ ...c, grain: v }))} fmt={(v) => `${Math.round(v * 100)}`} />
          <Slider label="비네트" value={cover.vignette} min={0} max={1} step={0.05} onChange={(v) => setCover((c) => ({ ...c, vignette: v }))} fmt={(v) => `${Math.round(v * 100)}`} />
          <p className="text-[11px] text-zinc-500">필터·그레인·비네트는 배경에만 적용되고 글자는 선명하게 남아요.</p>
        </section>

        <section className={row} aria-label="저장">
          <button type="button" disabled={busy} className={btn} onClick={() => save('image/png')}>PNG 저장 (3000×3000)</button>
          <button type="button" disabled={busy} className={btn} onClick={() => save('image/jpeg')}>JPG 저장</button>
          <button type="button" disabled={busy} onClick={apply} className="px-4 py-2 rounded-xl bg-primary text-black text-xs font-extrabold cursor-pointer disabled:opacity-40">{busy ? '만드는 중…' : '곡 표지로 적용'} <span className="font-bold">무료</span></button>
        </section>
        {msg && <p role="alert" className="text-xs text-red-400">{msg}</p>}
      </div>
    </div>
  )
}
