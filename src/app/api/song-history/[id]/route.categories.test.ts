import { describe, it, expect, vi, beforeEach } from 'vitest'

let user: any = null
let ownerId = 'owner'
const updates: any[] = []
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user } }) },
    from: (t: string) => {
      if (t === 'profiles') return { select: () => ({ eq: () => ({ single: async () => ({ data: { is_admin: false } }) }) }) }
      return {
        select: () => ({ eq: () => ({ single: async () => ({ data: { user_id: ownerId, form: { play_count: 3 }, audio_url: 'a.mp3' } }) }) }),
        update: (v: any) => { updates.push(v); return { eq: () => ({ select: () => ({ single: async () => ({ data: { id: 'x', ...v }, error: null }) }) }) } },
      }
    },
  }),
}))
vi.mock('@/lib/cdnPurge', () => ({ purgeTrackCache: async () => undefined }))
vi.mock('@/lib/lyricsSync/kick', () => ({ kickFreeQueue: () => undefined }))
import { PUT } from './route'

const call = (body: any) => PUT(new Request('https://x.test/api/song-history/x', { method: 'PUT', body: JSON.stringify(body) }), { params: Promise.resolve({ id: 'x' }) })
beforeEach(() => { updates.length = 0; user = null; ownerId = 'owner' })

describe('PUT /api/song-history/[id] categories', () => {
  it('비로그인은 401', async () => {
    expect((await call({ categories: ['love'] })).status).toBe(401)
    expect(updates.length).toBe(0)
  })
  it('남의 곡은 401(소유자도 관리자도 아님)', async () => {
    user = { id: 'other' }
    expect((await call({ categories: ['love'] })).status).toBe(401)
    expect(updates.length).toBe(0)
  })
  it('소유자는 form.categories 에 걸러서 저장하고 기존 form 값은 보존', async () => {
    user = { id: 'owner' }
    expect((await call({ categories: ['love', 'bogus', 'rain', 'trip'] })).status).toBe(200)
    expect(updates[0].form).toEqual({ play_count: 3, categories: ['love', 'rain'] })
  })
  it('categories 를 안 보내면 form 을 건드리지 않는다', async () => {
    user = { id: 'owner' }
    await call({ genre: 'Pop' })
    expect(updates[0].form).toBeUndefined()
  })
})
