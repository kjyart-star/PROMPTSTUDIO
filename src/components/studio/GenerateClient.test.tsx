// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup, waitFor, fireEvent } from '@testing-library/react'

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))
vi.mock('@/lib/credits/useSuiteCredits', () => ({
  useSuiteCredits: () => ({ balance: 100, loading: false, refresh: vi.fn(), prices: {}, getPrice: () => 0 }),
}))
vi.mock('./StudioAudioDuration', () => ({ AudioDuration: () => <span>3:00</span> }))

import { GenerateClient } from './GenerateClient'
import TrackMenu from './TrackMenu'
import { usePlayerStore } from '@/stores/playerStore'

const rows = [
  { id: 'a', title: 'Song A', status: 'completed', audio_url: 'audio/a.mp3', image_url: '', prompt: 'pop', created_at: '2026-10-02', form: {} },
  { id: 'b', title: 'Song B', status: 'completed', audio_url: 'audio/b.mp3', image_url: '', prompt: 'rock', created_at: '2026-10-01', form: {} },
]

beforeEach(() => {
  const mem: Record<string, string> = { 'studio-detail-collapsed': '1' }
  vi.stubGlobal('localStorage', { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v }, removeItem: () => {} })
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => rows })))
  usePlayerStore.setState({ currentTrack: null, isPlaying: false, queue: [], queueIndex: -1 })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('GenerateClient 곡 행 클릭', () => {
  it('행 한 번 클릭 → 재생 상태 + 상세 패널(접혀 있어도)에 그 곡, 다른 곡을 누르면 상세도 바뀐다', async () => {
    const { findByText, container } = render(<GenerateClient user={{ id: 'u', email: 'u@x.y' }} />)
    const rowB = (await findByText('Song B')).closest('[role=button]') as HTMLElement
    const rowA = (await findByText('Song A')).closest('[role=button]') as HTMLElement
    const detail = () => container.querySelectorAll('aside')[0]?.textContent ?? ''

    fireEvent.click(rowA)
    await waitFor(() => expect(usePlayerStore.getState().currentTrack?.id).toBe('a'))
    expect(usePlayerStore.getState().isPlaying).toBe(true)
    await waitFor(() => expect(detail()).toContain('Song A'))
    // 접힌 레일이 아니라 펼쳐진 패널이어야 한다
    expect(container.querySelector('aside button[aria-expanded="true"]')).not.toBeNull()

    fireEvent.click(rowB)
    await waitFor(() => expect(usePlayerStore.getState().currentTrack?.id).toBe('b'))
    await waitFor(() => expect(detail()).toContain('Song B'))
  })

  it('행 안의 아이콘 버튼은 재생·상세를 건드리지 않는다', async () => {
    const { findByText, container } = render(<GenerateClient user={{ id: 'u', email: 'u@x.y' }} />)
    const rowA = (await findByText('Song A')).closest('[role=button]') as HTMLElement
    const icon = rowA.querySelector('button') as HTMLElement
    fireEvent.click(icon)
    expect(usePlayerStore.getState().currentTrack).toBeNull()
    expect(container.querySelector('aside')).toBeNull()
  })
})

describe('GenerateClient 대기열', () => {
  it('목록에서 곡을 재생하면 대기열 길이가 목록과 같고 누른 곡이 현재 위치이며, 휴지통·주소 없는 곡은 빠진다', async () => {
    const withExtras = [
      ...rows,
      { id: 'c', title: 'Song C', status: 'completed', audio_url: 'audio/c.mp3', trashed_at: '2026-10-03', created_at: '2026-10-01', form: {} },
      { id: 'd', title: 'Song D', status: 'completed', audio_url: '', created_at: '2026-10-01', form: {} },
    ]
    vi.stubGlobal('fetch', vi.fn(async (u: string) => ({ ok: true, json: async () => (String(u).includes('signed-url') ? { signedUrl: 'https://x.test/s' } : withExtras) })))
    const { findByText } = render(<GenerateClient user={{ id: 'u', email: 'u@x.y' }} />)
    fireEvent.click((await findByText('Song B')).closest('[role=button]') as HTMLElement)
    await waitFor(() => expect(usePlayerStore.getState().currentTrack?.id).toBe('b'))
    const { queue, queueIndex } = usePlayerStore.getState()
    expect(queue.map((t) => t.id)).toEqual(['a', 'b'])
    expect(queue[queueIndex].id).toBe('b')
    // 다음 곡은 아직 주소를 받지 않은 저장소 경로(지연 해석)
    expect(queue[0].file_url).toBe('audio/a.mp3')
  })
})

