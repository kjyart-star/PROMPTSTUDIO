// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, cleanup, fireEvent, waitFor } from '@testing-library/react'
import EasyCreate from './EasyCreate'
import { inferPublishGenre } from './GenerateClient'

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))

const pair = {
  versionA: { title: '비 오는 밤', stylePrompt: 'korean ballad, piano, clear female vocal, 72 bpm', lyrics: '[Verse 1]\n비가 내리는 밤이면 네가 생각나\n[Chorus]\n돌아와 줘' },
  versionB: { title: '젖은 창가', stylePrompt: 'dreamy pop', lyrics: '[Verse 1]\n창가에 맺힌 빗방울 하나\n[Chorus]\n그리움' },
}

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('EasyCreate 간편 만들기', () => {
  it('한 줄 → 초안 → 고치기 → 확인 화면의 노래 만들기까지 (실행 전에는 생성 호출이 없다)', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, status: 200, json: async () => pair }))
    vi.stubGlobal('fetch', fetchMock)
    const onCreate = vi.fn()
    const { getByLabelText, getByText, getByRole } = render(
      <EasyCreate user={{ id: 'u' }} canUseAi draftPrice={1500} musicPrice={9000} onCreate={onCreate} onSwitchDetail={vi.fn()} />,
    )
    const draftBtn = getByRole('button', { name: /가사 초안 받기/ })
    expect((draftBtn as HTMLButtonElement).disabled).toBe(true)
    expect(draftBtn.textContent).toContain('✦')

    fireEvent.change(getByLabelText('어떤 노래를 만들까요?'), { target: { value: '비 오는 날 그리운 노래' } })
    fireEvent.click(getByText('발라드'))
    fireEvent.click(getByText('맑은 여성'))
    fireEvent.click(draftBtn)

    await waitFor(() => expect(getByLabelText('제목')).toBeTruthy())
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, { body: string }]
    expect(url).toContain('/api/generate-lyrics')
    const body = JSON.parse(init.body)
    expect(body.genre).toBe('Ballad')
    expect(body.language).toBe('한국어')
    expect(body.theme).toContain('clear female vocal')
    expect(onCreate).not.toHaveBeenCalled()

    fireEvent.change(getByLabelText('제목'), { target: { value: '내가 고친 제목' } })
    fireEvent.click(getByRole('button', { name: /이 가사로 노래 만들기/ }))
    expect(onCreate).toHaveBeenCalledTimes(1)
    expect(onCreate.mock.calls[0][0]).toMatchObject({ title: '내가 고친 제목', style: pair.versionA.stylePrompt, vocalGender: 'Female' })
    // 호출은 초안 한 번뿐 — 실제 음악 생성은 부모가 한다
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('다른 느낌 탭으로 바꾸면 B 안이 열린다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => pair })))
    const { getByLabelText, getByRole } = render(
      <EasyCreate user={{ id: 'u' }} canUseAi draftPrice={null} musicPrice={null} onCreate={vi.fn()} onSwitchDetail={vi.fn()} />,
    )
    fireEvent.change(getByLabelText('어떤 노래를 만들까요?'), { target: { value: '노래' } })
    fireEvent.click(getByRole('button', { name: /가사 초안 받기/ }))
    await waitFor(() => expect(getByLabelText('제목')).toBeTruthy())
    fireEvent.click(getByRole('tab', { name: /깊고 감성적인/ }))
    expect((getByLabelText('제목') as HTMLInputElement).value).toBe('젖은 창가')
  })

  it('서버가 거절하면 안내 문구를 보이고 입력은 그대로다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 402, json: async () => ({ error: '크레딧이 부족해요.' }) })))
    const { getByLabelText, getByRole, findByRole } = render(
      <EasyCreate user={{ id: 'u' }} canUseAi draftPrice={1500} musicPrice={9000} onCreate={vi.fn()} onSwitchDetail={vi.fn()} />,
    )
    fireEvent.change(getByLabelText('어떤 노래를 만들까요?'), { target: { value: '노래' } })
    fireEvent.click(getByRole('button', { name: /가사 초안 받기/ }))
    expect((await findByRole('alert')).textContent).toContain('크레딧이 부족해요')
    expect((getByLabelText('어떤 노래를 만들까요?') as HTMLTextAreaElement).value).toBe('노래')
  })

  it('AI 기능이 닫혀 있으면 준비 중 안내, 비로그인이면 로그인 안내', () => {
    const a = render(<EasyCreate user={{ id: 'u' }} canUseAi={false} draftPrice={null} musicPrice={null} onCreate={vi.fn()} onSwitchDetail={vi.fn()} />)
    expect(a.container.textContent).toContain('준비 중')
    cleanup()
    const b = render(<EasyCreate user={null} canUseAi draftPrice={null} musicPrice={null} onCreate={vi.fn()} onSwitchDetail={vi.fn()} />)
    expect(b.container.textContent).toContain('로그인')
  })
})

describe('inferPublishGenre 공개 장르 미리 고르기', () => {
  it('스타일 문장에서 장르를 찾고, 없으면 빈 값', () => {
    expect(inferPublishGenre({ prompt: 'Korean City Pop, groovy bass' })).toBe('City Pop')
    expect(inferPublishGenre({ prompt: 'korean ballad, piano' })).toBe('Pop')
    expect(inferPublishGenre({ form: { style: 'hip hop, 90bpm' } })).toBe('Hip Hop')
    expect(inferPublishGenre({ prompt: 'weird noise' })).toBe('')
  })
})
