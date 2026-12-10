/**
 * 가사 스타일 공장 — 데이터(스펙) 하나로 템플릿 하나를 만든다. 서체·색·배경·등장 모션·꾸밈이 스펙마다 다르다.
 * 노래방 하이라이트: 현재 줄의 시작~다음 줄 시작 사이에서 글자 폭 비례로 색이 채워진다(줄 시간표가 있으면 정확, 추정이면 근사).
 * 미리보기·썸네일·내보내기가 같은 draw 를 쓴다. 조정값(위치·크기·글꼴·색)은 공용 withEl 이 처리한다.
 */
import type { Box, CinemaFrame, CinemaTemplate, VizShapeId } from '../types'
import { STYLE_FONT, drawCover, drawEstimatedBadge, drawBlurBackdrop, fitText, roundRectPath, wrapLines } from '../helpers'
import { curAdj, withEl } from '../layout'
import { FONT_CATALOG, fontStack, type FontKey } from '../fontCatalog'
import { drawViz, isCircular } from '../viz'
import { fitRing, isInst, isTall, progressBar, rng, unit } from './_kit'
import { coverEl, grain, vignette } from './_scene'

export type Enter = 'none' | 'fade' | 'rise' | 'drop' | 'pop' | 'zoom' | 'slide' | 'slideR' | 'blur' | 'glitch' | 'flicker' | 'type' | 'wave'
export type Deco = 'none' | 'shadow' | 'outline' | 'neon' | 'box' | 'underline' | 'glow' | 'double'
export type Bg =
  | { k: 'grad'; c: string[]; angle?: number }
  | { k: 'blur'; dim: number }
  | { k: 'stars'; c: [string, string] }
  | { k: 'grid'; c: [string, string]; sun: string }
  | { k: 'rain'; c: [string, string] }
  | { k: 'paper'; c: string; line?: string }
  | { k: 'scan'; c: [string, string] }
  | { k: 'bokeh'; c: [string, string]; dots: string }
  | { k: 'stripes'; c: [string, string] }
  | { k: 'halftone'; c: string; dot: string }
  | { k: 'fog'; c: [string, string] }
  | { k: 'solid'; c: string }
  | { k: 'rays'; c: [string, string] }
  | { k: 'waves'; c: [string, string, string] }
  | { k: 'city'; c: [string, string]; win: string }
  | { k: 'fall'; c: [string, string]; p: string; kind: 'snow' | 'petal' }

export interface LyricStyleSpec {
  id: string; name: string; mood: string; blurb: string
  bg: Bg
  font: FontKey; weight?: number
  /** 아직 부르지 않은 글자색 · 부른 부분(하이라이트) 색 */
  ink: string; hi: string
  enter: Enter
  deco?: Deco
  /** 글자 크기 배율(기본 1) */
  size?: number
  upper?: boolean
  /** 자간(글자 크기 배율, 예: 0.06) */
  spacing?: number
  pos?: 'center' | 'low' | 'left'
  cover?: 'none' | 'circle' | 'square' | 'tilt'
  shape: VizShapeId
  /** 곡 제목 서체(없으면 가사와 같음) */
  titleFont?: FontKey
}

const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const easeOut = (k: number) => 1 - Math.pow(1 - k, 3)
const easeBack = (k: number) => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2) }
const bounce = (k: number) => { const n = 7.5625, d = 2.75; if (k < 1 / d) return n * k * k; if (k < 2 / d) { k -= 1.5 / d; return n * k * k + 0.75 } if (k < 2.5 / d) { k -= 2.25 / d; return n * k * k + 0.9375 } k -= 2.625 / d; return n * k * k + 0.984375 }

