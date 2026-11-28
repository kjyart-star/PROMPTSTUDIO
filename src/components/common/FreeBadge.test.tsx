import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { FreeBadge } from './FreeBadge'

describe('FreeBadge', () => {
  it('「무료」 글자와 표식을 그린다', () => {
    const html = renderToStaticMarkup(<FreeBadge />)
    expect(html).toContain('data-free-badge')
    expect(html).toContain('무료')
  })
})