describe('GenerateClient 곡 ⋯ 메뉴', () => {
  it('곡마다 ⋯ 메뉴가 있고 간단 마스터링으로 들어간다, 아이콘 버튼엔 aria-label 이 있다', async () => {
    const onQuick = vi.fn()
    const renderTrackMenu = (item: any, buttonClass: string, iconClass: string) => (
      <TrackMenu uiLanguage="KO" item={item} playlists={[]} signedIn buttonClass={buttonClass} iconClass={iconClass}
        onUpdate={() => {}} onRestorePrompt={() => {}} onPublish={() => {}} onMastering={() => {}} onQuickMaster={onQuick}
        onEditTiming={() => {}} onAlbumArt={() => {}} onStem={() => {}} artMilli={1000} stemMilli={3000} onDownload={() => {}} onTrash={() => {}} />
    )
    const { findByText, container, getAllByLabelText, getByText } = render(
      <GenerateClient user={{ id: 'u', email: 'u@x.y' }} renderTrackMenu={renderTrackMenu} />,
    )
    await findByText('Song A')
    expect(getAllByLabelText('더보기')).toHaveLength(2)
    expect(getAllByLabelText(/좋아요|Like/).length).toBe(2)
    expect(getAllByLabelText(/다운로드|Download/).length).toBe(2)
    expect(getAllByLabelText(/재생|Play/).length).toBeGreaterThanOrEqual(2)
    fireEvent.click(getAllByLabelText('더보기')[0])
    // 이 곡들은 Suno 곡 id 가 없어 스템 항목은 아예 보이지 않는다(눌러 보고 실패하는 일 금지)
    expect(container.textContent).not.toContain('스템 분리')
    expect(getByText('✦1')).toBeTruthy()
    fireEvent.click(getByText('마스터링'))
    expect(onQuick).toHaveBeenCalled()
    // 메뉴를 눌러도 곡이 재생되지 않는다
    expect(usePlayerStore.getState().currentTrack).toBeNull()
    expect(container).toBeTruthy()
  })
})

describe('GenerateClient 재생은 서버 서명 주소로', () => {
  it('저장소 경로 곡을 누르면 서버 서명 라우트로 받은 https 주소를 플레이어에 넘긴다', async () => {
    const f = vi.fn(async (url: string) => {
      if (String(url).includes('/api/tracks/signed-url')) return new Response(JSON.stringify({ signedUrl: 'https://signed.example/a.mp3?t=1' }))
      return new Response(JSON.stringify(rows))
    })
    vi.stubGlobal('fetch', f)
    const { findByText } = render(<GenerateClient user={{ id: 'u', email: 'u@x.y' }} />)
    const rowA = (await findByText('Song A')).closest('[role=button]') as HTMLElement
    fireEvent.click(rowA)
    await waitFor(() => expect(usePlayerStore.getState().currentTrack?.file_url).toBe('https://signed.example/a.mp3?t=1'))
    expect((usePlayerStore.getState().currentTrack as any).raw_file_url).toBe('audio/a.mp3')
  })
})

