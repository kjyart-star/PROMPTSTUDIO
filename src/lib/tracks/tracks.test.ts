import { describe, it, expect } from 'vitest'
import { deriveTags, isSafeTag } from './tags'
import { trackLevel } from './level'
import { trackCredits, hasCredits } from './credit'

describe('deriveTags', () => {
  it('스타일 문구와 장르에서 낱말을 뽑고 중복·긴 문장·지시어를 버린다', () => {
    expect(deriveTags({ genre: 'K-Pop', prompt: 'k-pop, Dreamy synth; #lofi / [Verse] 이 문장은 가사처럼 매우매우매우 길게 이어지는 문장입니다' }))
      .toEqual(['K-Pop', 'Dreamy synth', 'lofi'])
  })
  it('최대 8개', () => {
    expect(deriveTags({ prompt: 'a,b,c,d,e,f,g,h,i,j' })).toHaveLength(8)
  })
  it('주소·쿼리에 위험한 문자는 안전하지 않은 태그', () => {
    for (const t of ['a%b', 'a,b', 'a(b)', 'a_b', '', 'x'.repeat(30)]) expect(isSafeTag(t)).toBe(false)
  })
})

describe('trackLevel', () => {
  it('재생 1점 + 좋아요 10점으로 단계를 정한다', () => {
    expect(trackLevel(0, 0).level.id).toBe('seed')
    expect(trackLevel(50, 5).level.id).toBe('bronze') // 100
    const l = trackLevel(300, 20) // 500
    expect(l.level.id).toBe('silver')
    expect(l.next?.id).toBe('gold')
    expect(l.progress).toBe(0)
    expect(trackLevel(999999, 0).next).toBeNull()
  })
  it('이상한 값은 0 으로 본다', () => {
    expect(trackLevel('x', -3).score).toBe(0)
  })
})

describe('trackCredits', () => {
  it('쿠키뮤직에서 만든 곡은 도구가 자동으로 Suno, 작업 번호는 결과에 없다', () => {
    const c = trackCredits({ suno_task_id: 'apipass:T1', form: { lyricist: ' 나 ' } })
    expect(c.tools).toEqual(['Suno'])
    expect(c.madeHere).toBe(true)
    expect(JSON.stringify(c)).not.toContain('T1')
  })
  it('값이 없으면 표기할 것이 없다', () => {
    expect(hasCredits(trackCredits({ form: {} }))).toBe(false)
    expect(hasCredits(trackCredits({ suno_task_id: 'x', form: { source: 'upload' } }))).toBe(false)
  })
  it('직접 올린 곡은 ai_tools 가 있을 때만', () => {
    expect(trackCredits({ form: { source: 'upload', ai_tools: ['Udio', 'udio', ''] } }).tools).toEqual(['Udio'])
  })
})
