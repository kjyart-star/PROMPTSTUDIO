import { describe, it, expect } from 'vitest'
import { reviewUpload, type ReviewInput } from './review'

const SHA = 'a'.repeat(64)
const ok: ReviewInput = {
  ext: 'mp3', size: 4_000_000, durationSec: 180, loudness: { peak: 0.8, rms: 0.1 }, sha256: SHA,
  title: '비 오는 날의 편지', lyrics: '빗소리에 맞춰\n네게 쓰는 편지', notes: '', tags: ['비', '감성'], genre: 'K-Pop',
  categories: ['rain'], aiTools: ['Suno'], aiCredit: { vocal: 'ai', lyrics: 'human', composition: 'ai' },
  consentRights: true, consentOriginal: true, coverKind: 'default', recentTitles: [], recentCount: 0,
}
const r = (o: Partial<ReviewInput>) => reviewUpload({ ...ok, ...o })
const codes = (x: ReturnType<typeof r>) => x.reasons.map((a) => a.code)

describe('reviewUpload', () => {
  it('정상 곡은 자동 통과', () => expect(r({})).toEqual({ verdict: 'pass', reasons: [] }))
  it('형식·용량·길이', () => {
    expect(codes(r({ ext: 'flac' }))).toContain('file')
    expect(codes(r({ size: 80 * 1024 * 1024 }))).toContain('file')
    expect(codes(r({ durationSec: 20, size: 500_000 }))).toContain('duration')
    expect(codes(r({ durationSec: 180, size: 1000 }))).toContain('duration')
  })
  it('무음·극단적 저음량 반려', () => {
    expect(codes(r({ loudness: { peak: 0, rms: 0 } }))).toContain('silent')
    expect(codes(r({ loudness: { peak: 0.3, rms: 0.001 } }))).toContain('too-quiet')
    expect(codes(r({ loudness: null }))).toContain('silence-unknown')
  })
  it('해시 없으면 반려', () => expect(codes(r({ sha256: 'x' }))).toContain('hash'))
  it('동의 2개 필수', () => {
    expect(codes(r({ consentRights: false }))).toContain('consent-rights')
    expect(codes(r({ consentOriginal: undefined }))).toContain('consent-original')
  })
  it('커버·실존 가수 표기는 보류', () => {
    expect(r({ title: '사랑이 뭔데 (Cover)' }).verdict).toBe('hold')
    expect(r({ notes: '아이유 느낌으로' }).verdict).toBe('hold')
  })
  it('욕설·혐오·성인·개인정보는 반려', () => {
    expect(codes(r({ lyrics: '이 씨발 세상' }))).toContain('profanity')
    expect(codes(r({ title: '한남충 송' }))).toContain('hate')
    expect(codes(r({ notes: '포르노 사운드' }))).toContain('adult')
    expect(codes(r({ lyrics: '연락 010-1234-5678' }))).toContain('pii')
  })
  it('커버 이미지는 기본·내 곡 커버만', () => expect(codes(r({ coverKind: 'upload' }))).toContain('cover'))
  it('도배·링크·같은 제목·하루 한도', () => {
    expect(codes(r({ title: 'ㅋㅋㅋㅋㅋㅋㅋㅋㅋ' }))).toContain('title-spam')
    expect(codes(r({ notes: 'https://spam.com 들어와' }))).toContain('ad-link')
    expect(codes(r({ recentTitles: ['비 오는 날의 편지'] }))).toContain('dup-title')
    expect(codes(r({ recentCount: 5 }))).toContain('daily-limit')
  })
  it('카테고리 3개·AI 크레딧 누락', () => {
    expect(codes(r({ categories: ['rain', 'love', 'cafe'] }))).toContain('categories')
    expect(codes(r({ aiCredit: null }))).toContain('ai-credit')
  })
  it('반려가 보류보다 먼저', () => expect(r({ title: '커버 곡', consentRights: false }).verdict).toBe('reject'))
})

describe('짧은 영문 이름 오탐', () => {
  it('premium·medium 같은 단어는 걸리지 않는다', () => {
    expect(r({ notes: 'premium medium sound, drive' }).verdict).toBe('pass')
    expect(r({ notes: 'IU 스타일' }).verdict).toBe('hold')
  })
})
