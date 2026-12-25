import { describe, it, expect } from 'vitest'
import { pickChartCandidates, CANDIDATE_LIMIT } from './candidates'
import { rankPeriod } from './periodRanking'

const old = Array.from({ length: 5 }, (_, i) => ({ id: `old${i}`, total: 50 - i, createdAt: '2026-01-01' }))
const fresh = Array.from({ length: 150 }, (_, i) => ({ id: `new${i}`, total: 0, createdAt: `2026-12-25T00:${String(i).padStart(3, '0')}` }))

describe('pickChartCandidates', () => {
  it('새 곡이 대량 공개돼도 재생 기록 있는 옛 곡이 후보에 남고 상위를 지킨다', () => {
    const all = [...fresh, ...old]
    const ids = pickChartCandidates(all, {}, {})
    expect(ids).toHaveLength(CANDIDATE_LIMIT)
    for (const s of old) expect(ids).toContain(s.id)
    const picked = all.filter((s) => ids.includes(s.id))
    expect(rankPeriod(picked, {}, {}, 'daily').slice(0, 5).map((r) => r.id)).toEqual(old.map((s) => s.id))
  })
  it('이번·직전 기간 청취자가 있는 곡은 누적 재생수가 0 이어도 후보에 든다', () => {
    const many = Array.from({ length: 120 }, (_, i) => ({ id: `p${i}`, total: 10, createdAt: '2026-06-01' }))
    const quiet = [{ id: 'now', total: 0, createdAt: '2025-01-01' }, { id: 'before', total: 0, createdAt: '2025-01-01' }]
    const ids = pickChartCandidates([...many, ...quiet], { now: 1 }, { before: 1 })
    expect(ids.slice(0, 2)).toEqual(['now', 'before'])
    expect(ids).toHaveLength(CANDIDATE_LIMIT)
  })
})
