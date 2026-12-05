// @vitest-environment jsdom
/** 메가 메뉴 — 올리면 열림(120ms)·벗어나면 닫힘(220ms)·메뉴 간 즉시 전환·클릭 고정·Esc·바깥 누름·링크 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SuiteMegaMenu } from './SuiteMegaMenu'
import { MEGA_MENUS, megaDream } from './suiteMegaContent'
import { SUITE_SERVICES } from '@/lib/suite/services'

const hrefOf = (id: string) => `https://cookieplay.app/x/${id}`
const items = (ids: string[]) => ids.map((id) => SUITE_SERVICES.find((s) => s.id === id)!).filter(Boolean)
const def = (id: string) => MEGA_MENUS.find((m) => m.id === id)!

const setHover = (hover: boolean) =>
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: hover && q.includes('hover: hover'),
    media: q,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    onchange: null,
    dispatchEvent: () => false,
  }))

const Two = () => (
  <div>
    <SuiteMegaMenu menu={def('make')} items={items(def('make').serviceIds)} hrefOf={hrefOf} dream={megaDream((p) => `https://cookieplay.app${p}`)} />
    <SuiteMegaMenu menu={def('tools')} items={items(def('tools').serviceIds)} hrefOf={hrefOf} />
    <button>바깥</button>
  </div>
)
const trig = (n: RegExp) => screen.getByRole('button', { name: n })

beforeEach(() => {
  vi.useFakeTimers()
  setHover(true)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('메가 메뉴', () => {
  it('올리면 120ms 뒤 열리고, 그 전에는 안 열린다', () => {
    render(<Two />)
    fireEvent.mouseEnter(trig(/AI로 만들기/))
    act(() => { vi.advanceTimersByTime(100) })
    expect(screen.queryByRole('menu')).toBeNull()
    act(() => { vi.advanceTimersByTime(30) })
    expect(screen.getByRole('menu')).not.toBeNull()
    expect(screen.getByRole('menu').querySelector('[data-mega-link]')).not.toBeNull()
  })

  it('벗어나면 220ms 뒤 닫히고, 판으로 옮겨 가면 안 닫힌다', () => {
    render(<Two />)
    fireEvent.mouseEnter(trig(/AI로 만들기/))
    act(() => { vi.advanceTimersByTime(130) })
    fireEvent.mouseLeave(trig(/AI로 만들기/))
    act(() => { vi.advanceTimersByTime(150) })
    fireEvent.mouseEnter(screen.getByRole('menu').parentElement!)
    act(() => { vi.advanceTimersByTime(500) })
    expect(screen.getByRole('menu')).not.toBeNull()
    fireEvent.mouseLeave(screen.getByRole('menu').parentElement!)
    act(() => { vi.advanceTimersByTime(200) })
    expect(screen.getByRole('menu')).not.toBeNull()
    act(() => { vi.advanceTimersByTime(40) })
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('다른 메뉴로 옮기면 기다림 없이 바로 전환', () => {
    render(<Two />)
    fireEvent.mouseEnter(trig(/AI로 만들기/))
    act(() => { vi.advanceTimersByTime(130) })
    fireEvent.mouseLeave(trig(/AI로 만들기/))
    fireEvent.mouseEnter(trig(/무료 편집 도구/))
    const menus = screen.getAllByRole('menu')
    expect(menus).toHaveLength(1)
    expect(menus[0]?.getAttribute('data-mega-menu')).toEqual('tools')
  })

  it('올려서 열린 것을 클릭하면 고정되어 마우스가 나가도 남고, 다시 클릭하면 닫힌다', () => {
    render(<Two />)
    const t = trig(/AI로 만들기/)
    fireEvent.mouseEnter(t)
    act(() => { vi.advanceTimersByTime(130) })
    fireEvent.click(t)
    fireEvent.mouseLeave(t)
    act(() => { vi.advanceTimersByTime(500) })
    expect(screen.getByRole('menu')).not.toBeNull()
    fireEvent.click(t)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('터치(hover 없음)는 탭(클릭)으로 열리고 올림으로는 안 열린다', () => {
    setHover(false)
    render(<Two />)
    const t = trig(/AI로 만들기/)
    fireEvent.mouseEnter(t)
    act(() => { vi.advanceTimersByTime(300) })
    expect(screen.queryByRole('menu')).toBeNull()
    fireEvent.click(t)
    expect(screen.getByRole('menu')).not.toBeNull()
  })

  it('ArrowDown 으로 열고 첫 항목에 포커스, Esc 로 닫고 트리거로 돌아온다', () => {
    render(<Two />)
    const t = trig(/AI로 만들기/)
    t.focus()
    fireEvent.keyDown(t, { key: 'ArrowDown' })
    act(() => { vi.advanceTimersByTime(20) })
    expect(document.activeElement?.getAttribute('role')).toEqual('menuitem')
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(t)
  })

  it('바깥 누름으로 닫힌다', () => {
    render(<Two />)
    fireEvent.click(trig(/AI로 만들기/))
    expect(screen.getByRole('menu')).not.toBeNull()
    fireEvent.mouseDown(screen.getByText('바깥'))
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('서비스 카드·열기 버튼·모델 링크가 절대 주소를 가리킨다', () => {
    render(<Two />)
    fireEvent.click(trig(/AI로 만들기/))
    const menu = screen.getByRole('menu')
    expect(menu.querySelector('[data-mega-service="cookiemusicstudio"]')?.getAttribute('href')).toEqual('https://cookieplay.app/x/cookiemusicstudio')
    expect(menu.querySelector('[data-mega-cta]')?.getAttribute('href')).toEqual('https://cookieplay.app/x/cookiedream')
    expect(menu.querySelector('[data-mega-link="model-seedance-2-5"]')?.getAttribute('href')).toContain('model=seedance-2-5')
  })

  it('「유료」·「일부 유료」·「허브」 표기가 판 안에 없다', () => {
    render(<Two />)
    for (const n of [/AI로 만들기/, /무료 편집 도구/]) {
      fireEvent.click(trig(n))
      expect(screen.getByRole('menu').textContent).not.toMatch(/일부 유료|허브|(^|[^무])유료/)
      fireEvent.click(trig(n))
    }
  })
})
