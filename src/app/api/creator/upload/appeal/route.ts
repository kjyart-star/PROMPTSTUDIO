import { NextResponse } from 'next/server'
import { adminDb, isResponse, requireUser } from '@/lib/monetization/server'

/**
 * 이의 제기(반려·신고 숨김 각 1회). 반려는 보관해 둔 파일로 곡을 만들어 「보류」로 올리고,
 * 숨겨진 곡은 「보류」로 돌려 운영팀이 다시 본다. 둘 다 공개는 운영팀이 풀어 주기 전까지 안 된다.
 */
export async function POST(request: Request) {
  const a = await requireUser()
  if (isResponse(a)) return a
  const db = adminDb()
  if (!db) return NextResponse.json({ error: '지금은 처리할 수 없어요.' }, { status: 503 })
  const { reviewId, message } = await request.json().catch(() => ({}))
  if (!Number.isInteger(reviewId)) return NextResponse.json({ error: 'reviewId 가 필요해요.' }, { status: 400 })

  const { data: rv } = await db.from('upload_reviews').select('*').eq('id', reviewId).eq('user_id', a.user.id).maybeSingle()
  if (!rv) return NextResponse.json({ error: '찾을 수 없어요.' }, { status: 404 })
  if (rv.verdict !== 'reject' && rv.verdict !== 'hidden') return NextResponse.json({ error: '이의 제기할 수 없는 상태예요.' }, { status: 409 })
  if (rv.appealed) return NextResponse.json({ error: '이의 제기는 한 번만 할 수 있어요.' }, { status: 409 })

  if (rv.verdict === 'reject' && !rv.audio_path) return NextResponse.json({ error: '보관 기간이 지나 파일이 정리됐어요. 파일을 다시 올려 주세요.' }, { status: 410 })

  // 먼저 표시를 걸어 중복 제출을 막는다(1회)
  const { data: marked } = await db.from('upload_reviews').update({ appealed: true }).eq('id', rv.id).eq('appealed', false).select('id')
  if (!marked?.length) return NextResponse.json({ error: '이의 제기는 한 번만 할 수 있어요.' }, { status: 409 })

  const note = typeof message === 'string' ? message.slice(0, 500) : ''
  let songId: string | null = rv.song_id
  if (rv.verdict === 'reject') {
    const p = (rv.payload ?? {}) as Record<string, any>
    const { data: song, error } = await db.from('song_history').insert({
      user_id: a.user.id, title: rv.title, prompt: '', lyrics: p.lyrics ?? '', notes: p.notes ?? '', genre: p.genre ?? '',
      audio_url: rv.audio_path, image_url: p.imageUrl ?? '', status: 'completed', is_published: false,
      form: { kind: 'upload', review: 'held', review_reasons: rv.reasons, ai_tools: p.aiTools ?? [], ai_credit: p.aiCredit ?? null, categories: p.categories ?? [], duration_sec: Math.round(p.durationSec ?? 0), appeal_note: note, consent_at: new Date().toISOString() },
    }).select('id').single()
    if (error || !song) {
      await db.from('upload_reviews').update({ appealed: false }).eq('id', rv.id)
      return NextResponse.json({ error: '이의 제기를 접수하지 못했어요. 잠시 뒤 다시 시도해 주세요.' }, { status: 500 })
    }
    songId = song.id
    await db.from('creator_uploads').insert({ song_id: song.id, user_id: a.user.id, sha256: rv.sha256, size_bytes: p.size ?? 0, duration_sec: Math.round(p.durationSec ?? 0) })
  } else if (rv.song_id) {
    const { data: s } = await db.from('song_history').select('form').eq('id', rv.song_id).maybeSingle()
    await db.from('song_history').update({ is_published: false, form: { ...(s?.form ?? {}), review: 'held', appeal_note: note } }).eq('id', rv.song_id)
  }
  await db.from('upload_reviews').insert({ user_id: a.user.id, song_id: songId, title: rv.title, audio_path: rv.audio_path, sha256: rv.sha256, verdict: 'appeal', reasons: [{ code: 'appeal', message: note || '이의 제기' }], payload: {} })
  return NextResponse.json({ ok: true, songId })
}
