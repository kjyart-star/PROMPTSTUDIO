import { describe, it, expect } from 'vitest'
import { opAvailable, validateReplaceRange, validateContinueAt, parseCompareStyles, buildOpInput } from './ops'
import { extractApipassTracks, parseResultJson } from './channel'

const song = (o: any = {}) => ({ status: 'completed', audio_url: 'audio/a.mp3', suno_task_id: 'apipass:T', title: '곡', prompt: 'pop', lyrics: 'la', form: { suno_audio_id: 'A' }, ...o })

describe('곡 도구 가능 여부', () => {
  it('연장·구간·스타일 바꾸기는 APIPASS 곡 id 가 있는 생성·연장 결과만', () => {
    for (const k of ['extend', 'replace', 'remix'] as const) {
      expect(opAvailable(song(), k)).toBe(true)
      expect(opAvailable(song({ suno_task_id: 'kie:x' }), k)).toBe(false)
      expect(opAvailable(song({ form: {} }), k)).toBe(false)
      expect(opAvailable(song({ form: { suno_audio_id: 'A', kind: 'cover' } }), k)).toBe(false)
      expect(opAvailable(song({ status: 'processing' }), k)).toBe(false)
    }
  })
  it('보컬 추가는 경음악, 반주 추가는 보컬 곡(업로드 포함)', () => {
    expect(opAvailable(song({ form: { instrumentalOnly: true } }), 'add_vocals')).toBe(true)
    expect(opAvailable(song(), 'add_vocals')).toBe(false)
    expect(opAvailable(song({ form: { source: 'upload' } }), 'add_instrumental')).toBe(true)
    expect(opAvailable(song({ form: { instrumentalOnly: true } }), 'add_instrumental')).toBe(false)
  })
})

describe('범위 검사', () => {
  it('구간은 10초 이상·곡 길이 50% 이하', () => {
    expect(validateReplaceRange(0, 9.9, 100)).toMatch(/10초/)
    expect(validateReplaceRange(0, 51, 100)).toMatch(/절반/)
    expect(validateReplaceRange(10, 60, 100)).toBeNull()
    expect(validateReplaceRange(90, 110, 100)).toMatch(/벗어/)
  })
  it('연장 지점은 0 초과·곡 길이 이내', () => {
    expect(validateContinueAt(0, 100)).not.toBeNull()
    expect(validateContinueAt(101, 100)).not.toBeNull()
    expect(validateContinueAt(50, 100)).toBeNull()
  })
})

describe('요청 만들기', () => {
  it('보컬 추가·반주 추가는 negativeTags 가 비면 none', () => {
    const v: any = buildOpInput('add_vocals', song(), { style: 'pop', prompt: 'x' }, { durationSec: 100, sourceUrl: 'https://u' })
    expect(v.input.negativeTags).toBe('none')
    const i: any = buildOpInput('add_instrumental', song(), { style: 'pop' }, { durationSec: 100, sourceUrl: 'https://u' })
    expect(i.input).toMatchObject({ tags: 'pop', negativeTags: 'none', uploadUrl: 'https://u' })
    expect(buildOpInput('add_instrumental', song(), { style: 'pop' }, { durationSec: 100 }).ok).toBe(false)
  })
  it('스타일 비교는 중복을 빼고 4개까지', () => {
    expect(parseCompareStyles(['Pop', 'pop ', '', 'Jazz', 'Rock', 'Lofi', 'EDM'])).toEqual(['Pop', 'Jazz', 'Rock', 'Lofi'])
  })
})

describe('결과 해석', () => {
  it('문자열 resultJson 의 data[] 와 resultUrls 를 모두 곡으로 뽑는다', () => {
    expect(extractApipassTracks(parseResultJson('{"data":[{"id":"a","audio_url":"u"}]}'))).toHaveLength(1)
    const t = extractApipassTracks({ resultUrls: ['https://c/a.mp3', 'https://c/a.jpeg'] })
    expect(t).toEqual([{ audio_url: 'https://c/a.mp3', image_url: 'https://c/a.jpeg' }])
    expect(extractApipassTracks({ data: { instruments: [] } })).toEqual([])
  })
})
