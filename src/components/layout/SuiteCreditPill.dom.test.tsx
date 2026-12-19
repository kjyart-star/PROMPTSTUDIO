// @vitest-environment jsdom
/** 크레딧 알약 — 남은 % 글자·막대: 97%·12%(경고색)·기준 없음(그리지 않음) */
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SuiteCreditPill } from './SuiteCreditPill'

const answer = (body: unknown) =>
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => body })))

beforeEach(() => {
  document.cookie = 'sb-abc-auth-token=x'
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  document.cookie = 'sb-abc-auth-token=; max-age=0'
})

describe('SuiteCreditPill 남은 비율', () => {
  it('97% — 글자와 막대, 경고 아님', async () => {
    answer({ balance: 97_000_000, baseline: 100_000_000 })
    const { container } = render(<SuiteCreditPill />)
    await waitFor(() => expect(container.querySelector('[data-credit-percent]')?.textContent).toBe('97%'))
    const bar = screen.getByRole('progressbar')
    expect(bar.getAttribute('aria-valuenow')).toBe('97')
    expect(bar.getAttribute('data-low')).toBe('false')
    expect(container.querySelector('a')?.getAttribute('aria-label')).toContain('97% 남음')
    expect(container.querySelector('a')?.getAttribute('title')).toBeNull()
  })
  it('12% — 경고 색', async () => {
    answer({ balance: 12_000_000, baseline: 100_000_000 })
    const { container } = render(<SuiteCreditPill />)
    await waitFor(() => expect(screen.getByRole('progressbar')).toBeTruthy())
    expect(screen.getByRole('progressbar').getAttribute('data-low')).toBe('true')
    expect(container.querySelector<HTMLElement>('[data-credit-percent]')!.style.color).toBe('var(--suite-destructive)')
  })
  it('기준 없음 — 글자도 막대도 그리지 않는다', async () => {
    answer({ balance: 186_863_000, baseline: null })
    const { container } = render(<SuiteCreditPill />)
    await waitFor(() => expect(container.textContent).toContain('186,863'))
    expect(container.querySelector('[data-credit-percent]')).toBeNull()
    expect(screen.queryByRole('progressbar')).toBeNull()
  })
})
