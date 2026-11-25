// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'

const getUser = vi.fn(async () => ({ data: { user: null } }))
const signInWithOAuth = vi.fn(async () => ({ error: null }))
let params = new URLSearchParams('')
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({ auth: { getUser, signInWithOAuth } }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => params }))
// eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
vi.mock('next/image', () => ({ default: ({ fill: _f, priority: _p, unoptimized: _u, ...p }: any) => <img {...p} /> }))
import LoginPage from './page'

afterEach(() => { cleanup(); params = new URLSearchParams('') })

describe('로그인 화면 디자인', () => {
  it('3D 쿠키 캐릭터(메인 히어로 자산)를 쓰고 옛 2D 일러스트는 없다', () => {
    const { container } = render(<LoginPage />)
    const srcs = Array.from(container.querySelectorAll('img')).map((i) => i.getAttribute('src') || '')
    expect(srcs.filter((s) => s.endsWith('/images/auth-cookie-3d.webp')).length).toBe(2) // 데스크톱 패널 + 모바일 배너
    expect(srcs.some((s) => s.includes('auth-cookie-dj'))).toBe(false)
  })

  it('제목·체크 목록·폼(구글·이메일·비밀번호·제출)이 그대로 있다', () => {
    render(<LoginPage />)
    expect(screen.getByText('만들고, 올리고, 즐깁니다')).toBeTruthy()
    expect(screen.getByText('쿠키플레이 서비스 어디서나 같은 계정')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Google로 로그인/ })).toBeTruthy()
    expect(screen.getByLabelText('이메일')).toBeTruthy()
    expect(screen.getByLabelText('비밀번호')).toBeTruthy()
    expect(screen.getByRole('button', { name: /^로그인/ })).toBeTruthy()
  })

  it('가입 전환과 구글 로그인 동작은 그대로', () => {
    render(<LoginPage />)
    fireEvent.click(screen.getByRole('button', { name: '무료 가입하기' }))
    expect(screen.getByRole('button', { name: /Google로 가입/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Google로 가입/ }))
    expect(signInWithOAuth).toHaveBeenCalledWith(expect.objectContaining({ provider: 'google' }))
  })
})
