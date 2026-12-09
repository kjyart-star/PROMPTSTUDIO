// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'
import { useRef } from 'react'
import { useMediaSession } from './useMediaSession'

const handlers: Record<string, any> = {}
const session: any = { metadata: null, playbackState: 'none', setPositionState: vi.fn(), setActionHandler: vi.fn((a: string, f: any) => { handlers[a] = f }) }
const next = vi.fn()
const prev = vi.fn()

function Harness({ id = 't1' }: { id?: string }) {
  const ref = useRef<HTMLAudioElement>(null)
  useMediaSession(ref, { title: `곡 ${id}`, artist: '가수', cover: '/cover.png' }, { next, prev }, id)
  return <audio ref={ref} />
}

beforeEach(() => {
  for (const k of Object.keys(handlers)) delete handlers[k]
  session.metadata = null
  vi.clearAllMocks()
  Object.defineProperty(navigator, 'mediaSession', { configurable: true, value: session })
  vi.stubGlobal('MediaMetadata', class { constructor(public init: any) { Object.assign(this, init) } })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('useMediaSession', () => {
  it('곡 정보(절대 주소 아트워크)와 액션 핸들러를 등록한다', () => {
    render(<Harness />)
    expect(session.metadata.title).toBe('곡 t1')
    expect(session.metadata.artist).toBe('가수')
    expect(session.metadata.artwork[0].src).toMatch(/^https?:\/\//)
    expect(session.metadata.artwork[0].type).toBe('image/png')
    for (const a of ['play', 'pause', 'nexttrack', 'previoustrack', 'seekto']) expect(typeof handlers[a]).toBe('function')
    expect(handlers.seekbackward).toBeNull()
    expect(handlers.seekforward).toBeNull()
  })

  it('다음·이전 핸들러는 전달한 큐 이동 함수를 부른다', () => {
    render(<Harness />)
    handlers.nexttrack(); handlers.previoustrack()
    expect(next).toHaveBeenCalledTimes(1)
    expect(prev).toHaveBeenCalledTimes(1)
  })

  it('곡이 바뀌면 곡 정보를 갱신하고, audio 이벤트마다 재생 상태를 맞춘다', () => {
    const { container, rerender } = render(<Harness />)
    rerender(<Harness id="t2" />)
    expect(session.metadata.title).toBe('곡 t2')
    const a = container.querySelector('audio')!
    Object.defineProperty(a, 'paused', { configurable: true, value: false })
    Object.defineProperty(a, 'duration', { configurable: true, value: 120 })
    a.dispatchEvent(new Event('play'))
    expect(session.playbackState).toBe('playing')
    expect(session.setPositionState).toHaveBeenCalled()
    Object.defineProperty(a, 'paused', { configurable: true, value: true })
    a.dispatchEvent(new Event('pause'))
    expect(session.playbackState).toBe('paused')
  })

  it('언마운트하면 핸들러를 해제한다', () => {
    const { unmount } = render(<Harness />)
    unmount()
    expect(handlers.nexttrack).toBeNull()
  })
})