describe('GenerateClient 곡 목록 행 휴지통 아이콘', () => {
  it('행마다 휴지통 아이콘이 있고 누르면 확인 단계로 넘기며 곡은 재생되지 않는다', async () => {
    const onTrash = vi.fn()
    const { findByText, getAllByLabelText, container } = render(
      <GenerateClient user={{ id: 'u', email: 'u@x.y' }} onTrashTrack={onTrash} />,
    )
    await findByText('Song A')
    const btns = getAllByLabelText(/휴지통으로 이동|Move to trash/)
    expect(btns).toHaveLength(2)
    fireEvent.click(btns[0])
    expect(onTrash).toHaveBeenCalledTimes(1)
    expect(onTrash.mock.calls[0][0].id).toBe('a')
    expect(usePlayerStore.getState().currentTrack).toBeNull()
    // 상세 패널에는 큰 휴지통 버튼이 없다
    expect(container.textContent).not.toMatch(/휴지통으로 이동/)
  })

  it('공개 곡의 휴지통 아이콘은 비활성이다', async () => {
    const pub = [{ ...rows[0], is_published: true }, rows[1]]
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => pub })))
    const onTrash = vi.fn()
    const { findByText, getAllByLabelText } = render(<GenerateClient user={{ id: 'u', email: 'u@x.y' }} onTrashTrack={onTrash} />)
    await findByText('Song A')
    const btns = getAllByLabelText(/휴지통으로 이동|Move to trash/) as HTMLButtonElement[]
    expect(btns.filter((b) => b.disabled)).toHaveLength(1)
    fireEvent.click(btns.find((b) => b.disabled)!)
    expect(onTrash).not.toHaveBeenCalled()
  })
})

describe('GenerateClient 배치(수노식 Create)', () => {
  beforeEach(() => { localStorage.setItem('language', 'ko') })

  it('곡 목록은 날짜별로 묶이고, 한 행에 64px 썸네일·제목·스타일·아이콘 줄이 있다', async () => {
    const { findByText, getAllByTestId, getByText } = render(<GenerateClient user={{ id: 'u', email: 'u@x.y' }} />)
    await findByText('Song A')
    await findByText('10월 2일')
    const rows = getAllByTestId('gen-song-row')
    expect(rows).toHaveLength(2)
    // 2026-10-02 · 10-01 은 서로 다른 날짜 묶음
    expect(getByText('10월 2일')).toBeTruthy()
    expect(getByText('10월 1일')).toBeTruthy()
    expect(rows[0].querySelector('.w-16.h-16')).not.toBeNull()
    expect(rows[0].textContent).toContain('pop')
    expect(rows[0].querySelector('[aria-label="다운로드"]')).not.toBeNull()
    expect(rows[0].querySelector('[aria-label="공개로 설정"]')).not.toBeNull()
  })

  it('간단/상세 토글: 간단이면 스타일·제목 칸이 숨고 곡 설명 칸만 남는다', async () => {
    const { getByRole, queryByLabelText, getByLabelText, findByLabelText } = render(<GenerateClient user={{ id: 'u', email: 'u@x.y' }} />)
    expect(await findByLabelText('스타일')).toBeTruthy()
    fireEvent.click(getByRole('radio', { name: '간단' }))
    expect(queryByLabelText('스타일')).toBeNull()
    expect(queryByLabelText('곡 제목')).toBeNull()
    expect(getByLabelText('곡 설명')).toBeTruthy()
  })

  it('더 많은 설정은 접혀 있다가 펼치면 보컬·제외 스타일·강도 슬라이더가 나온다', async () => {
    const { getByText, queryByLabelText, getByLabelText, findByText } = render(<GenerateClient user={{ id: 'u', email: 'u@x.y' }} />)
    fireEvent.click(await findByText('더 많은 설정'))
    expect(getByLabelText('빼고 싶은 스타일')).toBeTruthy()
    expect(getByLabelText('스타일 강도')).toBeTruthy()
    expect(getByText('남성')).toBeTruthy()
  })

  it('스타일 칩을 누르면 스타일 칸에 붙고 칩은 사라진다', async () => {
    const { getByText, getByLabelText, queryByText, findByLabelText } = render(<GenerateClient user={{ id: 'u', email: 'u@x.y' }} />)
    await findByLabelText('스타일')
    fireEvent.click(getByText('+ City Pop'))
    expect((getByLabelText('스타일') as HTMLTextAreaElement).value).toBe('City Pop')
    fireEvent.click(getByText('+ Jazz'))
    expect((getByLabelText('스타일') as HTMLTextAreaElement).value).toBe('City Pop, Jazz')
    expect(queryByText('+ City Pop')).toBeNull()
  })
})

