/**
 * 대화형 작곡 도우미 — 순수 함수 모음(서버·화면 공용, Next·Supabase 를 부르지 않는다).
 * 대화를 한 번의 텍스트 요청으로 접어 보내고(게이트웨이 텍스트 경로는 한 판짜리다),
 * 돌아온 JSON 에서 답글과 가사·스타일 초안을 건진다.
 */

export interface ChatMsg { role: 'user' | 'assistant'; content: string }
export interface ComposeDraft { title: string; stylePrompt: string; lyrics: string }
export interface ComposeReply { reply: string; draft: ComposeDraft | null }

export const MAX_TURNS = 14 // 서버로 보내는 최근 대화 수
export const MAX_MSG_CHARS = 600
export const MAX_STORED = 60 // 브라우저에 남기는 대화 수

export const COMPOSE_SYSTEM = `You are a friendly Korean songwriting assistant inside a music app. The user describes a situation, people, and mood in Korean; you turn it into song lyrics plus a style prompt for an AI music generator, and you revise them when asked.

Rules:
- Talk to the user in short, warm Korean ("reply"). Never mention models, providers, tokens, or internal tools.
- If you still lack the basics (what the song is about), ask exactly ONE short question in "reply" and set the draft fields to empty strings.
- Otherwise write a complete draft: "title" (Korean), "stylePrompt" (English: genre, mood, instruments, tempo, vocal), "lyrics" (Korean, with section tags like [Verse 1] [Pre-Chorus] [Chorus] [Verse 2] [Bridge] [Outro]).
- When "Current draft" is given and the user asks for a change (e.g. "make the chorus brighter"), apply ONLY that change and keep the rest as is. Return the full updated draft.
- Default setting is modern Korea. Do not invent real people or copy existing songs.
- OUTPUT FORMAT: a single JSON object and nothing else, first character { and last }, no code fences. Line breaks inside "lyrics" are written as \\n.
{"reply":"...","title":"...","stylePrompt":"...","lyrics":"..."}`

const clip = (s: unknown, n: number) => (typeof s === 'string' ? s.trim().slice(0, n) : '')

/** 화면·서버 어느 쪽에서 받은 대화든 같은 규칙으로 정리한다. 마지막은 사용자 말이어야 한다. */
export function sanitizeMessages(raw: unknown): ChatMsg[] | null {
  if (!Array.isArray(raw)) return null
  const out: ChatMsg[] = []
  for (const m of raw.slice(-MAX_TURNS)) {
    const role = (m as any)?.role
    const content = clip((m as any)?.content, MAX_MSG_CHARS)
    if ((role !== 'user' && role !== 'assistant') || !content) continue
    out.push({ role, content })
  }
  if (!out.length || out[out.length - 1].role !== 'user') return null
  return out
}

export function sanitizeDraft(raw: unknown): ComposeDraft | null {
  if (!raw || typeof raw !== 'object') return null
  const d = raw as Record<string, unknown>
  const title = clip(d.title, 60)
  const stylePrompt = clip(d.stylePrompt, 500)
  const lyrics = clip(d.lyrics, 3000)
  if (!title || !stylePrompt || !lyrics) return null
  return { title, stylePrompt, lyrics }
}

/** 대화 전체를 한 덩어리 글로 접는다. 마지막 사용자 말이 「이번 요청」이다. */
export function buildUserContent(messages: ChatMsg[], draft: ComposeDraft | null): string {
  const last = messages[messages.length - 1]
  const earlier = messages.slice(0, -1).map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`).join('\n')
  return [
    earlier ? `Conversation so far:\n${earlier}` : '',
    draft ? `Current draft (JSON):\n${JSON.stringify(draft)}` : '',
    `Latest request from the user:\n${last.content}`,
  ].filter(Boolean).join('\n\n')
}

/** 못 읽으면 null. 초안 칸이 하나라도 비면 「질문만 한 턴」으로 본다(draft null). */
export function parseComposeReply(raw: string): ComposeReply | null {
  if (typeof raw !== 'string') return null
  const unfenced = raw.replace(/```(?:json)?/gi, '').trim()
  const a = unfenced.indexOf('{')
  const b = unfenced.lastIndexOf('}')
  if (a < 0 || b <= a) return null
  let obj: any
  try { obj = JSON.parse(unfenced.slice(a, b + 1)) } catch { return null }
  if (!obj || typeof obj !== 'object') return null
  const reply = clip(obj.reply, 600)
  if (!reply) return null
  return { reply, draft: sanitizeDraft(obj) }
}

// ── 브라우저 저장(이어하기) ──
export interface StoredCompose { messages: ChatMsg[]; draft: ComposeDraft | null; updatedAt: number }
export const composeKey = (userId: string) => `composeChat:v1:${userId}`

export function loadCompose(storage: Pick<Storage, 'getItem'>, userId: string): StoredCompose | null {
  try {
    const raw = storage.getItem(composeKey(userId))
    if (!raw) return null
    const p = JSON.parse(raw)
    const messages: ChatMsg[] = (Array.isArray(p?.messages) ? p.messages : [])
      .filter((m: any) => (m?.role === 'user' || m?.role === 'assistant') && typeof m?.content === 'string')
      .slice(-MAX_STORED)
    return { messages, draft: sanitizeDraft(p?.draft), updatedAt: Number(p?.updatedAt) || 0 }
  } catch { return null }
}

export function saveCompose(storage: Pick<Storage, 'setItem'>, userId: string, s: { messages: ChatMsg[]; draft: ComposeDraft | null }) {
  try {
    storage.setItem(composeKey(userId), JSON.stringify({ messages: s.messages.slice(-MAX_STORED), draft: s.draft, updatedAt: Date.now() }))
  } catch { /* 용량 초과·사생활 보호 모드 — 저장 없이 계속한다 */ }
}

/** 「후렴 더 밝게」 같은 빠른 수정 칩 */
export const QUICK_REVISIONS = [
  '후렴을 더 밝게 바꿔 줘',
  '더 슬프고 감성적으로',
  '가사를 조금 짧게',
  '1절을 더 구체적인 장면으로',
  '영어 한 줄을 섞어 줘',
] as const
