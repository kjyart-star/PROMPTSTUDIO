'use client'

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, ChevronDown } from 'lucide-react'
import { SUITE_STATUS_LABEL, type SuiteService } from '@/lib/suite/services'
import { MEGA_FREE_IDS, MEGA_IMAGE, type MegaDream, type MegaMenuDef } from './suiteMegaContent'

/**
 * 상단 메뉴의 접힌 칸 한 개 — 트리거(「AI로 만들기 ▾」)와 그 아래 열리는 메가 메뉴.
 * 쿠키플레이 본 사이트(COOKIELAB `FloorMenu.tsx`)와 같은 모양·동작이다(대표 지시 2026-12-06).
 *
 * 열고 닫는 규칙
 * - 마우스를 올리면 120ms 뒤 열리고, 벗어나면 220ms 뒤 닫힌다(트리거→판으로 옮겨 가도 안 닫힘).
 * - 다른 메뉴가 열려 있으면 기다림 없이 바로 전환.
 * - 클릭·Enter·Space·ArrowDown 으로도 열린다(올려서 열린 것을 클릭하면 고정, 다시 클릭하면 닫힘). 터치는 탭.
 * - Esc·바깥 누름·포커스 이탈로 닫힌다.
 *
 * 판은 `document.body` 로 포털한다(바의 nav 가 overflow-x-auto 라 안에 그리면 잘린다).
 * 색은 이 저장소 상단 바가 이미 쓰는 리터럴 값만 쓴다(새 색 없음).
 */

const PANEL_W = 960
const EDGE = 16
const OPEN_DELAY = 120
const CLOSE_DELAY = 220

/** 지금 열려 있는 메뉴 — 다른 메뉴가 열리면 이쪽은 바로 닫는다 */
let current: { close: () => void } | null = null

