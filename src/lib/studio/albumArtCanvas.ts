/**
 * 앨범아트 직접 만들기(브라우저 캔버스, 서버 비용 0)의 그리기·픽셀 처리.
 * 픽셀 연산은 순수 함수라 따로 시험한다. 캔버스를 쓰는 renderCover 만 브라우저에서 돈다.
 * 필터는 ctx.filter 를 쓰지 않는다(일부 브라우저 미지원) — 직접 픽셀을 만진다.
 */

export const EXPORT_SIZE = 3000
export const EXPORT_FALLBACK_SIZE = 2048

export type FilterKey = 'none' | 'contrast' | 'mono' | 'vintage' | 'faded' | 'duotone' | 'coolwarm'
export const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'none', label: '원본' },
  { key: 'contrast', label: '고대비' },
  { key: 'mono', label: '흑백' },
  { key: 'vintage', label: '빈티지' },
  { key: 'faded', label: '바랜 느낌' },
  { key: 'duotone', label: '듀오톤' },
  { key: 'coolwarm', label: '쿨 · 웜' },
]

export interface FontOption { key: string; label: string; stack: string; weight: number; italic?: boolean }
/** 따로 내려받지 않아도 맥·윈도우·안드로이드에 들어 있는 글꼴 묶음 */
export const FONTS: FontOption[] = [
  { key: 'gothic', label: '고딕 굵게', stack: '"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR","Segoe UI",sans-serif', weight: 800 },
  { key: 'myeongjo', label: '명조', stack: '"AppleMyungjo","Nanum Myeongjo","Batang","Noto Serif KR",serif', weight: 700 },
  { key: 'inter', label: '모던 영문', stack: 'Inter,"Helvetica Neue",Arial,sans-serif', weight: 900 },
  { key: 'serif-italic', label: '클래식 기울임', stack: 'Georgia,"Times New Roman",serif', weight: 700, italic: true },
  { key: 'mono', label: '타자기', stack: '"Courier New",Courier,monospace', weight: 700 },
]

export interface TextLayer {
  id: 'title' | 'artist'
  text: string
  /** 중심 위치, 0~1 (캔버스 비율) */
  x: number
  y: number
  /** 글자 크기 = 캔버스 한 변의 비율 */
  size: number
  rotation: number
  font: string
  color: string
  shadow: boolean
}

export type Background =
  | { kind: 'solid'; color: string }
  | { kind: 'gradient'; color: string; color2: string; angle: number }
  | { kind: 'image'; zoom: number; ox: number; oy: number; fallback: string }

export interface CoverState {
  bg: Background
  texts: TextLayer[]
  filter: FilterKey
  /** 0~1 */
  grain: number
  vignette: number
}

export const TEXT_POSITIONS = [
  { key: 'tl', label: '왼쪽 위', x: 0.1, y: 0.1, anchorX: 'left' },
  { key: 'tc', label: '가운데 위', x: 0.5, y: 0.12, anchorX: 'center' },
  { key: 'tr', label: '오른쪽 위', x: 0.9, y: 0.1, anchorX: 'right' },
  { key: 'cc', label: '가운데', x: 0.5, y: 0.5, anchorX: 'center' },
  { key: 'bl', label: '왼쪽 아래', x: 0.1, y: 0.88, anchorX: 'left' },
  { key: 'bc', label: '가운데 아래', x: 0.5, y: 0.88, anchorX: 'center' },
  { key: 'br', label: '오른쪽 아래', x: 0.9, y: 0.88, anchorX: 'right' },
] as const

export function defaultCover(title: string, artist: string): CoverState {
  return {
    bg: { kind: 'gradient', color: '#1d2b53', color2: '#7e2553', angle: 135 },
    texts: [
      { id: 'title', text: title, x: 0.5, y: 0.5, size: 0.11, rotation: 0, font: 'gothic', color: '#ffffff', shadow: true },
      { id: 'artist', text: artist, x: 0.5, y: 0.88, size: 0.05, rotation: 0, font: 'inter', color: '#ffffff', shadow: true },
    ],
    filter: 'none',
    grain: 0,
    vignette: 0,
  }
}

