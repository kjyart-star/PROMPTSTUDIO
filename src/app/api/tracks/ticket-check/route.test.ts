import { describe, it, expect, beforeAll } from 'vitest'
import { GET } from './route'
import { signTicket, toQuarantineKey } from '@/lib/r2Ticket'

const U = '11111111-1111-4111-8111-111111111111'
const K = `uploads/${U}/upload-${U}.wav`
const call = (q: Record<string, string>) => GET(new Request(`http://x/music/api/tracks/ticket-check?${new URLSearchParams(q)}`))

beforeAll(() => { process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key' })

describe('ticket-check', () => {
  it('올바른 올리기 표 200, 용량 초과·표 없음 403', async () => {
    const t = signTicket('put', K, 60)!
    expect((await call({ op: 'put', key: K, t, len: '1000' })).status).toBe(200)
    expect((await call({ op: 'put', key: K, t, len: String(80 * 1024 * 1024) })).status).toBe(403)
    expect((await call({ op: 'put', key: K, len: '1000' })).status).toBe(403)
  })
  it('공개 곡 경로(audio/)는 표가 있어도 거절', async () => {
    const k = `audio/${U}/upload-${U}.wav`
    expect((await call({ op: 'put', key: k, t: signTicket('put', k, 60)!, len: '10' })).status).toBe(403)
    expect((await call({ op: 'delete', key: k, t: signTicket('delete', k, 60)! })).status).toBe(403)
  })
  it('삭제는 격리 파일만, 옮기기는 임시→격리만', async () => {
    const q = toQuarantineKey(K)
    expect((await call({ op: 'delete', key: q, t: signTicket('delete', q, 60)! })).status).toBe(200)
    expect((await call({ op: 'delete', key: K, t: signTicket('delete', K, 60)! })).status).toBe(403)
    expect((await call({ op: 'move', key: K, to: q, t: signTicket('move', K, 60, q)! })).status).toBe(200)
    expect((await call({ op: 'move', key: q, to: K, t: signTicket('move', q, 60, K)! })).status).toBe(403)
  })
})
