import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: 'u' } } }),
      getSession: async () => ({ data: { session: { access_token: 't' } } }),
    },
  }),
}))

import { getSuiteBalance } from './suite'

const me = (wallet: unknown) =>
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ wallet }) })))

afterEach(() => vi.unstubAllGlobals())

describe('getSuiteBalance baseline', () => {
  it('baselineMilli 를 그대로 싣는다', async () => {
    me({ balanceMilli: 97000, baselineMilli: 100000 })
    expect(await getSuiteBalance()).toEqual({ ok: true, balance: 97000, baseline: 100000 })
  })
  it('null·0·음수·문자열은 기준 없음', async () => {
    for (const b of [null, 0, -1, '5', undefined]) {
      me({ balanceMilli: 5, baselineMilli: b })
      expect(await getSuiteBalance()).toMatchObject({ ok: true, baseline: null })
    }
  })
})
