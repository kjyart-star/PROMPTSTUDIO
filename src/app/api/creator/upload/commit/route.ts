import { NextResponse } from 'next/server'
import { createHash } from 'crypto'
import { adminDb, isAdminAccount, isResponse, requireUser } from '@/lib/monetization/server'
import { reviewUpload, type Reason } from '@/lib/monetization/review'
import { checkFingerprint } from '@/lib/monetization/fingerprintCheck'
import { DURATION_TOLERANCE_SEC, parseAudio } from '@/lib/monetization/audioMeta'
import { sanitizeAiCredit, sanitizeTools, uploadPathOk } from '@/lib/monetization/uploadRules'
import { sanitizeCategories } from '@/lib/charts/categories'
import { hit } from '@/lib/rateLimit'
import { R2_WORKER_ORIGIN, signTicket, toQuarantineKey } from '@/lib/r2Ticket'

/** 소리 파일의 첫 바이트가 mp3·wav 모양인가(확장자만 바꾼 다른 파일 거르기) */
function magicOk(ext: string, b: Buffer): boolean {
  if (ext === 'wav') return b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WAVE'
  return b.length > 3 && (b.toString('ascii', 0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0))
}

/** 올린 파일 읽기 — R2(새 올리기)는 서버가 발급한 읽기 표로, 옛 올리기(`audio/`)는 저장소에서 */
async function readUploaded(db: NonNullable<ReturnType<typeof adminDb>>, path: string): Promise<Buffer | null> {
  if (path.startsWith('uploads/')) {
    const t = signTicket('get', path, 120)
    if (!t) return null
    const res = await fetch(`${R2_WORKER_ORIGIN}/${path}?t=${t}`, { cache: 'no-store' }).catch(() => null)
    return res?.ok ? Buffer.from(await res.arrayBuffer()) : null
  }
  const dl = await db.storage.from('tracks').download(path)
  return dl.error || !dl.data ? null : Buffer.from(await dl.data.arrayBuffer())
}

/** 반려 파일을 격리 위치(quarantine/)로 옮긴다 — 실패하면 원래 위치 그대로(파일은 어디에도 지우지 않는다) */
async function quarantine(path: string): Promise<string> {
  if (!path.startsWith('uploads/')) return path
  const to = toQuarantineKey(path)
  const t = signTicket('move', path, 120, to)
  if (!t) return path
  const res = await fetch(`${R2_WORKER_ORIGIN}/${path}?op=move&to=${encodeURIComponent(to)}&t=${t}`, { method: 'POST' }).catch(() => null)
  return res?.ok ? to : path
}

/**
 * 내 곡 올리기 2단계 — 자동 심사 후 기록.
 * 파일은 서버가 R2 에서 다시 내려받아 크기·확인값(SHA-256)·형식을 직접 잰다(클라이언트 값은 믿지 않는다).
 * 통과·보류는 곡으로 만들고(비공개), 반려는 곡을 만들지 않고 사유만 원장에 남긴다(파일은 이의 제기용으로 보관).
 */