// ── 배경 ─────────────────────────────────────────────────────────
function drawBg(ctx: CanvasRenderingContext2D, f: CinemaFrame, bg: Bg) {
  const { w, h, t } = f
  const u = unit(f)
  const lin = (c: string[], x0: number, y0: number, x1: number, y1: number) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1)
    c.forEach((col, i) => g.addColorStop(c.length === 1 ? 0 : i / (c.length - 1), col))
    return g
  }
  switch (bg.k) {
    case 'grad': {
      const a = ((bg.angle ?? 160) + Math.sin(t * 0.15) * 10) * Math.PI / 180
      const dx = Math.sin(a) * w * 0.6, dy = -Math.cos(a) * h * 0.6
      ctx.fillStyle = lin(bg.c, w / 2 - dx, h / 2 - dy, w / 2 + dx, h / 2 + dy); ctx.fillRect(0, 0, w, h)
      break
    }
    case 'blur': drawBlurBackdrop(ctx, f, bg.dim); break
    case 'solid': ctx.fillStyle = bg.c; ctx.fillRect(0, 0, w, h); vignette(ctx, f, 0.35); break
    case 'stars': {
      ctx.fillStyle = lin(bg.c, 0, 0, 0, h); ctx.fillRect(0, 0, w, h)
      const r = rng(7)
      for (let i = 0; i < 140; i++) {
        const x = r() * w, y = r() * h, s = 0.4 + r() * 1.6, ph = r() * 6.28
        ctx.globalAlpha = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * (0.8 + r() * 1.5) + ph))
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, s * u / 700 * 1.4, 0, Math.PI * 2); ctx.fill()
      }
      ctx.globalAlpha = 1
      const k = (t * 0.25) % 6
      if (k < 1) { const x = w * (0.2 + 0.6 * k), y = h * (0.05 + 0.3 * k); ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = u * 0.003; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - u * 0.12, y - u * 0.06); ctx.stroke() }
      break
    }
    case 'grid': {
      ctx.fillStyle = lin(bg.c, 0, 0, 0, h * 0.62); ctx.fillRect(0, 0, w, h)
      const hy = h * 0.62, sr = u * 0.2
      ctx.fillStyle = lin([bg.sun, bg.c[1]], 0, hy - sr * 2, 0, hy); ctx.beginPath(); ctx.arc(w / 2, hy - sr * 0.4, sr, Math.PI, 0); ctx.fill()
      ctx.fillStyle = bg.c[1]; ctx.fillRect(0, hy, w, h - hy)
      ctx.strokeStyle = bg.sun; ctx.lineWidth = Math.max(1, u * 0.002); ctx.globalAlpha = 0.7
      for (let i = -12; i <= 12; i++) { ctx.beginPath(); ctx.moveTo(w / 2 + i * w * 0.012, hy); ctx.lineTo(w / 2 + i * w * 0.14, h); ctx.stroke() }
      for (let i = 0; i < 10; i++) { const p = ((i + (t * 0.5) % 1) / 10); const y = hy + (h - hy) * p * p; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke() }
      ctx.globalAlpha = 1
      break
    }
    case 'rain': {
      ctx.fillStyle = lin(bg.c, 0, 0, w, h); ctx.fillRect(0, 0, w, h)
      const r = rng(11); ctx.strokeStyle = 'rgba(200,220,255,0.35)'; ctx.lineWidth = Math.max(1, u * 0.0018)
      for (let i = 0; i < 90; i++) {
        const x0 = r() * w * 1.2, sp = 0.6 + r() * 0.9, len = u * (0.03 + r() * 0.05)
        const y = (((r() * h + t * h * 0.9 * sp) % (h + len)) + h + len) % (h + len) - len
        ctx.beginPath(); ctx.moveTo(x0 - y * 0.15, y); ctx.lineTo(x0 - y * 0.15 - len * 0.15, y + len); ctx.stroke()
      }
      break
    }
    case 'paper': {
      ctx.fillStyle = bg.c; ctx.fillRect(0, 0, w, h)
      if (bg.line) { ctx.strokeStyle = bg.line; ctx.lineWidth = Math.max(1, u * 0.002); for (let y = u * 0.12; y < h; y += u * 0.07) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke() } }
      grain(ctx, f, 0.1); vignette(ctx, f, 0.18, [60, 40, 20])
      break
    }
    case 'scan': {
      ctx.fillStyle = lin(bg.c, 0, 0, 0, h); ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; const st = Math.max(2, u * 0.006); for (let y = 0; y < h; y += st * 2) ctx.fillRect(0, y, w, st)
      const by = ((t * 0.12) % 1.3 - 0.15) * h; ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(0, by, w, u * 0.1)
      vignette(ctx, f, 0.55)
      break
    }
    case 'bokeh': {
      ctx.fillStyle = lin(bg.c, 0, 0, w, h); ctx.fillRect(0, 0, w, h)
      const r = rng(23)
      for (let i = 0; i < 16; i++) {
        const x = (r() * w + Math.sin(t * 0.2 + i) * u * 0.04), y = (r() * h + Math.cos(t * 0.17 + i * 2) * u * 0.04), rad = u * (0.05 + r() * 0.12)
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, bg.dots); g.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.globalAlpha = 0.12 + r() * 0.22; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill()
      }
      ctx.globalAlpha = 1
      break
    }
    case 'stripes': {
      ctx.fillStyle = bg.c[0]; ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = bg.c[1]; const sw = u * 0.12, off = (t * u * 0.04) % (sw * 2)
      ctx.save(); ctx.translate(w / 2, h / 2); ctx.rotate(-0.5); const R = Math.hypot(w, h)
      for (let x = -R + off; x < R; x += sw * 2) ctx.fillRect(x, -R, sw, R * 2)
      ctx.restore()
      break
    }
    case 'halftone': {
      ctx.fillStyle = bg.c; ctx.fillRect(0, 0, w, h); ctx.fillStyle = bg.dot
      const st = u * 0.05
      for (let y = st / 2; y < h; y += st) for (let x = st / 2 + ((Math.round(y / st) % 2) * st) / 2; x < w; x += st) {
        const d = Math.hypot(x - w / 2, y - h / 2) / (Math.hypot(w, h) / 2)
        const rad = st * 0.42 * clamp(d * 1.15 + 0.08 * Math.sin(t + x * 0.01), 0.04, 1)
        ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill()
      }
      break
    }
    case 'fog': {
      ctx.fillStyle = lin(bg.c, 0, 0, 0, h); ctx.fillRect(0, 0, w, h)
      for (let i = 0; i < 5; i++) {
        const x = w * (0.1 + 0.2 * i) + Math.sin(t * 0.1 + i * 2) * w * 0.1, y = h * (0.55 + 0.1 * Math.sin(i)), rad = u * 0.5
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, 'rgba(190,200,200,0.22)'); g.addColorStop(1, 'rgba(190,200,200,0)')
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
      }
      const fl = Math.sin(t * 13) * Math.sin(t * 7.3) > 0.82 ? 0.12 : 0
      vignette(ctx, f, 0.7 - fl, [0, 0, 0])
      break
    }
    case 'rays': {
      ctx.fillStyle = bg.c[0]; ctx.fillRect(0, 0, w, h)
      ctx.save(); ctx.translate(w / 2, h * 0.5); ctx.rotate(t * 0.05); ctx.fillStyle = bg.c[1]; const R = Math.hypot(w, h)
      for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, a, a + Math.PI / 18); ctx.closePath(); ctx.fill() }
      ctx.restore()
      break
    }
    case 'waves': {
      ctx.fillStyle = bg.c[0]; ctx.fillRect(0, 0, w, h)
      for (let l = 0; l < 3; l++) {
        ctx.fillStyle = bg.c[Math.min(2, l === 0 ? 1 : l === 1 ? 2 : 1)]; ctx.globalAlpha = 0.55 + l * 0.15
        ctx.beginPath(); ctx.moveTo(0, h)
        for (let x = 0; x <= w; x += w / 40) ctx.lineTo(x, h * (0.62 + l * 0.11) + Math.sin(x / (u * 0.25) + t * (0.6 + l * 0.3) + l) * u * 0.035)
        ctx.lineTo(w, h); ctx.closePath(); ctx.fill()
      }
      ctx.globalAlpha = 1
      break
    }
    case 'city': {
      ctx.fillStyle = lin(bg.c, 0, 0, 0, h); ctx.fillRect(0, 0, w, h)
      const r = rng(31); let x = 0
      while (x < w) {
        const bw = u * (0.05 + r() * 0.08), bh = h * (0.15 + r() * 0.3)
        ctx.fillStyle = 'rgba(8,8,16,0.92)'; ctx.fillRect(x, h - bh, bw, bh)
        for (let wy = h - bh + u * 0.02; wy < h - u * 0.02; wy += u * 0.035) for (let wx = x + u * 0.01; wx < x + bw - u * 0.015; wx += u * 0.025) {
          if (r() > 0.55) { ctx.globalAlpha = 0.5 + 0.5 * Math.abs(Math.sin(t * 0.3 + wx * 0.1 + wy)); ctx.fillStyle = bg.win; ctx.fillRect(wx, wy, u * 0.012, u * 0.016) }
        }
        ctx.globalAlpha = 1; x += bw + u * 0.004
      }
      break
    }
    case 'fall': {
      ctx.fillStyle = lin(bg.c, 0, 0, 0, h); ctx.fillRect(0, 0, w, h)
      const r = rng(41); ctx.fillStyle = bg.p
      for (let i = 0; i < 70; i++) {
        const sp = 0.05 + r() * 0.08, sz = u * (0.004 + r() * (bg.kind === 'petal' ? 0.012 : 0.007)), ph = r() * 6.28, x0 = r() * w
        const y = ((r() + t * sp) % 1) * (h + 40) - 20, x = x0 + Math.sin(t * 0.7 + ph) * u * 0.03
        ctx.globalAlpha = 0.4 + r() * 0.5
        if (bg.kind === 'petal') { ctx.beginPath(); ctx.ellipse(x, y, sz * 1.6, sz, ph + t * 0.5, 0, Math.PI * 2); ctx.fill() } else { ctx.beginPath(); ctx.arc(x, y, sz, 0, Math.PI * 2); ctx.fill() }
      }
      ctx.globalAlpha = 1
      break
    }
  }
}

