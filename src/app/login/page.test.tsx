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

afterEach(() => { cleanup(); params = new URLSearchParams(''); vi.unstubAllEnvs() })

const openEmail = () => fireEvent.click(screen.getByRole('button', { name: '또는 이메일로' }))
const thisYear = new Date().getFullYear()

describe('로그인·가입 한 화면 (생년월일 스위치 꺼짐 = 기본)', () => {
  it('드래곤 배경 — 정지 그림이 두 칸에 깔린다', () => {
    const { container } = render(<LoginPage />)
    const srcs = Array.from(container.querySelectorAll('img')).map((i) => i.getAttribute('src') || '')
    expect(srcs.filter((s) => s.endsWith('/images/auth-dragon.webp')).length).toBe(2)
  })

  it('데스크톱 칸만 맞으면 드래곤 영상 하나가 음소거·반복으로 나오고, 동작 줄이기면 영상이 없다', () => {
    const original = window.matchMedia
    const fakeMatchMedia = (matching: string[]) => (query: string) => ({
      matches: matching.includes(query),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })
    try {
      window.matchMedia = fakeMatchMedia(['(min-width: 1024px)']) as unknown as typeof window.matchMedia
      const { container, unmount } = render(<LoginPage />)
      const videos = Array.from(container.querySelectorAll('video'))
      expect(videos).toHaveLength(1)
      expect(videos[0].getAttribute('src') || '').toMatch(/\/images\/auth-dragon\.mp4$/)
      expect(videos[0].muted).toBe(true)
      expect(videos[0].loop).toBe(true)
      unmount()

      window.matchMedia = fakeMatchMedia(['(min-width: 1024px)', '(prefers-reduced-motion: reduce)']) as unknown as typeof window.matchMedia
      const reduced = render(<LoginPage />)
      expect(reduced.container.querySelectorAll('video')).toHaveLength(0)
    } finally {
      window.matchMedia = original
    }
  })

  it('맨 위에 「Google로 시작하기」가 처음부터 열려 있고 체크박스·생년월일 칸이 없다', () => {
    render(<LoginPage />)
    const g = screen.getByRole('button', { name: /Google로 시작하기/ }) as HTMLButtonElement
    expect(g.disabled).toBe(false)
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
    expect(screen.queryByLabelText('태어난 해')).toBeNull()
    expect(screen.getByText(/에 동의하는 것으로 봐요/)).toBeTruthy()
    const hrefs = Array.from(document.querySelectorAll('a')).map((a) => a.getAttribute('href'))
    expect(hrefs).toContain('https://cookieplay.app/terms')
    expect(hrefs).toContain('https://cookieplay.app/privacy')
    fireEvent.click(g)
    expect(signInWithOAuth).toHaveBeenCalledWith(expect.objectContaining({ provider: 'google' }))
  })

  it('이메일은 접혀 있다가 펼치면 로그인·가입 모두 쓸 수 있고, 가입에도 체크박스가 없다', () => {
    render(<LoginPage />)
    expect(screen.queryByLabelText('이메일')).toBeNull()
    openEmail()
    expect(screen.getByLabelText('이메일')).toBeTruthy()
    expect(screen.getByRole('button', { name: /이메일로 로그인/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '이메일로 가입하기' }))
    expect((screen.getByRole('button', { name: /이메일로 가입하기/ }) as HTMLButtonElement).disabled).toBe(false)
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
  })

  it('구글에서 돌아온 직후 생년월일 화면(?step=legal)을 보여 주지 않는다', () => {
    params = new URLSearchParams('step=legal')
    render(<LoginPage />)
    expect(screen.queryByText('생년월일을 한 번만 알려 주세요')).toBeNull()
  })
})

describe('가입 탭 법적 요건 (스위치 켜짐)', () => {
  const openSignup = () => {
    vi.stubEnv('NEXT_PUBLIC_LEGAL_BIRTHDATE_REQUIRED', 'true')
    render(<LoginPage />)
    openEmail()
    fireEvent.click(screen.getByRole('button', { name: '이메일로 가입하기' }))
  }
  const pickBirth = (y: string, m: string, d: string) => {
    fireEvent.change(screen.getByLabelText('태어난 해'), { target: { value: y } })
    fireEvent.change(screen.getByLabelText('태어난 달'), { target: { value: m } })
    fireEvent.change(screen.getByLabelText('태어난 날'), { target: { value: d } })
  }

  it('13세 값을 넣으면 차단 문구가 뜨고 이메일 가입이 잠긴다', () => {
    openSignup()
    pickBirth(String(thisYear - 13), '6', '15')
    fireEvent.click(screen.getByLabelText(/이용약관/))
    expect(screen.getByText('만 14세 미만은 가입할 수 없어요.')).toBeTruthy()
    expect((screen.getByRole('button', { name: /이메일로 가입하기/ }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('20세 값 + 약관 체크 후에 열리며 확인 문구를 거친다', () => {
    openSignup()
    pickBirth(String(thisYear - 20), '3', '5')
    const submit = () => screen.getByRole('button', { name: /이메일로 가입하기/ }) as HTMLButtonElement
    expect(submit().disabled).toBe(true)
    fireEvent.click(screen.getByLabelText(/이용약관/))
    expect(submit().disabled).toBe(false)
    fireEvent.change(screen.getByLabelText('이메일'), { target: { value: 'a@b.co' } })
    fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: 'abcdefghij1' } })
    fireEvent.click(submit())
    expect(screen.getByText(`입력한 생년월일이 ${thisYear - 20}년 3월 5일 맞나요?`)).toBeTruthy()
  })

  it('구글에서 돌아온 직후(?step=legal) 생년월일 화면이 한 번 나온다', () => {
    vi.stubEnv('NEXT_PUBLIC_LEGAL_BIRTHDATE_REQUIRED', 'true')
    params = new URLSearchParams('step=legal')
    render(<LoginPage />)
    expect(screen.getByText('생년월일을 한 번만 알려 주세요')).toBeTruthy()
    expect(screen.getByLabelText('태어난 해')).toBeTruthy()
  })
})