const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))

/** 사진에서 정사각으로 자를 영역. zoom 1 = 짧은 변 전체, ox·oy -1~1 = 남는 방향으로 밀기 */
export function coverSource(iw: number, ih: number, zoom: number, ox: number, oy: number) {
  const side = Math.min(iw, ih) / clamp(zoom, 1, 4)
  const sx = (iw - side) / 2 + clamp(ox, -1, 1) * ((iw - side) / 2)
  const sy = (ih - side) / 2 + clamp(oy, -1, 1) * ((ih - side) / 2)
  return { sx, sy, sw: side, sh: side }
}

/** 글줄이 maxW 를 넘으면 그만큼 줄인 글자 크기(px)를 돌려준다. measure(px) = 가장 긴 줄의 너비 */
export function fitFontPx(measure: (px: number) => number, px: number, maxW: number): number {
  const w = measure(px)
  return w > maxW && w > 0 ? Math.floor((px * maxW) / w) : px
}

const lum = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b

/** 필터를 픽셀 배열(RGBA)에 직접 적용한다 */
export function applyFilter(d: Uint8ClampedArray, key: FilterKey) {
  if (key === 'none') return
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i], g = d[i + 1], b = d[i + 2]
    const l = lum(r, g, b)
    switch (key) {
      case 'contrast':
        r = (r - 128) * 1.45 + 128; g = (g - 128) * 1.45 + 128; b = (b - 128) * 1.45 + 128
        break
      case 'mono':
        r = g = b = (l - 128) * 1.15 + 128
        break
      case 'vintage':
        { const R = r, G = g, B = b
          r = R * 0.393 + G * 0.769 + B * 0.189
          g = R * 0.349 + G * 0.686 + B * 0.168
          b = R * 0.272 + G * 0.534 + B * 0.131 }
        r = r * 0.92 + 14; g = g * 0.92 + 8; b = b * 0.92 + 4
        break
      case 'faded':
        r = r * 0.78 + 46; g = g * 0.78 + 44; b = b * 0.78 + 50
        break
      case 'duotone': {
        // 어두운 곳은 남보라, 밝은 곳은 분홍빛 살구색
        const t = l / 255
        r = 28 + t * (255 - 28); g = 22 + t * (190 - 22); b = 92 + t * (170 - 92)
        break
      }
      case 'coolwarm': {
        // 밝은 곳은 따뜻하게, 어두운 곳은 차갑게
        const t = l / 255
        r += (t - 0.5) * 38; b -= (t - 0.5) * 38; g += (t - 0.5) * 6
        break
      }
    }
    d[i] = clamp(r, 0, 255); d[i + 1] = clamp(g, 0, 255); d[i + 2] = clamp(b, 0, 255)
  }
}

/** 필름 그레인 — 같은 seed 면 같은 무늬(미리보기와 저장본이 같아 보이게) */
export function applyGrain(d: Uint8ClampedArray, amount: number, seed = 1) {
  if (amount <= 0) return
  let s = seed >>> 0 || 1
  const strength = amount * 60
  for (let i = 0; i < d.length; i += 4) {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0
    const n = ((s & 0xffff) / 0xffff - 0.5) * strength
    d[i] = clamp(d[i] + n, 0, 255); d[i + 1] = clamp(d[i + 1] + n, 0, 255); d[i + 2] = clamp(d[i + 2] + n, 0, 255)
  }
}

export interface TextBounds { id: TextLayer['id']; cx: number; cy: number; w: number; h: number; rotation: number }

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

function drawBackground(ctx: Ctx, S: number, bg: Background, img: { source: CanvasImageSource; w: number; h: number } | null) {
  if (bg.kind === 'image' && img) {
    const { sx, sy, sw, sh } = coverSource(img.w, img.h, bg.zoom, bg.ox, bg.oy)
    ctx.drawImage(img.source, sx, sy, sw, sh, 0, 0, S, S)
    return
  }
  if (bg.kind === 'gradient') {
    const a = (bg.angle * Math.PI) / 180
    const dx = Math.cos(a) * S / 2, dy = Math.sin(a) * S / 2
    const g = ctx.createLinearGradient(S / 2 - dx, S / 2 - dy, S / 2 + dx, S / 2 + dy)
    g.addColorStop(0, bg.color); g.addColorStop(1, bg.color2)
    ctx.fillStyle = g
  } else {
    ctx.fillStyle = bg.kind === 'solid' ? bg.color : bg.fallback
  }
  ctx.fillRect(0, 0, S, S)
}

