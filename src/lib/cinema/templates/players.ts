/**
 * 커버 플레이어 템플릿 — 커버·곡명·아티스트·진행바·스펙트럼이 한 장의 「재생기 카드」로 모인다.
 * 곡 하나 영상(쇼츠)에 어울리고, 플레이리스트에도 그대로 쓸 수 있다. 가사 영상이면 아래쪽에 현재 줄을 작게 보여 준다.
 */
import type { Box, CinemaFrame, CinemaTemplate } from '../types'
import { drawBlurBackdrop, drawCover, fitText, mmss, roundRectPath } from '../helpers'
import { withEl } from '../layout'
import { drawViz } from '../viz'
import { fitRing, isInst, isTall, lyricSlot, progressBar, unit } from './_kit'
import { coverEl, coverTones, grain, rgba, vignette } from './_scene'

const TAU = Math.PI * 2
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v)
const SKETCH = '"Nanum Pen Script", "Gaegu", "Noto Serif KR", cursive'
const ARTIST = (f: CinemaFrame) => f.trackArtist || f.headline || ''

/** 현재 가사 한 줄(가사 영상일 때만) */
function oneLine(ctx: CanvasRenderingContext2D, f: CinemaFrame, cx: number, cy: number, maxW: number, size: number, color = '#ffffff', accent?: string) {
  if (isInst(f)) return
  lyricSlot(ctx, f, { cx, cy, maxW, size, around: 0, color, accent: accent ?? f.palette.accent })
}

/** 곡명·아티스트·진행바·시간 한 묶음 */
function infoBlock(ctx: CanvasRenderingContext2D, f: CinemaFrame, o: { x: number; y: number; w: number; size: number; align?: CanvasTextAlign; ink: string; sub: string; font?: string; track?: string }) {
  const align = o.align ?? 'left'
  const ax = align === 'center' ? o.x + o.w / 2 : o.x
  fitText(ctx, f.trackTitle, ax, o.y, o.w, o.size, { font: o.font, weight: 800, color: o.ink, align, baseline: 'middle', minSize: 10 })
  const a = ARTIST(f)
  if (a) fitText(ctx, a, ax, o.y + o.size * 1.05, o.w, o.size * 0.55, { font: o.font, weight: 500, color: o.sub, align, baseline: 'middle', minSize: 9 })
  const by = o.y + o.size * (a ? 1.85 : 1.1)
  const bh = Math.max(3, o.size * 0.1)
  progressBar(ctx, f, { x: o.x, y: by, w: o.w, h: bh }, 'rgba(255,255,255,0.22)', true)
  fitText(ctx, mmss(f.t), o.x, by + bh * 3.2, o.w / 2, o.size * 0.4, { font: o.font, weight: 600, color: o.sub, baseline: 'middle' })
  fitText(ctx, mmss(f.duration), o.x + o.w, by + bh * 3.2, o.w / 2, o.size * 0.4, { font: o.font, weight: 600, color: o.sub, align: 'right', baseline: 'middle' })
  return by + bh * 3.2
}

