// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'
import { HomeStrips } from './HomeStrips'
afterEach(cleanup)
describe('HomeStrips', () => {
  it('둘 다 비어 있으면 아무것도 그리지 않는다', () => {
    const { container } = render(<HomeStrips rising={[]} categories={[]} />)
    expect(container.innerHTML).toBe('')
  })
  it('급상승이 없으면 그 띠만 숨기고 상황별은 보인다', () => {
    const { queryByLabelText, getByText } = render(<HomeStrips rising={[]} categories={[{ id: 'rain', ko: '비 오는 날', count: 1 }]} />)
    expect(queryByLabelText('지금 급상승')).toBeNull()
    expect(getByText('비 오는 날').closest('a')!.getAttribute('href')).toBe('/charts?category=rain')
  })
  it('급상승 곡은 상세 페이지로 링크한다', () => {
    const { getByText } = render(<HomeStrips rising={[{ id: 'a', title: '곡A', coverUrl: null, artistName: '가수', gain: 3 }]} categories={[]} />)
    expect(getByText('곡A').closest('a')!.getAttribute('href')).toBe('/tracks/a')
  })
})
