// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: null } }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }),
    storage: { from: () => ({}) },
  }),
}))
import AccountClient from './AccountClient'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('계정 설정 — 혜택 소식 토글', () => {
  it('기본은 꺼짐이고, 켜면 서버에 optIn=true 를 보낸다', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes('/api/account/marketing')) {
        return new Response(JSON.stringify(init?.method === 'POST' ? { optIn: true } : { optIn: false }), { status: 200 })
      }
      return new Response('{}', { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)
    render(<AccountClient user={{ id: 'u1', email: 'a@b.co', app_metadata: { providers: ['google'] } }} />)
    const sw = screen.getByRole('switch') as HTMLInputElement
    expect(sw.checked).toBe(false)
    fireEvent.click(sw)
    await waitFor(() => expect(sw.checked).toBe(true))
    const call = fetchMock.mock.calls.find((c) => (c[1] as RequestInit | undefined)?.method === 'POST' && String(c[0]).includes('marketing'))
    expect(JSON.parse((call![1] as RequestInit).body as string)).toEqual({ optIn: true })
  })
})