// ── 글자 한 줄(노래방 하이라이트 + 등장 모션 + 꾸밈) ─────────────────────
interface RowOpts {
  font: string; weight: number; size: number; ink: string; hi: string; deco: Deco; enter: Enter
  k: number; t: number; spacing: number; prog: number; align: CanvasTextAlign; alpha: number; upper: boolean
}
function applyFont(ctx: CanvasRenderingContext2D, o: { weight: number; size: number; font: string }) { ctx.font = `${o.weight} ${o.size}px ${o.font}` }

function paintGlyphs(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, o: RowOpts, color: string, dy: (i: number) => number, chars: boolean, upto: number) {
  if (!chars && o.spacing === 0) { ctx.fillStyle = color; ctx.fillText(text, x, y); return }
  // 글자별 그리기(자간·파도·타자). x 는 left 기준
  let cx = x
  const arr = Array.from(text)
  for (let i = 0; i < arr.length; i++) {
    const ch = arr[i]
    if (i < upto) { ctx.fillStyle = color; ctx.fillText(ch, cx, y + dy(i)) }
    cx += ctx.measureText(ch).width + o.size * o.spacing
  }
}

function rowWidth(ctx: CanvasRenderingContext2D, text: string, o: RowOpts) {
  if (o.spacing === 0) return ctx.measureText(text).width
  let w = 0; for (const ch of Array.from(text)) w += ctx.measureText(ch).width + o.size * o.spacing
  return w - o.size * o.spacing
}