describe('GenerateClient 공개 — 모든 공개는 「가사 싱크 확인」을 거친다', () => {
  beforeEach(() => { localStorage.setItem('language', 'ko') })
  it('보컬곡의 지구본(공개로 설정)을 누르면 공개 창에 싱크 확인 단계 안내와 「다음: 가사 싱크 확인」 버튼이 보인다', async () => {
    const vocal = [{ ...rows[0], lyrics: '[Verse]\n첫째 줄입니다\n둘째 줄입니다' }, rows[1]]
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => vocal })))
    const { findByText, getAllByTestId, findByText: find2 } = render(<GenerateClient user={{ id: 'u', email: 'u@x.y' }} />)
    await findByText('Song A')
    fireEvent.click(getAllByTestId('gen-song-row')[0].querySelector('[aria-label="공개로 설정"]') as HTMLElement)
    expect(await find2('다음: 가사 싱크 확인')).toBeTruthy()
    expect(await find2(/② 가사 싱크 확인/)).toBeTruthy()
  })
  it('경음악(가사 없음)은 싱크 단계 없이 바로 「차트에 올리기」 창', async () => {
    const { findByText, getAllByTestId } = render(<GenerateClient user={{ id: 'u', email: 'u@x.y' }} />)
    await findByText('Song B')
    fireEvent.click(getAllByTestId('gen-song-row')[1].querySelector('[aria-label="공개로 설정"]') as HTMLElement)
    expect(await findByText('차트에 올리기 (공개)')).toBeTruthy()
    expect(document.body.textContent).not.toContain('다음: 가사 싱크 확인')
  })
})

describe('GenerateClient 차트에 올리기 · 간편 만들기 이어받기', () => {
  beforeEach(() => { localStorage.setItem('language', 'ko') })
  it('공개 전 곡에는 「차트에 올리기」 버튼이 있고 누르면 공개 창이 열린다(장르는 스타일에서 미리 골라 둔다)', async () => {
    const withStyle = [{ ...rows[1], prompt: 'korean city pop, groovy' }, rows[0]]
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => withStyle })))
    const { findByText, getAllByTestId, container } = render(<GenerateClient user={{ id: 'u', email: 'u@x.y' }} />)
    await findByText('Song B')
    const rowBtn = Array.from(getAllByTestId('gen-song-row')).find((r) => r.textContent?.includes('Song B'))!.querySelector('button.rounded-full') as HTMLElement
    expect(rowBtn.textContent).toBe('차트에 올리기')
    fireEvent.click(rowBtn)
    expect(await findByText('차트에 올리기 (공개)')).toBeTruthy()
    const select = Array.from(container.ownerDocument.querySelectorAll('select')).find((el) => el.textContent?.includes('장르 선택')) as HTMLSelectElement
    expect(select.value).toBe('City Pop')
  })

  it('공개 창에서 상황 카테고리를 최대 2개까지 고르고, 공개 요청에 categories 로 보낸다', async () => {
    const calls: any[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: any) => {
      if (init?.method === 'PUT') { calls.push(JSON.parse(init.body)); return { ok: true, json: async () => ({ is_published: true, form: {} }) } }
      return { ok: true, json: async () => [{ ...rows[1], prompt: 'korean city pop' }, rows[0]] }
    }))
    const { findByText, getAllByTestId, getByText } = render(<GenerateClient user={{ id: 'u', email: 'u@x.y' }} />)
    await findByText('Song B')
    const rowBtn = Array.from(getAllByTestId('gen-song-row')).find((r) => r.textContent?.includes('Song B'))!.querySelector('button.rounded-full') as HTMLElement
    fireEvent.click(rowBtn)
    await findByText('차트에 올리기 (공개)')
    fireEvent.click(getByText('드라이브'))
    fireEvent.click(getByText('비 오는 날'))
    const third = getByText('여행') as HTMLButtonElement
    expect(third.disabled).toBe(true)
    fireEvent.click(Array.from(document.querySelectorAll('button')).find((b) => b.textContent === '차트에 올리기' && !b.className.includes('rounded-full')) as HTMLElement)
    await waitFor(() => expect(calls.length).toBe(1))
    expect(calls[0].categories).toEqual(['drive', 'rain'])
  })

  it('autoStart 이면 열리자마자 한 번만 생성 요청을 보낸다(내 곡 목록 읽기와 별개로 history·generate 호출)', async () => {
    const calls: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: any) => {
      calls.push(`${init?.method || 'GET'} ${url}`)
      if (String(url).includes('/api/song-history') && init?.method === 'POST') return { ok: true, json: async () => ({ id: 'h1' }) }
      if (String(url).includes('/api/music/generate')) return { ok: true, json: async () => ({ taskId: 't1', balance: 1 }) }
      return { ok: true, json: async () => [] }
    }))
    render(<GenerateClient user={{ id: 'u' }} initialPrompt="[Verse]\n가사 가사" initialStyle="ballad" initialTitle="제목" autoStart />)
    await waitFor(() => expect(calls.filter((c) => c.includes('/api/music/generate')).length).toBe(1))
    await new Promise((r) => setTimeout(r, 50))
    expect(calls.filter((c) => c.includes('/api/music/generate')).length).toBe(1)
  })

  it('autoStart 가 없으면 생성 요청을 보내지 않는다', async () => {
    const f = vi.fn(async () => ({ ok: true, json: async () => [] }))
    vi.stubGlobal('fetch', f)
    render(<GenerateClient user={{ id: 'u' }} initialPrompt="가사" initialStyle="ballad" initialTitle="제목" />)
    await new Promise((r) => setTimeout(r, 50))
    expect(f.mock.calls.some((c: any[]) => String(c[0]).includes('/api/music/generate'))).toBe(false)
  })
})

