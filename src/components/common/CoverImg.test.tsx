// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { render, fireEvent } from '@testing-library/react'
import { CoverImg } from './CoverImg'
import { persistentCoverUrl } from '@/components/studio/mastering/actions'

describe('CoverImg', () => {
  it('표지가 없으면 기본 그림', () => {
    const { container } = render(<CoverImg src="" />)
    expect(container.querySelector('img')!.getAttribute('src')).toContain('default-album.png')
  })
  it('깨진 표지는 원곡 표지 → 기본 그림 순서', () => {
    const { container } = render(<CoverImg src="https://x/broken.png" fallbackSrc="https://x/orig.png" />)
    const img = () => container.querySelector('img')!
    expect(img().getAttribute('src')).toBe('https://x/broken.png')
    fireEvent.error(img())
    expect(img().getAttribute('src')).toBe('https://x/orig.png')
    fireEvent.error(img())
    expect(img().getAttribute('src')).toContain('default-album.png')
  })
  it('blob 표지는 저장하지 않는다', () => {
    expect(persistentCoverUrl('blob:http://a/1')).toBeNull()
    expect(persistentCoverUrl('https://a/c.png')).toBe('https://a/c.png')
  })
})
