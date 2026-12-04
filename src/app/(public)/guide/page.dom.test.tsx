// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import GuidePage from './page'

vi.mock('next/link', () => ({ default: ({ href, children, ...r }: any) => <a href={href} {...r}>{children}</a> }))
afterEach(cleanup)

describe('업로드 기준 페이지', () => {
  it('같은 곡 확인·권리 침해 신고 링크·제재 단계·정산 대상 안내가 있고, 결정 전인 배분 방식·이벤트 기록·주민번호는 적지 않는다', () => {
    const { container } = render(<GuidePage />)
    const text = container.textContent ?? ''
    expect(text).toMatch(/소리 지문으로 같은 곡 확인/)
    expect(text).toMatch(/안내 → 경고 → 올리기 7일 제한 → 30일 정지 → 계정 해지/)
    expect(text).toMatch(/로그인한 회원이 들은 재생으로만/)
    expect(text).not.toMatch(/주민(등록)?번호를 (받|수집)/)
    expect(text).not.toMatch(/이벤트 기간 기록/)
    expect((screen.getByRole('link', { name: '권리 침해 신고' }) as HTMLAnchorElement).getAttribute('href')).toBe('/rights')
  })
})