describe('GenerateClient listOnly (간편 만들기 아래 「내 노래」)', () => {
  it('입력 패널 없이 곡 목록만, 10곡까지, 안내 문구와 보관함 링크', async () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, title: `Song ${i}`, status: 'completed', audio_url: `audio/${i}.mp3`, image_url: '', prompt: 'pop', created_at: `2026-10-${String(i + 1).padStart(2, '0')}`, form: {} }))
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => many })))
    const onLib = vi.fn()
    const { findByText, container, getByText, queryByTestId, getAllByTestId } = render(
      <GenerateClient user={{ id: 'u', email: 'u@x.y' }} listOnly onOpenLibrary={onLib} onReuseTrack={vi.fn()} />,
    )
    await findByText('Song 11')
    expect(getByText('내 노래')).toBeTruthy()
    expect(container.textContent).toContain('창을 닫아도 계속 만들어지고')
    expect(queryByTestId('gen-input-panel')).toBeNull()
    expect(getAllByTestId('gen-song-row')).toHaveLength(10)
    fireEvent.click(getByText(/보관함에서 전체 보기/))
    expect(onLib).toHaveBeenCalled()
  })

  it('다시 만들기(지팡이)는 상세로 곡을 넘기고, 재생은 같은 동작이며, 빈 상태 문구가 있다', async () => {
    const onReuse = vi.fn()
    const { findByText, getAllByLabelText } = render(
      <GenerateClient user={{ id: 'u', email: 'u@x.y' }} listOnly onReuseTrack={onReuse} />,
    )
    await findByText('Song A')
    fireEvent.click(getAllByLabelText('이 설정으로 다시 만들기')[0])
    expect(onReuse).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }))
    fireEvent.click((await findByText('Song B')).closest('[role=button]') as HTMLElement)
    await waitFor(() => expect(usePlayerStore.getState().currentTrack?.id).toBe('b'))
    cleanup()
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => [] })))
    const r = render(<GenerateClient user={{ id: 'u', email: 'u@x.y' }} listOnly />)
    await r.findByText(/아직 만든 노래가 없어요/)
  })
})
