import { describe, it, expect } from 'vitest'
import { sanitizeCategories } from './categories'

describe('sanitizeCategories', () => {
  it('모르는 값·중복은 버리고 최대 2개', () => {
    expect(sanitizeCategories(['love', 'x', 'love', 'rain', 'trip'])).toEqual(['love', 'rain'])
  })
  it('배열이 아니면 빈 배열', () => {
    expect(sanitizeCategories('love')).toEqual([])
    expect(sanitizeCategories(null)).toEqual([])
  })
})