const monogram = (latin: string) =>
  latin
    .split(/(?=[A-Z])|\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')

const hoverCapable = () =>
  typeof window.matchMedia === 'function' && window.matchMedia('(hover: hover)').matches

const rowCls =
  'flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left text-[13.5px] text-[#dedede] transition-colors hover:bg-[#212121] focus-visible:bg-[#212121] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--suite-primary)]'

const Badge = ({ children }: { children: string }) => (
  <span className="shrink-0 rounded-[6px] border border-[#14ad82]/30 px-1.5 py-0.5 text-[10px] leading-none text-[#14ad82]">
    {children}
  </span>
)

export function SuiteMegaMenu({
  menu,
  items,
  activeId,
  hrefOf,
  dream,
}: {
  menu: MegaMenuDef
  items: SuiteService[]
  activeId?: string
  hrefOf: (id: string) => string
  dream?: MegaDream
}) {
  const [open, setOpen] = useState(false)
  const [shown, setShown] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number; width: number; maxH: number } | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const openTimer = useRef<number | undefined>(undefined)
  const closeTimer = useRef<number | undefined>(undefined)
  /** 마우스를 올려서 열린 상태(아직 고정 아님) — 이때 클릭하면 닫지 않고 고정한다 */
  const hoverOpened = useRef(false)
  const focusFirst = useRef(false)
  const panelId = useId()
  const isActive = items.some((i) => i.id === activeId)

  const cancelOpen = () => window.clearTimeout(openTimer.current)
  const cancelClose = () => window.clearTimeout(closeTimer.current)

  const hide = useCallback(() => {
    window.clearTimeout(closeTimer.current)
    window.clearTimeout(openTimer.current)
    hoverOpened.current = false
    setShown(false)
    setOpen(false)
  }, [])
  const me = useRef({ close: hide })

  const openPanel = useCallback((withFocus = false, byHover = false) => {
    window.clearTimeout(closeTimer.current)
    window.clearTimeout(openTimer.current)
    hoverOpened.current = byHover
    focusFirst.current = withFocus
    if (current && current !== me.current) current.close()
    current = me.current
    const r = triggerRef.current?.getBoundingClientRect()
    if (!r) return
    const width = Math.min(PANEL_W, window.innerWidth - EDGE * 2)
    setPos({
      top: r.bottom,
      left: Math.max(EDGE, (window.innerWidth - width) / 2),
      width,
      maxH: Math.max(240, window.innerHeight - r.bottom - EDGE - 8),
    })
    setOpen(true)
  }, [])

  const close = useCallback(
    (restoreFocus = false) => {
      hide()
      if (restoreFocus) triggerRef.current?.focus()
    },
    [hide],
  )

  const scheduleClose = () => {
    cancelOpen()
    if (!hoverOpened.current) return // 고정(클릭·키보드)된 메뉴는 마우스가 나가도 남는다
    cancelClose()
    closeTimer.current = window.setTimeout(hide, CLOSE_DELAY)
  }

  const hoverIn = () => {
    if (!hoverCapable()) return
    cancelClose()
    if (open) return
    cancelOpen()
    /* 이미 다른 메뉴가 열려 있으면 기다림 없이 바로 전환 */
    if (current && current !== me.current) openPanel(false, true)
    else openTimer.current = window.setTimeout(() => openPanel(false, true), OPEN_DELAY)
  }

  useEffect(
    () => () => {
      window.clearTimeout(closeTimer.current)
      window.clearTimeout(openTimer.current)
      if (current === me.current) current = null
    },
    [],
  )

  useEffect(() => {
    if (!open) {
      if (current === me.current) current = null
      return
    }
    const raf = requestAnimationFrame(() => setShown(true))
    return () => cancelAnimationFrame(raf)
  }, [open])

  useEffect(() => {
    if (!open) return
    const inside = (n: Node) => !!(triggerRef.current?.contains(n) || panelRef.current?.contains(n))
    const onDown = (e: MouseEvent) => {
      if (!inside(e.target as Node)) hide()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close(true)
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('resize', hide)
    window.addEventListener('scroll', hide)
    document.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('resize', hide)
      window.removeEventListener('scroll', hide)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, hide, close])

  const menuItems = () =>
    Array.from(panelRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])

  useEffect(() => {
    if (!open || !focusFirst.current) return
    focusFirst.current = false
    menuItems()[0]?.focus()
  }, [open, shown])

  const onFocusOut = (e: ReactFocusEvent) => {
    const next = e.relatedTarget as Node | null
    if (!next) return
    if (triggerRef.current?.contains(next) || panelRef.current?.contains(next)) return
    hide()
  }

  const onTriggerClick = () => {
    if (!open) openPanel()
    else if (hoverOpened.current) hoverOpened.current = false // 올려서 열린 것을 클릭 = 고정
    else close()
  }

  const onTriggerKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (open) menuItems()[0]?.focus()
      else openPanel(true)
    }
  }

  const onPanelKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === 'Tab') return // 판 안 항목을 차례로 지나고, 나가면 포커스 이탈이 닫는다
    if (!['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft'].includes(e.key)) return
    e.preventDefault()
    const els = menuItems()
    if (els.length === 0) return
    const i = els.indexOf(document.activeElement as HTMLElement)
    const fwd = e.key === 'ArrowDown' || e.key === 'ArrowRight'
    els[(i + (fwd ? 1 : -1) + els.length) % els.length].focus()
  }

  const hero = items.find((p) => p.id === menu.hero) ?? items[0]
  const heroImage = hero ? MEGA_IMAGE[hero.id] : undefined

  const linkRow = (l: { id: string; name: string; href: string }, key: string) => (
    <li key={l.id}>
      <a role="menuitem" data-mega-link={key + l.id} href={l.href} onClick={() => close()} className={rowCls}>
        <span className="truncate">{l.name}</span>
      </a>
    </li>
  )
  const colHead = (t: string) => (
    <div className="px-2.5 pb-1.5 text-[12px] font-medium text-[#a1a1a1]">{t}</div>
  )

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={onTriggerClick}
        onMouseEnter={hoverIn}
        onMouseLeave={scheduleClose}
        onKeyDown={onTriggerKeyDown}
        onBlur={onFocusOut}
        className={`flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 text-[14px] transition-colors ${
          isActive || open ? 'font-semibold text-[#dedede]' : 'text-[#a1a1a1] hover:text-[#dedede]'
        }`}
      >
        {menu.name}
        {menu.free && <Badge>무료</Badge>}
        <ChevronDown
          size={14}
          aria-hidden
          className={`ml-1 shrink-0 transition-transform duration-150 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open &&
        pos &&
        createPortal(
          /* 바깥 래퍼는 투명한 다리(pt-2) — 트리거에서 판으로 마우스가 지나가는 틈이 없다 */
          <div
            style={{ position: 'fixed', top: pos.top, left: pos.left, width: pos.width }}
            className="z-[80] pt-2"
            onMouseEnter={cancelClose}
            onMouseLeave={scheduleClose}
          >
            <div
              ref={panelRef}
              id={panelId}
              role="menu"
              aria-label={menu.name}
              data-mega-menu={menu.id}
              style={{ maxHeight: pos.maxH }}
              onKeyDown={onPanelKeyDown}
              onBlur={onFocusOut}
              className={`grid gap-3 overflow-y-auto rounded-[16px] border border-[#292929] bg-[#0d0d0d] p-3 shadow-2xl transition duration-150 md:grid-cols-[250px_minmax(0,1fr)] min-[1024px]:grid-cols-[280px_minmax(0,1fr)] motion-reduce:transition-none ${
                shown ? 'translate-y-0 opacity-100' : '-translate-y-1 opacity-0'
              }`}
            >
              {/* 왼쪽 — 큰 제목 · 설명 · 열기 버튼 · 대표 그림 */}
              <div className="flex min-w-0 flex-col rounded-[12px] bg-[#141414] p-4">
                <h3 className="text-[24px] font-semibold leading-[1.2] text-[#dedede]">{menu.name}</h3>
                <p className="mt-2 text-[13.5px] leading-[1.6] text-[#a1a1a1]">{menu.desc}</p>
                {hero && (
                  <a
                    role="menuitem"
                    data-mega-cta
                    href={hrefOf(hero.id)}
                    onClick={() => close()}
                    className="mt-3 inline-flex h-9 w-fit items-center gap-1.5 rounded-full bg-[var(--suite-primary)] px-4 text-[13.5px] font-semibold text-[var(--suite-primary-foreground)] transition-colors hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#dedede]"
                  >
                    {hero.name} 열기
                    <ArrowRight size={14} aria-hidden />
                  </a>
                )}
                {heroImage && (
                  <div className="relative mt-4 hidden min-h-[140px] flex-1 overflow-hidden rounded-[12px] border border-[#292929] md:block">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={heroImage}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="absolute inset-0 block h-full w-full object-cover"
                    />
                  </div>
                )}
              </div>

              {/* 오른쪽 — 서비스 카드 줄 (+ 쿠키드림 메뉴는 만들기·모델 열) */}
              <div className="flex min-w-0 flex-col gap-3">
                <ul
                  className={`grid gap-2 ${
                    items.length >= 4
                      ? 'grid-cols-2 min-[1024px]:grid-cols-4'
                      : items.length === 3
                        ? 'grid-cols-1 sm:grid-cols-3'
                        : 'grid-cols-2'
                  }`}
                >
                  {items.map((p) => {
                    const img = MEGA_IMAGE[p.id]
                    return (
                      <li key={p.id} className="min-w-0">
                        <a
                          role="menuitem"
                          data-mega-service={p.id}
                          href={hrefOf(p.id)}
                          aria-current={p.id === activeId ? 'page' : undefined}
                          onClick={() => close()}
                          className="group flex h-full w-full flex-col overflow-hidden rounded-[10px] border border-[#292929] text-left transition-colors hover:border-[#a1a1a1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--suite-primary)]"
                        >
                          <span
                            className={`block w-full overflow-hidden bg-[#212121] ${
                              dream ? 'aspect-[16/10]' : items.length >= 4 ? 'aspect-[4/3] min-[1024px]:aspect-[3/4]' : 'aspect-[4/3]'
                            }`}
                          >
                            {img ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={img}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                className="block h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none"
                              />
                            ) : (
                              <span aria-hidden className="flex h-full w-full items-center justify-center text-[18px] font-semibold text-[#a1a1a1]">
                                {monogram(p.latin)}
                              </span>
                            )}
                          </span>
                          <span className="flex min-w-0 flex-col gap-0.5 px-3 py-2.5">
                            <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[14px] font-semibold leading-[1.3] text-[#dedede]">
                              <span className="break-keep">{p.name}</span>
                              {MEGA_FREE_IDS.has(p.id) && <Badge>무료</Badge>}
                              {p.status !== 'stable' && <Badge>{SUITE_STATUS_LABEL[p.status]}</Badge>}
                            </span>
                            <span className="truncate text-[12px] leading-[1.5] text-[#a1a1a1]">{p.role}</span>
                          </span>
                        </a>
                      </li>
                    )
                  })}
                </ul>

                {dream && (
                  <div className="grid min-w-0 grid-cols-2 gap-x-2 gap-y-3 border-t border-[#292929] pt-3 min-[1024px]:grid-cols-3">
                    <div className="min-w-0">
                      {colHead('만들기')}
                      <ul>{dream.make.map((l) => linkRow(l, 'make-'))}</ul>
                    </div>
                    <div className="min-w-0">
                      {colHead('영상 모델')}
                      <ul>{dream.video.map((l) => linkRow(l, 'model-'))}</ul>
                    </div>
                    <div className="min-w-0">
                      {colHead('이미지 모델')}
                      <ul>{dream.image.map((l) => linkRow(l, 'model-'))}</ul>
                      <a role="menuitem" data-mega-all-models href={dream.all} onClick={() => close()} className={`${rowCls} mt-1 font-semibold`}>
                        모든 모델 보기
                        <ArrowRight size={14} aria-hidden />
                      </a>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