function drawRow(ctx: CanvasRenderingContext2D, textRaw: string, cx: number, cy: number, o: RowOpts) {
  const text = o.upper ? textRaw.toUpperCase() : textRaw
  ctx.save()
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.lineJoin = 'round'
  applyFont(ctx, o)
  const tw = rowWidth(ctx, text, o)
  const x0 = o.align === 'center' ? cx - tw / 2 : o.align === 'right' ? cx - tw : cx
  const e = easeOut(o.k)
  let dx = 0, dy = 0, sc = 1, a = o.alpha, blur = 0
  switch (o.enter) {
    case 'fade': a *= e; break
    case 'rise': dy = (1 - e) * o.size * 0.7; a *= e; break
    case 'drop': dy = -(1 - bounce(o.k)) * o.size * 1.5; a *= Math.min(1, o.k * 4); break
    case 'pop': sc = 0.55 + 0.45 * easeBack(o.k); a *= Math.min(1, o.k * 4); break
    case 'zoom': sc = 1.6 - 0.6 * e; a *= e; break
    case 'slide': dx = -(1 - e) * tw * 0.25; a *= e; break
    case 'slideR': dx = (1 - e) * tw * 0.25; a *= e; break
    case 'blur': blur = (1 - e) * o.size * 0.4; a *= e; break
    case 'flicker': a *= o.k < 1 ? (Math.floor(o.k * 12) % 2 ? 0.3 : 1) : 1; break
    case 'glitch': if (o.k < 1) { const j = Math.sin(Math.floor(o.t * 28) * 12.9898) * 43758.5453; dx = (j - Math.floor(j) - 0.5) * o.size * 0.5 * (1 - o.k) } break
    default: break
  }
  ctx.globalAlpha = clamp(a)
  ctx.translate(cx + dx, cy + dy); ctx.scale(sc, sc); ctx.translate(-cx, -cy)
  if (blur > 0.5 && 'filter' in ctx) ctx.filter = `blur(${blur}px)`
  const perChar = o.enter === 'wave' || o.enter === 'type' || o.spacing !== 0
  const n = Array.from(text).length
  const showN = o.enter === 'type' ? Math.ceil(n * clamp(o.k * 1.2)) : n
  const wy = (i: number) => (o.enter === 'wave' ? Math.sin(o.t * 5 - i * 0.6) * o.size * 0.12 * (o.k < 1 || o.prog > 0 ? 1 : 0.4) : 0)
  const pro = o.prog

  // 글자 뒤 꾸밈
  if (o.deco === 'box') { ctx.fillStyle = 'rgba(0,0,0,0.55)'; roundRectPath(ctx, x0 - o.size * 0.45, cy - o.size * 0.75, tw + o.size * 0.9, o.size * 1.5, o.size * 0.3); ctx.fill() }
  if (o.deco === 'outline') { ctx.strokeStyle = 'rgba(8,8,12,0.92)'; ctx.lineWidth = o.size * 0.16; if (perChar) { let c = x0; Array.from(text).forEach((ch, i) => { if (i < showN) ctx.strokeText(ch, c, cy + wy(i)); c += ctx.measureText(ch).width + o.size * o.spacing }) } else ctx.strokeText(text, x0, cy) }
  if (o.deco === 'shadow') { paintGlyphs(ctx, text, x0 + o.size * 0.06, cy + o.size * 0.06, o, 'rgba(0,0,0,0.65)', wy, perChar, showN) }
  if (o.deco === 'double') { paintGlyphs(ctx, text, x0 + o.size * 0.07, cy + o.size * 0.07, o, o.hi, wy, perChar, showN); ctx.globalAlpha *= 0.9 }
  if (o.enter === 'glitch' && o.k < 1) { ctx.globalAlpha = clamp(a * 0.7); paintGlyphs(ctx, text, x0 - o.size * 0.06, cy, o, '#ff2a6d', wy, perChar, showN); paintGlyphs(ctx, text, x0 + o.size * 0.06, cy, o, '#05d9e8', wy, perChar, showN); ctx.globalAlpha = clamp(a) }

  if (o.deco === 'neon' || o.deco === 'glow') { ctx.shadowColor = o.hi; ctx.shadowBlur = o.size * (o.deco === 'neon' ? 0.55 : 0.4) }
  // 아직 부르지 않은 글자
  paintGlyphs(ctx, text, x0, cy, o, o.ink, wy, perChar, showN)
  // 부른 부분(노래방): 폭 비례로 잘라서 덧칠
  if (pro > 0) {
    ctx.save()
    if (perChar) {
      const nHi = Math.floor(n * pro)
      let c = x0
      Array.from(text).forEach((ch, i) => { const cw = ctx.measureText(ch).width; if (i < nHi && i < showN) { ctx.fillStyle = o.hi; ctx.fillText(ch, c, cy + wy(i)) } c += cw + o.size * o.spacing })
    } else {
      ctx.beginPath(); ctx.rect(x0 - o.size, cy - o.size * 1.2, tw * pro + o.size, o.size * 2.4); ctx.clip()
      ctx.fillStyle = o.hi; ctx.fillText(text, x0, cy)
    }
    ctx.restore()
  }
  ctx.shadowBlur = 0
  if (o.deco === 'underline') { ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(x0, cy + o.size * 0.62, tw, Math.max(2, o.size * 0.06)); ctx.fillStyle = o.hi; ctx.fillRect(x0, cy + o.size * 0.62, tw * pro, Math.max(2, o.size * 0.06)) }
  ctx.restore()
}

