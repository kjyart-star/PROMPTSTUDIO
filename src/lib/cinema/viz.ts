import type { Box, Palette, VizShapeId } from './types'
import { withEl } from './layout'
import { roundRectPath } from './helpers'

export const VIZ_SHAPES: { id: VizShapeId; name: string; circular: boolean; recommended?: boolean }[] = [
  { id: 'bars-slim', name: '슬림 막대', circular: false },
  { id: 'bars-round', name: '라운드 막대', circular: false },
  { id: 'bars-mirror', name: '대칭 막대', circular: false },
  { id: 'blocks', name: '디지털 블록', circular: false },
  { id: 'dots', name: '도트', circular: false },
  { id: 'bars-reflect', name: '막대와 반사', circular: false },
  { id: 'wave-line', name: '단선 파형', circular: false },
  { id: 'wave-dual', name: '이중 파형', circular: false },
  { id: 'area-soft', name: '부드러운 면', circular: false },
  { id: 'area-mirror', name: '대칭 면', circular: false },
  { id: 'ribbon', name: '리본', circular: false },
  { id: 'ring-bars', name: '원형 막대', circular: true },
  { id: 'ring-line', name: '원형 선', circular: true, recommended: true },
  { id: 'ring-dual', name: '이중 링', circular: true },
  { id: 'radial-dots', name: '방사 도트', circular: true },
  { id: 'ring-oval', name: '타원 링', circular: true },
  // 저음에 크게 반응하는 형태
  { id: 'bass-pulse', name: '저음 파동', circular: true },
  { id: 'bass-bloom', name: '저음 빛무리', circular: true },
  { id: 'spikes', name: '뾰족 가시', circular: true },
  { id: 'orbit', name: '공전 점', circular: true },
  { id: 'cover-halo', name: '커버 테두리 빛', circular: true },
  { id: 'sunburst', name: '햇살 줄기', circular: true },
  { id: 'tunnel', name: '터널', circular: true },
  { id: 'mountain', name: '겹산 능선', circular: false },
  { id: 'led-stack', name: '레벨 미터', circular: false },
  { id: 'depth-bars', name: '입체 막대(원근)', circular: false },
  { id: 'stair', name: '계단 막대', circular: false },
  { id: 'scope', name: '오실로스코프', circular: false },
]
export const isCircular = (s: VizShapeId) => VIZ_SHAPES.find(v => v.id === s)?.circular ?? false

const TAU = Math.PI * 2
const MIN_V = 0.04

