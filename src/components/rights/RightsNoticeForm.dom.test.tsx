// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { RightsNoticeForm } from './RightsNoticeForm'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('권리 침해 신고 양식', () => {
  it('칸을 채워 접수하면 서버로 보내고 접수번호를 보여 준다', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ ok: true, receipt: 12 }), { status: 200 }))
    vi.stubGlobal('fetch', f)
    render(<RightsNoticeForm />)
    fireEvent.change(screen.getByLabelText('권리자(또는 대리인) 이름'), { target: { value: '홍길동' } })
    fireEvent.change(screen.getByLabelText(/연락처/), { target: { value: 'a@b.com' } })
    fireEvent.change(screen.getByLabelText('침해가 의심되는 곡 주소'), { target: { value: 'https://cookieplay.app/music/tracks/11111111-1111-4111-8111-111111111111' } })
    fireEvent.change(screen.getByLabelText('권리를 가지고 있다는 근거'), { target: { value: '제가 만든 곡입니다' } })
    fireEvent.change(screen.getByLabelText('어떤 점이 침해인지'), { target: { value: '허락 없이 올라와 있어요' } })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: '신고 접수' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/접수번호는 12/))
    const body = JSON.parse((f.mock.calls[0] as any)[1].body)
    expect(body.declaration).toBe(true)
    expect(body.kind).toBe('copyright')
  })
  it('서버가 거절하면 이유를 그대로 보여 준다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: '이름을 적어 주세요.' }), { status: 400 })))
    render(<RightsNoticeForm />)
    fireEvent.click(screen.getByRole('button', { name: '신고 접수' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('이름을 적어 주세요.'))
  })
})