// ── 템플릿 만들기 ────────────────────────────────────────────────
export function makeLyricStyle(s: LyricStyleSpec): CinemaTemplate {
  const stack = fontStack(s.font)
  const titleStack = fontStack(s.titleFont ?? s.font)
  const weight = s.weight ?? 700
  const fam = Array.from(new Set([s.font, s.titleFont].filter((k): k is FontKey => !!k && k in FONT_CATALOG)))
  return {
    id: s.id, name: s.name, blurb: s.blurb, mood: s.mood, group: 'lyric', defaultShape: s.shape, families: fam,
    draw(ctx, f) {
      const { w, h } = f
      const u = unit(f), tall = isTall(f), inst = isInst(f)
      const m = u * 0.05
      drawBg(ctx, f, s.bg)

      // 스펙트럼: 원형은 가운데 뒤, 막대형은 아래
      const circ = isCircular(f.shape)
      ctx.save(); ctx.globalAlpha = circ ? 0.55 : 0.9
      drawViz(ctx, f.shape, f.palette, f.bars, f.level, f.t, {
        bar: { x: w * 0.1, y: h * 0.865, w: w * 0.8, h: h * 0.085 },
        ring: fitRing(f, w / 2, h * 0.47, Math.min(u * 0.55, h * 0.5)),
      })
      ctx.restore()

      // 머리말: 커버 + 곡 제목 + 아티스트/타이틀 문구
      const cs = s.cover ?? 'square'
      const csz = u * (tall ? 0.15 : 0.13)
      let tx = m
      if (cs !== 'none' && !inst) {
        const b: Box = { x: m, y: m, w: csz, h: csz }
        coverEl(ctx, b, () => {
          ctx.save()
          if (cs === 'tilt') { ctx.translate(b.x + csz / 2, b.y + csz / 2); ctx.rotate(-0.06); ctx.translate(-b.x - csz / 2, -b.y - csz / 2); ctx.fillStyle = '#fff'; ctx.fillRect(b.x - csz * 0.04, b.y - csz * 0.04, csz * 1.08, csz * 1.08) }
          drawCover(ctx, f, b, cs === 'circle' ? csz / 2 : csz * 0.1)
          ctx.restore()
        })
        tx = m + csz + u * 0.025
      }
      const sub = f.trackArtist || f.headline || `${String(f.trackIndex + 1).padStart(2, '0')} / ${String(f.trackCount).padStart(2, '0')}`
      if (!inst) {
        fitText(ctx, f.trackTitle, tx, m + csz * 0.34, w - tx - m, u * 0.04 * (s.size && s.size < 0.8 ? 0.9 : 1), { font: titleStack, weight: 700, color: s.ink, baseline: 'middle', minSize: 10 })
        fitText(ctx, f.trackArtist && f.headline ? f.headline : sub, tx, m + csz * 0.72, w - tx - m, u * 0.024, { font: stack, weight: 400, color: s.ink + 'aa', baseline: 'middle', minSize: 9 })
      } else if (f.headline) {
        fitText(ctx, f.headline, w / 2, m + u * 0.02, w - m * 2, u * 0.026, { font: stack, weight: 500, color: s.ink + 'bb', align: 'center', baseline: 'middle', minSize: 9 })
      }

      // 가운데 가사(경음악이면 곡 제목을 크게)
      const maxW = w * (s.pos === 'left' ? 0.8 : 0.86)
      const align: CanvasTextAlign = s.pos === 'left' ? 'left' : 'center'
      const cx = s.pos === 'left' ? w * 0.08 : w / 2
      const cy = h * (s.pos === 'low' ? 0.66 : tall ? 0.52 : 0.5)
      const base = u * (tall ? 0.082 : 0.07) * (s.size ?? 1)
      if (inst) {
        const bw: Box = { x: cx - maxW / 2, y: cy - base * 1.5, w: maxW, h: base * 3 }
        withEl(ctx, 'lyrics', bw, () => {
          const adj = curAdj()
          const fam2 = adj?.font && adj.font !== 'auto' ? STYLE_FONT[adj.font] : f.fontStyle && f.fontStyle !== 'auto' ? STYLE_FONT[f.fontStyle] : titleStack
          const kk = clamp((f.t - 0.1) / 0.8)
          ctx.font = `${weight} ${base * 1.3}px ${fam2}`
          let size = base * 1.3
          while (ctx.measureText(f.trackTitle).width > maxW && size > 12) { size -= 2; ctx.font = `${weight} ${size}px ${fam2}` }
          drawRow(ctx, f.trackTitle, cx, cy, { font: fam2, weight, size, ink: s.ink, hi: adj?.color ?? s.hi, deco: s.deco ?? 'none', enter: s.enter, k: kk, t: f.t, spacing: s.spacing ?? 0, prog: clamp(f.t / Math.max(8, f.duration * 0.5)) * 0 + clamp(f.t / 6), align, alpha: 1, upper: !!s.upper })
          if (f.trackArtist) fitText(ctx, f.trackArtist, cx, cy + size * 1.2, maxW, size * 0.42, { font: stack, weight: 400, color: s.ink + 'bb', align, baseline: 'middle', minSize: 9 })
        })
      } else {
        paintLyrics(ctx, f, s, { cx, cy, maxW, base, align, stack, weight })
      }

      // 진행바
      progressBar(ctx, f, { x: w * 0.1, y: h - m * 1.1, w: w * 0.8, h: Math.max(2, u * 0.005) }, 'rgba(255,255,255,0.18)', false)
      if (f.lyricsEstimated && !inst) drawEstimatedBadge(ctx, f)
    },
  }
}

