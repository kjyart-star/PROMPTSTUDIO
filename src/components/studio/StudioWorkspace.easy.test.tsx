// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, cleanup, fireEvent, screen } from '@testing-library/react'
import { StudioWorkspace } from './StudioWorkspace'
import { parseStudioTab, resolveInitialTab } from './studioTabs'

afterEach(cleanup)

const mount = (currentTab: string, setCurrentTab = vi.fn()) =>
  render(<StudioWorkspace currentTab={currentTab} setCurrentTab={setCurrentTab} uiLanguage="KO" childrenLeft={<div>본문-{currentTab}</div>} />)

describe('왼쪽 메뉴 「간편 만들기」', () => {
  it('맨 위에 NEW 배지와 함께 있고 잘리지 않게 한 줄이다', () => {
    const { container } = mount('studio')
    const buttons = Array.from(container.querySelectorAll('aside button'))
    expect(buttons[0].textContent).toContain('간편 만들기')
    expect(buttons[0].textContent).toContain('NEW')
    expect(buttons[1].textContent).toContain('음악 프롬프트')
    expect(buttons[2].textContent).toContain('음악 생성')
  })

  it('누르면 간편 만들기 탭으로 바꾼다', () => {
    const set = vi.fn()
    mount('studio', set)
    fireEvent.click(screen.getByText('간편 만들기'))
    expect(set).toHaveBeenCalledWith('easy')
  })

  it('음악 생성 탭은 따로 선택되고, 현재 탭만 강조된다', () => {
    const { container } = mount('easy')
    const buttons = Array.from(container.querySelectorAll('aside button')) as HTMLElement[]
    expect(buttons[0].style.background).toContain('linear-gradient')
    expect(buttons[2].style.background).toBe('')
    expect(screen.getByText('본문-easy')).toBeTruthy()
  })
})

describe('탭 id 폴백', () => {
  it('새 탭 id 를 받고, 없는 값·옛 값은 null(기본 화면으로)', () => {
    expect(parseStudioTab('easy')).toBe('easy')
    expect(parseStudioTab('suno')).toBe('suno')
    expect(parseStudioTab('detail')).toBeNull()
    expect(parseStudioTab('')).toBeNull()
    expect(parseStudioTab(null)).toBeNull()
  })
})

describe('첫 진입 탭', () => {
  const q = (s: string) => new URLSearchParams(s)
  it('?tab 없이 들어오면 메뉴 맨 위 첫 화면(간편 만들기)', () => {
    expect(resolveInitialTab(q(''))).toBe('easy')
    expect(resolveInitialTab(q('tab=detail'))).toBe('easy')
  })
  it('?tab=x 가 있으면 그 탭', () => {
    expect(resolveInitialTab(q('tab=library'))).toBe('library')
    expect(resolveInitialTab(q('tab=studio'))).toBe('studio')
  })
  it('title·style·prompt 로 들어오면 음악 프롬프트 탭', () => {
    expect(resolveInitialTab(q('title=a'))).toBe('studio')
    expect(resolveInitialTab(q('tab=library&style=x'))).toBe('studio')
  })
})
