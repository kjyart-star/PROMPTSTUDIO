// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'
import Page from './page'

vi.mock('next/link', () => ({ default: ({ href, children, ...r }: any) => <a href={href} {...r}>{children}</a> }))
afterEach(cleanup)

describe('만든 곡의 권리와 이용', () => {
  it('상업 이용 범위·소유 불주장·보증 부인·개정일이 있고 크레딧 수치는 적지 않는다', () => {
    const text = render(<Page />).container.textContent ?? ''
    expect(text).toMatch(/소유를 주장하지 않/)
    expect(text).toMatch(/누가 언제 만들었는지/)
    expect(text).toMatch(/기록을 근거로/)
    expect(text).toMatch(/중계 서비스/)
    expect(text).toMatch(/고의나 중대한 과실/)
    expect(text).toMatch(/개정일 2026-12-10/)
    expect(text).not.toMatch(/\d+개월/)
  })
})
