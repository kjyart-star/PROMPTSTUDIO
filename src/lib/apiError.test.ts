import { describe, it, expect, vi } from 'vitest'
import { serverError } from './apiError'

describe('serverError', () => {
  it('내부 메시지는 응답에 싣지 않고 로그에만 남긴다', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = serverError('x', new Error('duplicate key value violates unique constraint "pk_secret"'))
    const body = await res.json()
    expect(res.status).toBe(500)
    expect(JSON.stringify(body)).not.toContain('pk_secret')
    expect(spy).toHaveBeenCalled()
    spy.mockRestore()
  })
})