// ── 1. 도는 LP ─────────────────────────────────────────────────
const spinLp: CinemaTemplate = {
  id: 'pl-spin-lp', name: '도는 LP', group: 'player', defaultShape: 'bars-reflect',
  blurb: '앨범 슬리브 뒤에서 판이 돌고, 아래에 곡 정보와 진행바',
  draw(ctx, f) {
    const { w, h } = f, u = unit(f), tall = isTall(f)
    drawBlurBackdrop(ctx, f, 0.62)
    const S = tall ? w * 0.6 : Math.min(h * 0.44, w * 0.3)
    const gx = w / 2 - S * 0.75, gy = tall ? h * 0.12 : h * 0.14
    const dc = { x: gx + S * 1.0, y: gy + S / 2 }, R = S * 0.5
    // 판
    ctx.save(); ctx.translate(dc.x, dc.y)
    ctx.fillStyle = '#0b0b0d'; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill()
    ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.lineWidth = 1
    for (let r = R * 0.38; r < R * 0.97; r += R * 0.045) { ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke() }
    ctx.rotate(f.t * 3.49)
    ctx.fillStyle = 'rgba(255,255,255,0.09)'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R * 0.96, -0.35, 0.05); ctx.closePath(); ctx.fill()
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R * 0.96, Math.PI - 0.35, Math.PI + 0.05); ctx.closePath(); ctx.fill()
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R * 0.34, 0, TAU); ctx.clip()
    drawCover(ctx, f, { x: -R * 0.34, y: -R * 0.34, w: R * 0.68, h: R * 0.68 })
    ctx.restore()
    ctx.fillStyle = '#0b0b0d'; ctx.beginPath(); ctx.arc(0, 0, R * 0.045, 0, TAU); ctx.fill()
    ctx.restore()
    drawViz(ctx, f.shape, f.palette, f.bars, f.level, f.t, { bar: { x: w * 0.1, y: h * 0.9, w: w * 0.8, h: h * 0.07 }, ring: fitRing(f, dc.x, dc.y, R * 2.1) })
    // 슬리브(커버)
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = S * 0.08; ctx.shadowOffsetX = S * 0.02
    ctx.fillStyle = '#000'; ctx.fillRect(gx, gy, S, S); ctx.restore()
    coverEl(ctx, { x: gx, y: gy, w: S, h: S }, () => drawCover(ctx, f, { x: gx, y: gy, w: S, h: S }, S * 0.015))
    // 정보
    const iw = tall ? w * 0.84 : Math.min(w * 0.6, u * 1.2), ix = w / 2 - iw / 2
    const iy = gy + S + (tall ? u * 0.13 : u * 0.1)
    const ey = infoBlock(ctx, f, { x: ix, y: iy, w: iw, size: u * (tall ? 0.065 : 0.05), align: 'left', ink: '#ffffff', sub: 'rgba(255,255,255,0.65)' })
    oneLine(ctx, f, w / 2, ey + u * 0.08, w * 0.86, u * 0.036)
  },
}

// ── 2. 투명 CD 케이스 ───────────────────────────────────────────
const cdCase: CinemaTemplate = {
  id: 'pl-cd-case', name: '투명 CD 케이스', group: 'player', defaultShape: 'bars-slim',
  blurb: '반짝이는 투명 케이스 속 커버와 곡 정보, 살짝 떠 있는 느낌',
  draw(ctx, f) {
    const { w, h } = f, u = unit(f), tall = isTall(f)
    drawBlurBackdrop(ctx, f, 0.5)
    const S = tall ? w * 0.7 : Math.min(h * 0.5, w * 0.34)
    const bob = Math.sin(f.t * 1.1) * u * 0.008
    const cx = tall ? w / 2 : w * 0.32, cy = (tall ? h * 0.3 : h * 0.46) + bob
    const caseW = S * 1.12, caseH = S * 1.0
    const x = cx - caseW / 2, y = cy - caseH / 2
    ctx.save(); ctx.fillStyle = 'rgba(0,0,0,0.38)'; ctx.beginPath(); ctx.ellipse(cx, y + caseH + u * 0.03, caseW * 0.5, u * 0.012, 0, 0, TAU); ctx.fill(); ctx.restore()
    // 케이스 몸통 + 책등
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = S * 0.07; ctx.shadowOffsetY = S * 0.03
    ctx.fillStyle = 'rgba(235,245,255,0.16)'; roundRectPath(ctx, x, y, caseW, caseH, S * 0.03); ctx.fill(); ctx.restore()
    ctx.fillStyle = 'rgba(10,10,14,0.55)'; roundRectPath(ctx, x, y, caseW * 0.1, caseH, S * 0.03); ctx.fill()
    const cb: Box = { x: x + caseW * 0.14, y: y + caseH * 0.06, w: caseH * 0.88, h: caseH * 0.88 }
    coverEl(ctx, cb, () => drawCover(ctx, f, cb, S * 0.01))
    // 유리 반사
    ctx.save(); roundRectPath(ctx, x, y, caseW, caseH, S * 0.03); ctx.clip()
    const g = ctx.createLinearGradient(x, y, x + caseW, y + caseH)
    g.addColorStop(0, 'rgba(255,255,255,0.32)'); g.addColorStop(0.28, 'rgba(255,255,255,0.02)'); g.addColorStop(0.55, 'rgba(255,255,255,0.0)'); g.addColorStop(0.7, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0.02)')
    ctx.fillStyle = g; ctx.fillRect(x, y, caseW, caseH)
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; const sx = x + caseW * (0.2 + 0.5 * ((f.t * 0.06) % 1)); ctx.beginPath(); ctx.moveTo(sx, y); ctx.lineTo(sx + S * 0.06, y); ctx.lineTo(sx - S * 0.1, y + caseH); ctx.lineTo(sx - S * 0.16, y + caseH); ctx.closePath(); ctx.fill()
    ctx.restore()
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = Math.max(1, S * 0.006); roundRectPath(ctx, x, y, caseW, caseH, S * 0.03); ctx.stroke()
    // 정보
    const ix = tall ? w * 0.08 : w * 0.52, iw = tall ? w * 0.84 : w * 0.4
    const iy = tall ? cy + caseH / 2 + u * 0.15 : h * 0.4
    const ey = infoBlock(ctx, f, { x: ix, y: iy, w: iw, size: u * (tall ? 0.065 : 0.058), align: 'left', ink: '#ffffff', sub: 'rgba(255,255,255,0.7)' })
    oneLine(ctx, f, ix + iw / 2, ey + u * 0.09, iw, u * 0.034)
    drawViz(ctx, f.shape, f.palette, f.bars, f.level, f.t, { bar: { x: w * 0.08, y: h * 0.88, w: w * 0.84, h: h * 0.08 }, ring: fitRing(f, cx, cy, S * 0.9) })
  },
}