export async function POST(request: Request) {
  const a = await requireUser()
  if (isResponse(a)) return a
  // 관리자 계정은 시간당 호출 한도·하루 올리기 한도 없음(나머지 심사 규칙은 그대로)
  const isAdmin = await isAdminAccount(a.supabase, a.user.id)
  if (!isAdmin && !hit(`creator-commit:${a.user.id}`, 20, 3600_000)) return NextResponse.json({ error: '잠시 뒤 다시 시도해 주세요.' }, { status: 429 })
  const db = adminDb()
  if (!db) return NextResponse.json({ error: '지금은 올릴 수 없어요.' }, { status: 503 })

  const body = await request.json().catch(() => ({}))
  if (!uploadPathOk(a.user.id, body.path)) return NextResponse.json({ error: '올바르지 않은 파일 경로예요.' }, { status: 400 })
  const path: string = body.path
  const ext = path.endsWith('.wav') ? 'wav' : 'mp3'

  // 같은 경로를 두 번 심사하지 않는다
  const { data: seen } = await db.from('upload_reviews').select('id').eq('audio_path', path).limit(1)
  if (seen?.length) return NextResponse.json({ error: '이미 처리된 업로드예요.' }, { status: 409 })

  const buf = await readUploaded(db, path)
  if (!buf) return NextResponse.json({ error: '올린 파일을 찾지 못했어요. 다시 올려 주세요.' }, { status: 400 })
  const sha256 = createHash('sha256').update(buf).digest('hex')
  const size = buf.length

  // 최근 24시간 올린 수·제목(도배·하루 한도)
  const since = new Date(Date.now() - 24 * 3600_000).toISOString()
  const { data: recent } = await db.from('upload_reviews').select('title').eq('user_id', a.user.id).in('verdict', ['pass', 'hold']).gte('created_at', since)
  const recentTitles = (recent ?? []).map((r: { title: string }) => r.title)

  // 커버: 기본 또는 내 보관함 곡의 커버만
  let imageUrl = ''
  const coverKind = body.coverKind === 'song' ? 'song' : body.coverKind === 'default' || body.coverKind == null ? 'default' : 'other'
  if (coverKind === 'song') {
    const { data: own } = await a.supabase.from('song_history').select('image_url').eq('id', String(body.coverSongId ?? '')).eq('user_id', a.user.id).maybeSingle()
    if (own?.image_url && /^(https?:\/\/|\/)/.test(own.image_url)) imageUrl = own.image_url
  }

  const tools = sanitizeTools(body.aiTools)
  const categories = sanitizeCategories(body.categories)
  const aiCredit = sanitizeAiCredit(body.aiCredit)
  // 길이·음량은 서버가 파일에서 직접 잰 값을 쓴다(브라우저 신고값은 비교용) — 30초 미만 우회 차단
  const meta = parseAudio(ext, buf)
  const declared = Number(body.durationSec)
  const durationSec = meta.ok ? meta.durationSec : body.durationSec
  const loudness = meta.ok && meta.peak !== undefined ? { peak: meta.peak, rms: meta.rms } : body.loudness
  const result = reviewUpload({
    ext, size, durationSec, loudness, sha256,
    title: body.title, lyrics: body.lyrics, notes: body.notes, tags: body.tags, genre: body.genre,
    categories: body.categories, aiTools: body.aiTools, aiCredit: body.aiCredit,
    consentRights: body.consentRights, consentOriginal: body.consentOriginal, coverKind: coverKind === 'other' ? 'other' : coverKind,
    recentTitles, recentCount: isAdmin ? 0 : recentTitles.length,
  })
  const reasons: Reason[] = [...result.reasons]
  if (!meta.ok) { result.verdict = 'reject'; reasons.unshift({ code: 'format', message: meta.error }) }
  else if (Number.isFinite(declared) && Math.abs(meta.durationSec - declared) > DURATION_TOLERANCE_SEC) {
    result.verdict = 'reject'
    reasons.unshift({ code: 'duration-mismatch', message: '파일의 실제 길이와 입력된 길이가 달라요. 파일을 다시 선택해 주세요.' })
  }
  // 음원 지문(같은 소리 재업로드 탐지): 다른 사람 곡과 같으면 반려, 비슷하면 보류, 내 곡과 같으면 「다른 버전」
  const fpc = result.verdict === 'reject' ? null : await checkFingerprint(db as any, { claimed: body.fp, ext, buf, userId: a.user.id }).catch(() => null)
  if (fpc) {
    if (fpc.verdict === 'mismatch' || fpc.verdict === 'duplicate') { result.verdict = 'reject'; reasons.unshift(...fpc.reasons) }
    else if ((fpc.verdict === 'similar' || fpc.verdict === 'missing') && result.verdict === 'pass') { result.verdict = 'hold'; reasons.push(...fpc.reasons) }
  }
  if (!magicOk(ext, buf)) { result.verdict = 'reject'; reasons.unshift({ code: 'format', message: '파일 형식이 mp3 또는 wav 가 아니에요. 소리 파일이 맞는지 확인해 주세요.' }) }

  const title = String(body.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)
  const payload = {
    title, lyrics: String(body.lyrics ?? '').slice(0, 20000), genre: String(body.genre ?? '').slice(0, 100), notes: String(body.notes ?? '').slice(0, 2000),
    categories, aiTools: tools, aiCredit, durationSec: meta.ok ? Math.round(meta.durationSec) : Number(body.durationSec) || 0, imageUrl, sha256, size,
  }

  const { data: dup } = await db.from('creator_uploads').select('song_id').eq('sha256', sha256).maybeSingle()
  if (dup) { result.verdict = 'reject'; reasons.unshift({ code: 'duplicate', message: '이미 올라와 있는 파일이에요.' }) }

  if (result.verdict === 'reject') {
    const kept = await quarantine(path)
    const { data: rv } = await db.from('upload_reviews').insert({ user_id: a.user.id, title: title || '(제목 없음)', audio_path: kept, sha256, verdict: 'reject', reasons, payload }).select('id').single()
    return NextResponse.json({ verdict: 'reject', reasons, reviewId: rv?.id ?? null })
  }

  const review = result.verdict === 'pass' ? 'approved' : 'held'
  const { data: song, error } = await db.from('song_history').insert({
    user_id: a.user.id, title, prompt: '', lyrics: payload.lyrics, notes: payload.notes, genre: payload.genre,
    audio_url: path, image_url: imageUrl, status: 'completed', is_published: false,
    form: {
      kind: 'upload', review, review_reasons: reasons, ai_tools: tools, ai_credit: aiCredit, categories,
      duration_sec: payload.durationSec, consent_at: new Date().toISOString(),
      ...(fpc?.verdict === 'own-version' && fpc.songId ? { version_of: fpc.songId } : {}),
    },
  }).select('id').single()
  if (error || !song) return NextResponse.json({ error: '곡을 저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.' }, { status: 500 })

  const { error: upErr } = await db.from('creator_uploads').insert({ song_id: song.id, user_id: a.user.id, sha256, size_bytes: size, duration_sec: payload.durationSec })
  if (upErr) {
    await db.from('song_history').delete().eq('id', song.id)
    return NextResponse.json({ error: '이미 올라와 있는 파일이에요.', code: 'duplicate' }, { status: 409 })
  }
  if (fpc?.store) await db.from('song_fingerprints').insert({ song_id: song.id, user_id: a.user.id, fp: fpc.store.h, tm: fpc.store.t, n: fpc.store.h.length, verified: fpc.verified })
  await db.from('upload_reviews').insert({ user_id: a.user.id, song_id: song.id, title, audio_path: path, sha256, verdict: result.verdict, reasons, payload })
  return NextResponse.json({ verdict: result.verdict, reasons, songId: song.id })
}