function hexRgb(h: string): [number, number, number] {
  const s = h.replace('#', '')
  const f = s.length === 3 ? s.split('').map(c => c + c).join('') : s
  const n = parseInt(f, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
/** 팔레트 위 u(0..1) 위치의 색 */
function colorAt(p: Palette, u: number): string {
  const cs = p.colors
  if (cs.length === 1) return cs[0]
  const x = Math.min(Math.max(u, 0), 1) * (cs.length - 1)
  const i = Math.min(Math.floor(x), cs.length - 2)
  const f = x - i
  const a = hexRgb(cs[i]), b = hexRgb(cs[i + 1])
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * f)},${Math.round(a[1] + (b[1] - a[1]) * f)},${Math.round(a[2] + (b[2] - a[2]) * f)})`
}
function grad(ctx: CanvasRenderingContext2D, p: Palette, x0: number, y0: number, x1: number, y1: number) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1)
  const n = p.colors.length
  p.colors.forEach((c, i) => g.addColorStop(n === 1 ? 0 : i / (n - 1), c))
  return g
}
/** bars(64) 를 u(0..1) 위치에서 선형 보간해 읽는다. 최소 높이 보장 */
function sample(bars: Float32Array, u: number, level: number): number {
  const n = bars.length
  if (n === 0) return MIN_V
  const x = Math.min(Math.max(u, 0), 1) * (n - 1)
  const i = Math.floor(x), f = x - i
  const v = bars[i] + ((bars[Math.min(i + 1, n - 1)] - bars[i]) * f)
  return MIN_V + Math.min(Math.max(v, 0), 1) * (1 - MIN_V) * (0.85 + 0.15 * level)
}
/** 원형 각도 → 좌우 대칭(이음매 없음) 샘플 위치 */
const mirrorU = (a01: number) => (a01 < 0.5 ? a01 * 2 : (1 - a01) * 2)

/** 스펙트럼 그리기. 장면 안에서는 「스펙트럼」 요소로 옮기고 키울 수 있다 */
export function drawViz(ctx: CanvasRenderingContext2D, shape: VizShapeId, palette: Palette, bars: Float32Array, level: number, t: number, boxes: { bar: Box; ring: Box }) {
  const r = boxes.ring, pad = Math.min(r.w, r.h) * 0.2
  const box = isCircular(shape) ? { x: r.x - pad, y: r.y - pad, w: r.w + pad * 2, h: r.h + pad * 2 } : boxes.bar
  withEl(ctx, 'viz', box, () => paintViz(ctx, shape, palette, bars, level, t, boxes))
}

function paintViz(ctx: CanvasRenderingContext2D, shape: VizShapeId, palette: Palette, bars: Float32Array, level: number, t: number, boxes: { bar: Box; ring: Box }) {
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const b = boxes.bar
  const ring = boxes.ring
  const cx = ring.x + ring.w / 2, cy = ring.y + ring.h / 2
  const R = Math.max(1, Math.min(ring.w, ring.h) / 2)
  const maxLen = R * 0.35
  const smp = (u: number) => sample(bars, u, level)
  /** 저음(앞쪽 막대 6개 평균) 0..1 — 세게 키워 박자에 크게 움직이게 한다 */
  const bass = (() => { let a = 0; const n = Math.min(6, bars.length); for (let i = 0; i < n; i++) a += bars[i]; return Math.min(1, Math.max(0, n ? (a / n) * 1.25 : 0)) })()

  /** 직선형: 가로 u 위치에서 상하 파형 변위(-1..1) */
  const waveY = (u: number, phase: number) => (smp(u) - 0.3) * Math.sin(u * 18 + t * 2 + phase) * 0.9
  const linePath = (n: number, f: (u: number) => number) => {
    ctx.beginPath()
    for (let i = 0; i <= n; i++) {
      const u = i / n
      const x = b.x + u * b.w, y = f(u)
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
    }
  }
  const midY = b.y + b.h / 2

  switch (shape) {
    case 'bars-slim': {
      const n = 96, step = b.w / n, w = Math.max(1, step * 0.42), base = b.y + b.h
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n
        const h = smp(u) * b.h
        ctx.fillStyle = colorAt(palette, u)
        ctx.fillRect(b.x + i * step + (step - w) / 2, base - h, w, h)
      }
      break
    }
    case 'bars-round': {
      const n = 40, step = b.w / n, w = Math.max(2, step * 0.56), base = b.y + b.h - w / 2
      ctx.lineWidth = w
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n
        const h = Math.max(0.5, smp(u) * (b.h - w))
        const x = b.x + (i + 0.5) * step
        ctx.strokeStyle = colorAt(palette, u)
        ctx.beginPath(); ctx.moveTo(x, base); ctx.lineTo(x, base - h); ctx.stroke()
      }
      break
    }
    case 'bars-mirror': {
      const n = 56, step = b.w / n, w = Math.max(1, step * 0.55)
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n
        const h = smp(u) * b.h * 0.5
        ctx.fillStyle = colorAt(palette, u)
        ctx.fillRect(b.x + i * step + (step - w) / 2, midY - h, w, h * 2)
      }
      break
    }
    case 'blocks': {
      const cols = 28, rows = 12, step = b.w / cols, cw = step * 0.78, rh = b.h / rows, bh = rh * 0.7
      for (let c = 0; c < cols; c++) {
        const u = (c + 0.5) / cols
        const lit = Math.max(1, Math.round(smp(u) * rows))
        const x = b.x + c * step + (step - cw) / 2
        for (let r = 0; r < rows; r++) {
          ctx.globalAlpha = r < lit ? 1 : 0.1
          ctx.fillStyle = colorAt(palette, r < lit ? Math.min(1, r / (rows - 1) * 0.6 + u * 0.4) : u)
          ctx.fillRect(x, b.y + b.h - (r + 1) * rh + (rh - bh) / 2, cw, bh)
        }
      }
      ctx.globalAlpha = 1
      break
    }
    case 'dots': {
      const cols = 32, step = b.w / cols, r = Math.max(1.2, Math.min(step * 0.3, b.h / 24))
      const rows = Math.max(1, Math.floor(b.h / (r * 2.8)))
      for (let c = 0; c < cols; c++) {
        const u = (c + 0.5) / cols
        const k = Math.max(1, Math.round(smp(u) * rows))
        ctx.fillStyle = colorAt(palette, u)
        for (let j = 0; j < k; j++) {
          ctx.beginPath()
          ctx.arc(b.x + (c + 0.5) * step, b.y + b.h - r - j * r * 2.8, r, 0, TAU)
          ctx.fill()
        }
      }
      break
    }
    case 'bars-reflect': {
      const n = 48, step = b.w / n, w = step * 0.62, base = b.y + b.h * 0.62
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n
        const h = smp(u) * b.h * 0.6
        const x = b.x + i * step + (step - w) / 2
        ctx.globalAlpha = 1
        ctx.fillStyle = colorAt(palette, u)
        ctx.fillRect(x, base - h, w, h)
        ctx.globalAlpha = 0.28
        ctx.fillRect(x, base + 2, w, h * 0.6)
      }
      break
    }
    case 'wave-line': {
      ctx.strokeStyle = grad(ctx, palette, b.x, 0, b.x + b.w, 0)
      ctx.lineWidth = Math.max(2, b.h / 40)
      linePath(96, u => midY + waveY(u, 0) * b.h * 0.5)
      ctx.stroke()
      break
    }
    case 'wave-dual': {
      ctx.strokeStyle = grad(ctx, palette, b.x, 0, b.x + b.w, 0)
      ctx.lineWidth = Math.max(2, b.h / 48)
      linePath(96, u => midY + waveY(u, 0) * b.h * 0.5)
      ctx.stroke()
      ctx.globalAlpha = 0.55
      linePath(96, u => midY + waveY(u, Math.PI) * b.h * 0.5)
      ctx.stroke()
      break
    }
    case 'area-soft': {
      const base = b.y + b.h
      const top = (u: number) => base - smp(u) * b.h * (0.85 + 0.1 * Math.sin(u * 7 + t))
      linePath(96, top)
      ctx.lineTo(b.x + b.w, base); ctx.lineTo(b.x, base); ctx.closePath()
      ctx.globalAlpha = 0.55
      ctx.fillStyle = grad(ctx, palette, b.x, 0, b.x + b.w, 0)
      ctx.fill()
      ctx.globalAlpha = 1
      ctx.strokeStyle = grad(ctx, palette, b.x, 0, b.x + b.w, 0)
      ctx.lineWidth = Math.max(2, b.h / 50)
      linePath(96, top)
      ctx.stroke()
      break
    }
    case 'area-mirror': {
      const n = 96
      ctx.beginPath()
      for (let i = 0; i <= n; i++) { const u = i / n; const x = b.x + u * b.w, y = midY - smp(u) * b.h * 0.48; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y) }
      for (let i = n; i >= 0; i--) { const u = i / n; ctx.lineTo(b.x + u * b.w, midY + smp(u) * b.h * 0.48) }
      ctx.closePath()
      ctx.globalAlpha = 0.8
      ctx.fillStyle = grad(ctx, palette, b.x, 0, b.x + b.w, 0)
      ctx.fill()
      break
    }
    case 'ribbon': {
      const n = 96
      const twist = (u: number) => Math.sin(u * 9 + t * 1.5)
      ctx.beginPath()
      for (let i = 0; i <= n; i++) { const u = i / n; const x = b.x + u * b.w, y = midY + twist(u) * b.h * 0.18 - smp(u) * b.h * 0.3; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y) }
      for (let i = n; i >= 0; i--) { const u = i / n; ctx.lineTo(b.x + u * b.w, midY + twist(u) * b.h * 0.18 + smp(u) * b.h * 0.3) }
      ctx.closePath()
      ctx.globalAlpha = 0.7
      ctx.fillStyle = grad(ctx, palette, b.x, 0, b.x + b.w, 0)
      ctx.fill()
      ctx.globalAlpha = 1
      ctx.strokeStyle = palette.accent
      ctx.lineWidth = Math.max(1.5, b.h / 80)
      ctx.stroke()
      break
    }
    case 'ring-bars': {
      const n = 96
      ctx.lineWidth = Math.max(2, (TAU * R) / n * 0.55)
      for (let i = 0; i < n; i++) {
        const a01 = i / n
        const a = -Math.PI / 2 + t * 0.05 + a01 * TAU
        const len = smp(mirrorU(a01)) * maxLen
        ctx.strokeStyle = colorAt(palette, mirrorU(a01))
        ctx.beginPath()
        ctx.moveTo(cx + Math.cos(a) * R * 1.03, cy + Math.sin(a) * R * 1.03)
        ctx.lineTo(cx + Math.cos(a) * (R * 1.03 + len), cy + Math.sin(a) * (R * 1.03 + len))
        ctx.stroke()
      }
      break
    }
    case 'ring-line':
    case 'ring-dual':
    case 'ring-oval': {
      const rx = shape === 'ring-oval' ? 1.25 : 1, ry = shape === 'ring-oval' ? 0.92 : 1
      const rot = shape === 'ring-oval' ? t * 0.1 : 0
      const n = 128
      const closed = (inner: number, amp: number, phase: number) => {
        ctx.beginPath()
        for (let i = 0; i <= n; i++) {
          const a01 = i / n
          const a = -Math.PI / 2 + t * 0.05 + a01 * TAU
          const r = R * inner + smp(mirrorU((a01 + phase) % 1)) * maxLen * amp
          const ex = Math.cos(a) * r * rx, ey = Math.sin(a) * r * ry
          const x = cx + ex * Math.cos(rot) - ey * Math.sin(rot)
          const y = cy + ex * Math.sin(rot) + ey * Math.cos(rot)
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
        }
        ctx.closePath()
      }
      ctx.strokeStyle = grad(ctx, palette, cx - R, cy - R, cx + R, cy + R)
      ctx.lineWidth = Math.max(2, R / 28)
      closed(1.04, 1, 0)
      ctx.stroke()
      if (shape === 'ring-dual') {
        ctx.globalAlpha = 0.55
        closed(1.04, 0.55, 0.25)
        ctx.stroke()
      }
      break
    }
    case 'radial-dots': {
      const spokes = 48, rows = 5, r = Math.max(1.2, R * 0.022)
      for (let i = 0; i < spokes; i++) {
        const a01 = i / spokes
        const a = -Math.PI / 2 + t * 0.05 + a01 * TAU
        const k = Math.max(1, Math.round(smp(mirrorU(a01)) * rows))
        ctx.fillStyle = colorAt(palette, mirrorU(a01))
        for (let j = 0; j < k; j++) {
          const d = R * 1.06 + (j / rows) * maxLen * 1.1
          ctx.beginPath()
          ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r, 0, TAU)
          ctx.fill()
        }
      }
      break
    }
    case 'bass-pulse': {
      for (let k = 0; k < 4; k++) {
        const r = R * (1.02 + k * 0.17) + bass * maxLen * (1.1 - k * 0.22)
        ctx.globalAlpha = Math.max(0.12, 0.95 - k * 0.24)
        ctx.strokeStyle = colorAt(palette, k / 3)
        ctx.lineWidth = Math.max(1.5, R / 22) * (1 + bass * (1 - k * 0.2))
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke()
      }
      ctx.globalAlpha = 1
      break
    }
    case 'bass-bloom': {
      const r0 = R * 0.9, r1 = R * (1.15 + bass * 0.75)
      const g = ctx.createRadialGradient(cx, cy, r0, cx, cy, r1)
      g.addColorStop(0, palette.accent); g.addColorStop(0.45, colorAt(palette, 0.6)); g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.globalAlpha = 0.35 + 0.5 * bass
      ctx.fillStyle = g
      ctx.beginPath(); ctx.arc(cx, cy, r1, 0, TAU); ctx.fill()
      ctx.globalAlpha = 1
      ctx.strokeStyle = grad(ctx, palette, cx - R, cy - R, cx + R, cy + R)
      ctx.lineWidth = Math.max(2, R / 30)
      ctx.beginPath(); ctx.arc(cx, cy, R * (1.03 + bass * 0.04), 0, TAU); ctx.stroke()
      break
    }
    case 'spikes': {
      const n = 72, w = (TAU / n) * 0.42
      for (let i = 0; i < n; i++) {
        const a01 = i / n
        const a = -Math.PI / 2 + t * 0.06 + a01 * TAU
        const len = (smp(mirrorU(a01)) * 1.15 + bass * 0.35) * maxLen * 1.25
        const r0 = R * 1.03
        ctx.fillStyle = colorAt(palette, mirrorU(a01))
        ctx.beginPath()
        ctx.moveTo(cx + Math.cos(a - w) * r0, cy + Math.sin(a - w) * r0)
        ctx.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len))
        ctx.lineTo(cx + Math.cos(a + w) * r0, cy + Math.sin(a + w) * r0)
        ctx.closePath(); ctx.fill()
      }
      break
    }
    case 'orbit': {
      for (let k = 0; k < 3; k++) {
        const rr = R * (1.12 + k * 0.15) + bass * maxLen * 0.5
        const n = 18 + k * 8
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + t * (0.35 + k * 0.18) * (k % 2 ? -1 : 1)
          const v = smp(mirrorU(i / n))
          ctx.fillStyle = colorAt(palette, (i / n + k * 0.2) % 1)
          ctx.globalAlpha = 0.55 + 0.45 * v
          ctx.beginPath(); ctx.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, Math.max(1.2, R * (0.018 + v * 0.05)), 0, TAU); ctx.fill()
        }
      }
      ctx.globalAlpha = 1
      break
    }
    case 'cover-halo': {
      // 커버(정사각 박스) 둘레로 번지는 빛 테두리 — 저음마다 바깥으로 퍼진다
      const side = R * 2
      for (let k = 3; k >= 0; k--) {
        const grow = side * (0.03 + k * 0.045) * (0.6 + bass * 1.4)
        ctx.globalAlpha = 0.16 + (3 - k) * 0.2
        ctx.strokeStyle = colorAt(palette, k / 3)
        ctx.lineWidth = Math.max(2, side / 60)
        roundRectPath(ctx, cx - R - grow, cy - R - grow, side + grow * 2, side + grow * 2, side * 0.06 + grow)
        ctx.stroke()
      }
      ctx.globalAlpha = 1
      break
    }
    case 'sunburst': {
      const n = 56
      ctx.lineWidth = Math.max(2, (TAU * R) / n * 0.4)
      for (let i = 0; i < n; i++) {
        const a01 = i / n
        const a = -Math.PI / 2 + t * 0.08 + a01 * TAU
        const v = smp(mirrorU(a01))
        const r0 = R * 1.05, r1 = r0 + (v * 1.2 + bass * 0.5) * maxLen * 1.9
        ctx.globalAlpha = 0.3 + 0.7 * v
        ctx.strokeStyle = colorAt(palette, mirrorU(a01))
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.stroke()
      }
      ctx.globalAlpha = 1
      break
    }
    case 'tunnel': {
      const rings = 7
      for (let k = 0; k < rings; k++) {
        const ph = (t * 0.35 + k / rings) % 1
        const r = R * (1.0 + ph * 0.9 + bass * 0.12)
        ctx.globalAlpha = Math.max(0, (1 - ph) * (0.5 + bass * 0.5))
        ctx.strokeStyle = colorAt(palette, ph)
        ctx.lineWidth = Math.max(1.5, R / 26) * (1 - ph * 0.5)
        ctx.beginPath()
        for (let j = 0; j <= 6; j++) { const a = -Math.PI / 2 + (j / 6) * TAU + t * 0.1; const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y) }
        ctx.stroke()
      }
      ctx.globalAlpha = 1
      break
    }
    case 'mountain': {
      const base = b.y + b.h
      for (let layer = 0; layer < 3; layer++) {
        const amp = 1 - layer * 0.28, shift = layer * 0.09
        ctx.beginPath()
        ctx.moveTo(b.x, base)
        for (let i = 0; i <= 80; i++) {
          const u = i / 80
          const y = base - (smp((u + shift) % 1) * amp * 0.92 + bass * 0.08) * b.h * (0.55 + 0.4 * Math.sin(u * 5 + layer + t * 0.4) ** 2)
          ctx.lineTo(b.x + u * b.w, y)
        }
        ctx.lineTo(b.x + b.w, base); ctx.closePath()
        ctx.globalAlpha = 0.9 - layer * 0.22
        ctx.fillStyle = grad(ctx, palette, b.x, 0, b.x + b.w, 0)
        ctx.fill()
      }
      ctx.globalAlpha = 1
      break
    }
    case 'led-stack': {
      const cols = 24, rows = 14, step = b.w / cols, cw = step * 0.72, rh = b.h / rows, bh = rh * 0.64
      for (let c = 0; c < cols; c++) {
        const u = (c + 0.5) / cols
        const lit = Math.max(1, Math.round(smp(u) * rows))
        const x = b.x + c * step + (step - cw) / 2
        for (let r = 0; r < rows; r++) {
          ctx.globalAlpha = r < lit ? 1 : r === lit ? 0.9 : 0.08
          ctx.fillStyle = colorAt(palette, 1 - r / (rows - 1))
          ctx.fillRect(x, b.y + b.h - (r + 1) * rh + (rh - bh) / 2, cw, bh)
        }
      }
      ctx.globalAlpha = 1
      break
    }
    case 'depth-bars': {
      const rowsN = 6, n = 36
      for (let r = 0; r < rowsN; r++) {
        const k = r / (rowsN - 1) // 0 = 맨 뒤, 1 = 맨 앞
        const sc = 0.5 + 0.5 * k
        const rowW = b.w * sc, x0 = b.x + (b.w - rowW) / 2
        const baseY = b.y + b.h * (0.3 + 0.7 * k)
        const step = rowW / n, w = step * 0.62
        ctx.globalAlpha = 0.3 + 0.7 * k
        for (let i = 0; i < n; i++) {
          const u = (i + 0.5) / n
          const h = smp((u + r * 0.05) % 1) * b.h * 0.5 * sc
          const x = x0 + i * step + (step - w) / 2
          ctx.fillStyle = colorAt(palette, u)
          ctx.fillRect(x, baseY - h, w, h)
          ctx.fillStyle = 'rgba(255,255,255,0.45)'
          ctx.fillRect(x, baseY - h, w, Math.max(1, h * 0.08))
        }
      }
      ctx.globalAlpha = 1
      break
    }
    case 'stair': {
      const n = 28, step = b.w / n, w = step * 0.78
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n
        const lift = (i / n) * b.h * 0.38
        const h = smp(u) * b.h * 0.6 + b.h * 0.04
        ctx.fillStyle = colorAt(palette, u)
        ctx.fillRect(b.x + i * step + (step - w) / 2, b.y + b.h - lift - h, w, h)
      }
      break
    }
    case 'scope': {
      const sx = b.w * 0.46, sy = b.h * 0.46, n = 220
      ctx.strokeStyle = grad(ctx, palette, b.x, 0, b.x + b.w, 0)
      ctx.lineWidth = Math.max(2, b.h / 40)
      for (let pass = 0; pass < 2; pass++) {
        ctx.globalAlpha = pass ? 1 : 0.35
        ctx.beginPath()
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * TAU
          const amp = 0.35 + smp(mirrorU(i / n)) * 0.65 + bass * 0.2
          const x = b.x + b.w / 2 + Math.sin(a * 3 + t * 0.9) * sx * Math.min(1, amp)
          const y = midY + Math.sin(a * 2 + t * 0.6 + pass * 0.3) * sy * Math.min(1, amp)
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
        }
        ctx.stroke()
      }
      ctx.globalAlpha = 1
      break
    }
  }
  ctx.restore()
}