// ── 3. 손그림 턴테이블 카드 ──────────────────────────────────────
function wob(i: number, a: number) { return Math.sin(i * 12.9898) * 43758.5453 % 1 * a }
function sketchRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, a: number, seed = 0) {
  const pts: [number, number][] = [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]
  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath()
    pts.forEach(([px, py], i) => { const jx = px + wob(i + seed + pass * 7, a), jy = py + wob(i + seed + 3 + pass * 5, a); if (i === 0) ctx.moveTo(jx, jy); else ctx.lineTo(jx, jy) })
    ctx.stroke()
  }
}
const sketchTurntable: CinemaTemplate = {
  id: 'pl-sketch-turntable', name: '손그림 턴테이블', group: 'player', defaultShape: 'wave-line', families: ['pen'],
  blurb: '종이에 연필로 그린 듯한 턴테이블, 판이 돌고 음표가 떠올라요',
  draw(ctx, f) {
    const { w, h } = f, u = unit(f), tall = isTall(f)
    ctx.fillStyle = '#f6f0e1'; ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = 'rgba(120,150,190,0.22)'; ctx.lineWidth = 1
    for (let y = u * 0.09; y < h; y += u * 0.07) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke() }
    grain(ctx, f, 0.08)
    const ink = '#3a3633'
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = ink; ctx.lineWidth = Math.max(2, u * 0.006)
    const bw = tall ? w * 0.84 : Math.min(w * 0.46, h * 0.82), bh = bw * 0.78
    const bx = tall ? w * 0.08 : w * 0.06, by = tall ? h * 0.1 : h * 0.12
    ctx.fillStyle = '#e9d9b8'; ctx.fillRect(bx, by, bw, bh); sketchRect(ctx, bx, by, bw, bh, u * 0.004)
    const pc = { x: bx + bw * 0.42, y: by + bh * 0.52 }, pr = bh * 0.4
    ctx.fillStyle = '#2d2a28'; ctx.beginPath(); ctx.arc(pc.x, pc.y, pr, 0, TAU); ctx.fill()
    ctx.save(); ctx.translate(pc.x, pc.y); ctx.rotate(f.t * 3.49)
    ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1.5; for (let r = pr * 0.45; r < pr; r += pr * 0.1) { ctx.beginPath(); ctx.arc(0, 0, r, 0.2, 2.6); ctx.stroke() }
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, pr * 0.36, 0, TAU); ctx.clip(); drawCover(ctx, f, { x: -pr * 0.36, y: -pr * 0.36, w: pr * 0.72, h: pr * 0.72 }); ctx.restore()
    ctx.restore()
    ctx.strokeStyle = ink; ctx.lineWidth = Math.max(2, u * 0.006)
    ctx.beginPath(); ctx.arc(pc.x, pc.y, pr, 0, TAU); ctx.stroke()
    // 톤암
    const px = bx + bw * 0.88, py = by + bh * 0.2
    const ang = -2.45 + clamp(f.t / Math.max(1, f.duration)) * 0.35
    ctx.beginPath(); ctx.arc(px, py, bh * 0.05, 0, TAU); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(ang) * bh * 0.78, py - Math.sin(ang) * bh * 0.78); ctx.stroke()
    // 떠오르는 음표
    ctx.fillStyle = f.palette.accent; ctx.font = `${u * 0.05}px ${SKETCH}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    for (let i = 0; i < 3; i++) { const p = ((f.t * 0.25 + i / 3) % 1); ctx.globalAlpha = Math.sin(p * Math.PI); ctx.fillText(i % 2 ? '♪' : '♫', bx + bw * (0.55 + i * 0.12), by - p * u * 0.06 + u * 0.02) }
    ctx.globalAlpha = 1
    // 글자
    const ix = tall ? w * 0.1 : bx + bw + w * 0.05, iw = tall ? w * 0.8 : w - ix - w * 0.06
    const iy = tall ? by + bh + u * 0.16 : h * 0.34
    const ey = infoBlock(ctx, f, { x: ix, y: iy, w: iw, size: u * (tall ? 0.105 : 0.095), align: 'left', ink, sub: 'rgba(58,54,51,0.68)', font: SKETCH })
    oneLine(ctx, f, ix + iw / 2, ey + u * 0.1, iw, u * 0.055, ink, '#d9534f')
    ctx.save(); ctx.globalAlpha = 0.9
    drawViz(ctx, f.shape, f.palette, f.bars, f.level, f.t, { bar: { x: w * 0.08, y: h * 0.86, w: w * 0.84, h: h * 0.1 }, ring: fitRing(f, pc.x, pc.y, pr * 1.2) })
    ctx.restore()
  },
}

// ── 4. 지금 재생 중 잡지 카드 ─────────────────────────────────────
const nowPlaying: CinemaTemplate = {
  id: 'pl-now-playing', name: '지금 재생 중', group: 'player', defaultShape: 'bars-mirror', families: ['playfair', 'notoserif'],
  blurb: '잡지 표지처럼 큰 글자와 인화한 커버, NOW PLAYING',
  draw(ctx, f) {
    const { w, h } = f, u = unit(f), tall = isTall(f)
    const tn = coverTones(f)
    ctx.fillStyle = rgba(tn.mid); ctx.fillRect(0, 0, w, h)
    const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(0,0,0,0.38)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
    grain(ctx, f, 0.1)
    const ink = '#fbf6ec'
    const SERIF = '"Playfair Display", "Noto Serif KR", serif'
    const m = u * 0.06
    fitText(ctx, 'NOW PLAYING', m, m + u * 0.02, w - m * 2, u * (tall ? 0.1 : 0.075), { font: SERIF, weight: 800, color: ink, baseline: 'middle', minSize: 12 })
    ctx.fillStyle = rgba(tn.glow, 0.9); ctx.fillRect(m, m + u * 0.085, u * 0.14, Math.max(2, u * 0.006))
    // 인화한 커버
    const S = tall ? w * 0.62 : Math.min(h * 0.55, w * 0.32)
    const px = tall ? w - m - S - u * 0.02 : w - m - S, py = tall ? h * 0.22 : h * 0.2
    ctx.save(); ctx.translate(px + S / 2, py + S / 2); ctx.rotate(0.04 + Math.sin(f.t * 0.5) * 0.004); ctx.translate(-S / 2, -S / 2)
    ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = S * 0.08; ctx.shadowOffsetY = S * 0.03
    ctx.fillStyle = '#fbf8f1'; ctx.fillRect(-S * 0.04, -S * 0.04, S * 1.08, S * 1.2); ctx.shadowColor = 'transparent'
    coverEl(ctx, { x: 0, y: 0, w: S, h: S }, () => drawCover(ctx, f, { x: 0, y: 0, w: S, h: S }))
    ctx.restore()
    // 글자
    const ix = m, iw = tall ? w - m * 2 : w - m * 2 - S - u * 0.05
    const iy = tall ? py + S + u * 0.22 : h * 0.4
    fitText(ctx, f.trackTitle, ix, iy, iw, u * (tall ? 0.085 : 0.082), { font: SERIF, weight: 800, color: ink, baseline: 'middle', minSize: 12 })
    const a = ARTIST(f)
    if (a) fitText(ctx, a, ix, iy + u * 0.07, iw, u * 0.035, { font: SERIF, weight: 500, color: 'rgba(251,246,236,0.78)', baseline: 'middle', minSize: 9 })
    progressBar(ctx, f, { x: ix, y: iy + u * 0.13, w: iw, h: Math.max(3, u * 0.006) }, 'rgba(255,255,255,0.25)', false)
    fitText(ctx, `${mmss(f.t)} / ${mmss(f.duration)}`, ix + iw, iy + u * 0.17, iw, u * 0.025, { weight: 600, color: 'rgba(251,246,236,0.75)', align: 'right', baseline: 'middle' })
    fitText(ctx, `No. ${f.trackIndex + 1} / ${f.trackCount}`, ix, iy + u * 0.17, iw / 2, u * 0.025, { weight: 600, color: 'rgba(251,246,236,0.75)', baseline: 'middle' })
    oneLine(ctx, f, ix + iw / 2, iy + u * 0.26, iw, u * 0.04, ink, rgba(tn.glow))
    drawViz(ctx, f.shape, f.palette, f.bars, f.level, f.t, { bar: { x: ix, y: h - m - h * 0.09, w: w - m * 2, h: h * 0.09 }, ring: fitRing(f, px + S / 2, py + S / 2, S * 0.9) })
    vignette(ctx, f, 0.3)
  },
}

// ── 5. 원형 일러스트 플레이어 ─────────────────────────────────────
const roundIllust: CinemaTemplate = {
  id: 'pl-round-illust', name: '원형 플레이어', group: 'player', defaultShape: 'ring-line',
  blurb: '동그란 커버 둘레로 진행 호가 차오르고 스펙트럼이 번져요',
  draw(ctx, f) {
    const { w, h } = f, u = unit(f), tall = isTall(f)
    const tn = coverTones(f)
    const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, rgba(tn.deep)); g.addColorStop(1, rgba(tn.mid)); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
    // 부드러운 일러스트 덩어리
    const blobs: [number, number, number, number][] = [[0.12, 0.2, 0.3, 0.3], [0.9, 0.78, 0.36, 0.22], [0.78, 0.12, 0.2, 0.18]]
    blobs.forEach(([bx, by, br, al], i) => { const x = w * bx + Math.sin(f.t * 0.3 + i) * u * 0.02, y = h * by + Math.cos(f.t * 0.25 + i) * u * 0.02; const rg = ctx.createRadialGradient(x, y, 0, x, y, u * br); rg.addColorStop(0, rgba(tn.glow, al)); rg.addColorStop(1, rgba(tn.glow, 0)); ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h) })
    const R = tall ? w * 0.3 : Math.min(h * 0.3, w * 0.2)
    const cx = tall ? w / 2 : w * 0.3, cy = tall ? h * 0.32 : h * 0.47
    drawViz(ctx, f.shape, f.palette, f.bars, f.level, f.t, { bar: { x: w * 0.1, y: h * 0.88, w: w * 0.8, h: h * 0.08 }, ring: fitRing(f, cx, cy, R * 2.1) })
    // 진행 호
    withEl(ctx, 'progress', { x: cx - R * 1.28, y: cy - R * 1.28, w: R * 2.56, h: R * 2.56 }, () => {
      const p = clamp(f.duration > 0 ? f.t / f.duration : 0)
      ctx.save(); ctx.lineWidth = Math.max(3, R * 0.05); ctx.lineCap = 'round'
      ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.beginPath(); ctx.arc(cx, cy, R * 1.12, 0, TAU); ctx.stroke()
      ctx.strokeStyle = f.palette.accent; ctx.beginPath(); ctx.arc(cx, cy, R * 1.12, -Math.PI / 2, -Math.PI / 2 + TAU * p); ctx.stroke()
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx + Math.cos(-Math.PI / 2 + TAU * p) * R * 1.12, cy + Math.sin(-Math.PI / 2 + TAU * p) * R * 1.12, R * 0.045, 0, TAU); ctx.fill()
      ctx.restore()
    })
    // 둥근 커버(천천히 회전)
    coverEl(ctx, { x: cx - R, y: cy - R, w: R * 2, h: R * 2 }, () => {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(f.t * 0.12)
      ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = R * 0.2; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill(); ctx.shadowColor = 'transparent'
      drawCover(ctx, f, { x: -R, y: -R, w: R * 2, h: R * 2 }, R)
      ctx.restore()
    })
    const a = ARTIST(f)
    const align: CanvasTextAlign = tall ? 'center' : 'left'
    const tx = tall ? w / 2 : w * 0.56, tw = tall ? w * 0.84 : w * 0.38
    const iy = tall ? cy + R * 1.5 + u * 0.06 : h * 0.38
    fitText(ctx, f.trackTitle, tx, iy, tw, u * (tall ? 0.07 : 0.07), { weight: 800, color: '#fff', align, baseline: 'middle', minSize: 10 })
    if (a) fitText(ctx, a, tx, iy + u * 0.075, tw * 0.9, u * 0.036, { weight: 500, color: 'rgba(255,255,255,0.7)', align, baseline: 'middle', minSize: 9 })
    fitText(ctx, `${mmss(f.t)} · ${mmss(f.duration)}`, tx, iy + u * (a ? 0.13 : 0.08), tw * 0.6, u * 0.028, { weight: 600, color: 'rgba(255,255,255,0.6)', align, baseline: 'middle' })
    oneLine(ctx, f, tall ? w / 2 : tx + tw / 2, iy + u * (a ? 0.23 : 0.17), tall ? w * 0.86 : tw, u * 0.04)
  },
}

// ── 6. 미니 뮤직 바 ───────────────────────────────────────────────
const miniBar: CinemaTemplate = {
  id: 'pl-mini-bar', name: '미니 뮤직 바', group: 'player', defaultShape: 'bars-round',
  blurb: '유리 카드 한 장에 커버·곡명·진행바, 뒤로는 커졌다 줄어드는 스펙트럼',
  draw(ctx, f) {
    const { w, h } = f, u = unit(f), tall = isTall(f)
    drawBlurBackdrop(ctx, f, 0.35, Math.round(u * 0.06))
    drawViz(ctx, f.shape, f.palette, f.bars, f.level, f.t, { bar: { x: w * 0.06, y: h * 0.1, w: w * 0.88, h: h * 0.8 }, ring: fitRing(f, w / 2, h / 2, u * 0.8) })
    const cw = tall ? w * 0.86 : Math.min(w * 0.7, u * 1.35), ch = tall ? cw * 0.46 : cw * 0.3
    const x = w / 2 - cw / 2, y = h / 2 - ch / 2
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = u * 0.08; ctx.shadowOffsetY = u * 0.025
    ctx.fillStyle = 'rgba(18,18,24,0.62)'; roundRectPath(ctx, x, y, cw, ch, ch * 0.16); ctx.fill(); ctx.restore()
    ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 1.5; roundRectPath(ctx, x, y, cw, ch, ch * 0.16); ctx.stroke()
    const cs = ch * 0.72
    coverEl(ctx, { x: x + ch * 0.14, y: y + ch * 0.14, w: cs, h: cs }, () => drawCover(ctx, f, { x: x + ch * 0.14, y: y + ch * 0.14, w: cs, h: cs }, cs * 0.12))
    const ix = x + ch * 0.14 + cs + ch * 0.14, iw = x + cw - ch * 0.14 - ix
    infoBlock(ctx, f, { x: ix, y: y + ch * 0.3, w: iw, size: ch * 0.2, align: 'left', ink: '#fff', sub: 'rgba(255,255,255,0.65)' })
    oneLine(ctx, f, w / 2, y + ch + u * 0.09, w * 0.86, u * 0.04)
  },
}

export const PLAYER_TEMPLATES: CinemaTemplate[] = [spinLp, cdCase, sketchTurntable, nowPlaying, roundIllust, miniBar]
