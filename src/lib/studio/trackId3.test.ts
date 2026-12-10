import { describe, expect, it } from 'vitest'
import NodeID3 from 'node-id3'
import { buildTrackId3Tags, parseTrackProvenanceParams, provenanceToParams } from './trackId3'
import { getTrackProvenance } from './trackProvenance'

// 최소 프레임 헤더처럼 보이는 바이트 — 태그 앞에 붙는지만 본다
const FAKE_MP3 = Buffer.from([0xff, 0xfb, 0x90, 0x64, 0, 0, 0, 0])

describe('ID3 곡 근거 태그', () => {
  const provenance = {
    trackId: 'a1b2c3d4-0000-4000-8000-000000000001',
    createdAt: '2026-12-10T03:04:05.000Z',
    method: 'upload' as const,
  }

  it('COMM 주석과 TXXX 사용자 정의 태그를 MP3 에 쓰고 다시 읽을 수 있다', () => {
    const out = Buffer.from(NodeID3.write(buildTrackId3Tags(provenance), FAKE_MP3))
    const tags = NodeID3.read(out) as { comment?: { text?: string }; userDefinedText?: { description: string; value: string }[] }
    const text = tags.comment?.text ?? ''
    expect(text).toContain('곡 고유번호: a1b2c3d4-0000-4000-8000-000000000001')
    expect(text).toContain('만든 시각: 2026-12-10T03:04:05.000Z')
    expect(text).toContain('만든 방법: 직접 올린 곡')
    const udt = tags.userDefinedText ?? []
    const find = (d: string) => udt.find((x) => x.description === d)?.value
    expect(find('CookieMusic-Track-ID')).toBe(provenance.trackId)
    expect(find('CookieMusic-Created')).toBe(provenance.createdAt)
    expect(find('CookieMusic-Method')).toBe('upload')
  })

  it('만든 방법·시각을 모르면 그 줄과 태그를 만들지 않는다(지어내지 않음)', () => {
    const tags = buildTrackId3Tags({ trackId: 'abc', createdAt: null, method: null })
    expect(tags.comment.text).toBe('곡 고유번호: abc')
    expect(tags.userDefinedText.map((x) => x.description)).toEqual(['CookieMusic-Track-ID'])
  })

  it('다운로드 쿼리 왕복: 값이 형식에 맞으면 복원, 틀리면 버린다', () => {
    const params = new URLSearchParams(provenanceToParams(provenance))
    expect(parseTrackProvenanceParams(params)).toEqual(provenance)

    expect(parseTrackProvenanceParams(new URLSearchParams('trackId=../../etc'))).toBeNull()
    expect(parseTrackProvenanceParams(new URLSearchParams(''))).toBeNull()
    const bad = parseTrackProvenanceParams(new URLSearchParams('trackId=ok1&created=nope&method=hack'))
    expect(bad).toEqual({ trackId: 'ok1', createdAt: null, method: null })
  })
})

describe('곡 근거 값 추출', () => {
  it('form.kind 로 만든 방법을 가리고, kind 없는 음악 생성 곡은 스튜디오 생성으로 본다', () => {
    const base = { id: 'x1', created_at: '2026-12-01T00:00:00Z' }
    expect(getTrackProvenance({ ...base, form: { kind: 'cover' } })?.method).toBe('cover')
    expect(getTrackProvenance({ ...base, form: { kind: 'mastering' } })?.method).toBe('mastering')
    expect(getTrackProvenance({ ...base, form: { prompt: 'x', modelProvider: 'suno' } })?.method).toBe('studio')
    expect(getTrackProvenance({ ...base, form: null })?.method).toBeNull()
  })

  it('id 가 없으면 근거를 만들지 않고, 날짜가 깨졌으면 시각만 비운다', () => {
    expect(getTrackProvenance({ created_at: '2026-01-01' })).toBeNull()
    expect(getTrackProvenance({ id: 'y', created_at: 'garbage' })?.createdAt).toBeNull()
  })
})
