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
    // 가입 모드의 구글 버튼은 생년월일·약관을 채우기 전까지 잠겨 있다
    expect((screen.getByRole('button', { name: /Google로 가입/ }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: '로그인하기' }))
    fireEvent.click(screen.getByRole('button', { name: /Google로 로그인/ }))
    expect(signInWithOAuth).toHaveBeenCalledWith(expect.objectContaining({ provider: 'google' }))
  })
})

function pickBirth(y: string, m: string, d: string) {
  fireEvent.change(screen.getByLabelText('태어난 해'), { target: { value: y } })
  fireEvent.change(screen.getByLabelText('태어난 달'), { target: { value: m } })
  fireEvent.change(screen.getByLabelText('태어난 날'), { target: { value: d } })
}

describe('가입 탭 법적 요건', () => {
  const openSignup = () => {
    render(<LoginPage />)
    fireEvent.click(screen.getByRole('button', { name: '무료 가입하기' }))
  }
  const thisYear = new Date().getFullYear()

  it('13세 값을 넣으면 차단 문구가 뜨고 가입·구글 버튼이 잠긴다', () => {
    openSignup()
    pickBirth(String(thisYear - 13), '6', '15')
    fireEvent.click(screen.getByLabelText(/이용약관/))
    expect(screen.getByText('만 14세 미만은 가입할 수 없어요.')).toBeTruthy()
    expect((screen.getByRole('button', { name: /^가입하기/ }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: /Google로 가입/ }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('20세 값 + 약관 체크 전에는 잠기고, 체크하면 열리며 확인 문구를 거친다', () => {
    openSignup()
    expect(screen.getByText('만 14세 이상만 가입할 수 있어요.')).toBeTruthy()
    pickBirth(String(thisYear - 20), '3', '5')
    const submit = () => screen.getByRole('button', { name: /^가입하기/ }) as HTMLButtonElement
    expect(submit().disabled).toBe(true)
    fireEvent.click(screen.getByLabelText(/이용약관/))
    expect(submit().disabled).toBe(false)
    fireEvent.change(screen.getByLabelText('이메일'), { target: { value: 'a@b.co' } })
    fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: 'abcdefghij1' } })
    fireEvent.click(submit())
    expect(screen.getByText(`입력한 생년월일이 ${thisYear - 20}년 3월 5일 맞나요?`)).toBeTruthy()
  })

  it('선택 동의는 기본 해제, 안내 문구·실제 약관 링크가 있다', () => {
    openSignup()
    expect((screen.getByLabelText(/새 기능·혜택 소식/) as HTMLInputElement).checked).toBe(false)
    expect((screen.getByLabelText(/이용약관/) as HTMLInputElement).checked).toBe(false)
    expect(screen.getByText(/쿠키플레이는 생성형 AI로 이미지·영상·음악·대화를 만드는 서비스예요/)).toBeTruthy()
    const hrefs = Array.from(document.querySelectorAll('a')).map((a) => a.getAttribute('href'))
    expect(hrefs).toContain('https://cookieplay.app/terms')
    expect(hrefs).toContain('https://cookieplay.app/privacy')
    expect(hrefs).toContain('https://cookieplay.app/refund')
    expect(hrefs).toContain('https://cookieplay.app/youth')
    expect(hrefs).not.toContain('#')
  })
})