function paintLyrics(ctx: CanvasRenderingContext2D, f: CinemaFrame, s: LyricStyleSpec, o: { cx: number; cy: number; maxW: number; base: number; align: CanvasTextAlign; stack: string; weight: number }) {
  const lineH = o.base * 1.5
  const around = f.lyricLines === 'one' ? 0 : 1
  const bx = o.align === 'left' ? o.cx : o.cx - o.maxW / 2
  withEl(ctx, 'lyrics', { x: bx, y: o.cy - lineH * (around + 0.9), w: o.maxW, h: lineH * (around * 2 + 1.8) }, () => {
    const adj = curAdj()
    const font = adj?.font && adj.font !== 'auto' ? STYLE_FONT[adj.font] : f.fontStyle && f.fontStyle !== 'auto' ? STYLE_FONT[f.fontStyle] : o.stack
    const hi = adj?.color ?? s.hi
    const act = f.activeIndex
    const px = o.align === 'left' ? o.cx : o.cx
    const lines = f.lines
    const rowOpts = (size: number, k: number, prog: number, alpha: number, enter: Enter, deco: Deco): RowOpts => ({ font, weight: o.weight, size, ink: s.ink, hi, deco, enter, k, t: f.t, spacing: s.spacing ?? 0, prog, align: o.align, alpha, upper: !!s.upper })
    const dimInk = (size: number, y: number, text: string, alpha: number) => {
      ctx.save(); ctx.font = `${o.weight} ${size}px ${font}`
      let tt = text; while (tt.length > 2 && ctx.measureText(tt).width > o.maxW) tt = tt.slice(0, -1)
      ctx.restore()
      drawRow(ctx, tt === text ? text : tt + '…', px, y, rowOpts(size, 1, 0, alpha, 'none', 'none'))
    }
    // 현재 줄
    if (act >= 0) {
      const L = lines[act]
      const next = lines[act + 1]
      const dur = clamp((next ? next.start - L.start : 6), 1.2, 10)
      const k = clamp((f.t - L.start) / 0.5)
      const pg = clamp((f.t - L.start) / (dur * 0.92))
      ctx.save(); ctx.font = `${o.weight} ${o.base}px ${font}`
      const rows = wrapLines(ctx, s.upper ? L.text.toUpperCase() : L.text, o.maxW, 3)
      ctx.restore()
      const total = rows.reduce((a, r) => a + Array.from(r).length, 0) || 1
      let done = 0
      const blockH = rows.length * o.base * 1.25
      const y0 = o.cy - blockH / 2 + o.base * 0.62
      rows.forEach((r, i) => {
        const len = Array.from(r).length
        const rp = clamp((pg * total - done) / len)
        done += len
        drawRow(ctx, r, px, y0 + i * o.base * 1.25, rowOpts(o.base, k, rp, 1, s.enter, s.deco ?? 'none'))
      })
      if (around > 0) {
        const prev = lines[act - 1]
        if (prev) dimInk(o.base * 0.5, y0 - o.base * 1.25 - lineH * 0.35, prev.text, 0.38 * (1 - k * 0.3))
        if (next) dimInk(o.base * 0.5, y0 + (rows.length - 1) * o.base * 1.25 + o.base * 1.15, next.text, 0.5)
      }
    } else if (lines[0] && around >= 0) {
      dimInk(o.base * 0.75, o.cy, lines[0].text, 0.5)
    }
  })
}