export function fontCss(font: string, px: number) {
  const f = FONTS.find((o) => o.key === font) ?? FONTS[0]
  return { css: `${f.italic ? 'italic ' : ''}${f.weight} ${px}px ${f.stack}`, option: f }
}

/** 한 장을 그린다. 배경 → 필터·그레인·비네트 → 글자 순. 글자 상자(드래그 판정용)를 돌려준다 */
export function renderCover(
  ctx: Ctx, S: number, state: CoverState,
  img: { source: CanvasImageSource; w: number; h: number } | null,
): TextBounds[] {
  drawBackground(ctx, S, state.bg, img)

  if (state.filter !== 'none' || state.grain > 0) {
    const data = ctx.getImageData(0, 0, S, S)
    applyFilter(data.data, state.filter)
    applyGrain(data.data, state.grain, 7)
    ctx.putImageData(data, 0, 0)
  }
  if (state.vignette > 0) {
    const g = ctx.createRadialGradient(S / 2, S / 2, S * 0.28, S / 2, S / 2, S * 0.78)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(1, `rgba(0,0,0,${clamp(state.vignette, 0, 1) * 0.85})`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, S, S)
  }

  const bounds: TextBounds[] = []
  for (const t of state.texts) {
    const lines = t.text.split('\n').map((l) => l.trimEnd()).filter((l, i, a) => l.length || a.length === 1)
    if (!lines.some((l) => l.trim())) continue
    ctx.save()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const longest = (px: number) => {
      ctx.font = fontCss(t.font, px).css
      return Math.max(...lines.map((l) => ctx.measureText(l).width))
    }
    const px = fitFontPx(longest, Math.round(t.size * S), S * 0.92)
    ctx.font = fontCss(t.font, px).css
    const lh = px * 1.18
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width))
    const h = lh * lines.length
    const cx = t.x * S, cy = t.y * S
    ctx.translate(cx, cy)
    ctx.rotate((t.rotation * Math.PI) / 180)
    if (t.shadow) { ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = px * 0.18; ctx.shadowOffsetY = px * 0.05 }
    ctx.fillStyle = t.color
    lines.forEach((l, i) => ctx.fillText(l, 0, (i - (lines.length - 1) / 2) * lh))
    ctx.restore()
    bounds.push({ id: t.id, cx, cy, w, h, rotation: t.rotation })
  }
  return bounds
}

/** 점(px,py)이 글자 상자 안인지 — 회전을 되돌려 확인한다. 위에 그려진 것(뒤 순서)이 먼저 */
export function hitText(bounds: TextBounds[], px: number, py: number): TextBounds['id'] | null {
  for (let i = bounds.length - 1; i >= 0; i--) {
    const b = bounds[i]
    const r = (-b.rotation * Math.PI) / 180
    const dx = px - b.cx, dy = py - b.cy
    const lx = dx * Math.cos(r) - dy * Math.sin(r)
    const ly = dx * Math.sin(r) + dy * Math.cos(r)
    const pad = 10
    if (Math.abs(lx) <= b.w / 2 + pad && Math.abs(ly) <= b.h / 2 + pad) return b.id
  }
  return null
}

/** JPEG 를 maxBytes 아래로 맞춘다 — 곡 표지 업로드 한도(5MB)용. blobAt(q) 가 품질 q 로 변환 */
export async function fitJpeg(blobAt: (quality: number) => Promise<Blob | null>, maxBytes: number): Promise<Blob | null> {
  for (const q of [0.92, 0.85, 0.78, 0.7, 0.6, 0.5]) {
    const b = await blobAt(q)
    if (b && b.size <= maxBytes) return b
    if (!b) return null
  }
  return null
}
