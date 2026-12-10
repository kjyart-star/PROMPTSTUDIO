import { describe, it, expect } from 'vitest'
import { sanitizeMessages, sanitizeDraft, buildUserContent, parseComposeReply, loadCompose, saveCompose, MAX_TURNS, MAX_MSG_CHARS } from './composeChat'

const draft = { title: '제목', stylePrompt: 'korean ballad', lyrics: '[Verse 1]\n가사' }

describe('sanitizeMessages', () => {
  it('마지막이 사용자 말이 아니면 거절한다', () => {
    expect(sanitizeMessages([{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }])).toBeNull()
    expect(sanitizeMessages('x')).toBeNull()
    expect(sanitizeMessages([])).toBeNull()
  })
  it('빈 말·모르는 역할은 버리고 길이·개수를 자른다', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'x'.repeat(2000) }))
    many.push({ role: 'user', content: 'end' })
    const out = sanitizeMessages([{ role: 'system', content: 'no' }, { role: 'user', content: '  ' }, ...many])!
    expect(out.length).toBeLessThanOrEqual(MAX_TURNS)
    expect(out.every((m) => m.content.length <= MAX_MSG_CHARS)).toBe(true)
    expect(out[out.length - 1].content).toBe('end')
  })
})

describe('buildUserContent', () => {
  it('이전 대화·현재 초안·이번 요청을 순서대로 접는다', () => {
    const t = buildUserContent([{ role: 'user', content: '이별 노래' }, { role: 'assistant', content: '어떤 분위기?' }, { role: 'user', content: '후렴 더 밝게' }], draft)
    expect(t.indexOf('Conversation so far')).toBeLessThan(t.indexOf('Current draft'))
    expect(t.indexOf('Current draft')).toBeLessThan(t.indexOf('Latest request'))
    expect(t.endsWith('후렴 더 밝게')).toBe(true)
  })
  it('첫 턴에는 이전 대화·초안 구역이 없다', () => {
    const t = buildUserContent([{ role: 'user', content: '안녕' }], null)
    expect(t).not.toContain('Conversation so far')
    expect(t).not.toContain('Current draft')
  })
})

describe('parseComposeReply', () => {
  it('코드펜스·머리말이 붙어도 읽는다', () => {
    const r = parseComposeReply('여기 있어요\n```json\n' + JSON.stringify({ reply: '만들었어요', ...draft }) + '\n```')!
    expect(r.reply).toBe('만들었어요')
    expect(r.draft).toEqual(draft)
  })
  it('질문만 한 턴은 draft 가 null', () => {
    const r = parseComposeReply(JSON.stringify({ reply: '누구에게 주는 노래예요?', title: '', stylePrompt: '', lyrics: '' }))!
    expect(r.draft).toBeNull()
  })
  it('깨진 글·reply 없음은 null', () => {
    expect(parseComposeReply('그냥 글')).toBeNull()
    expect(parseComposeReply('{"title":"a"}')).toBeNull()
    expect(parseComposeReply('{"reply":')).toBeNull()
  })
})

describe('저장·이어하기', () => {
  const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } }
  it('저장한 대화와 초안을 그대로 불러온다', () => {
    const s = mem()
    saveCompose(s, 'u1', { messages: [{ role: 'user', content: 'a' }], draft })
    const l = loadCompose(s, 'u1')!
    expect(l.messages).toEqual([{ role: 'user', content: 'a' }])
    expect(l.draft).toEqual(draft)
    expect(loadCompose(s, 'u2')).toBeNull()
  })
  it('깨진 저장값은 무시한다', () => {
    const s = mem(); s.setItem('composeChat:v1:u', '{{')
    expect(loadCompose(s, 'u')).toBeNull()
  })
  it('sanitizeDraft 는 칸이 비면 null', () => { expect(sanitizeDraft({ ...draft, lyrics: '' })).toBeNull() })
})
