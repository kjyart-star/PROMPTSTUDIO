// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { render, fireEvent, waitFor } from '@testing-library/react'
import { ShareTrackButton } from './ShareTrackButton'

describe('ShareTrackButton', () => {
  it('누르면 공용 링크를 복사하고 안내 문구를 보인다', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const { getByLabelText, findByText } = render(<ShareTrackButton track={{ id: 'abc', title: '곡' }} />)
    fireEvent.click(getByLabelText('공유'))
    await waitFor(() => expect(writeText).toHaveBeenCalled())
    expect(writeText.mock.calls[0][0]).toMatch(/\/m\/t\/abc$/)
    expect(await findByText('링크를 복사했어요')).toBeTruthy()
    vi.unstubAllGlobals()
  })
})
