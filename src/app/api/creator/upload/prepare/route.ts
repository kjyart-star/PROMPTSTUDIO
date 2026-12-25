import { NextResponse } from 'next/server'
import { adminDb, isAdminAccount, isResponse, requireUser } from '@/lib/monetization/server'
import { checkUploadFile, SHA256_RE, UPLOAD_TYPES } from '@/lib/monetization/uploadRules'
import { hit } from '@/lib/rateLimit'
import { R2_WORKER_ORIGIN, signTicket } from '@/lib/r2Ticket'
import { uploadBlockMessage, userSanctionLevel } from '@/lib/monetization/sanctions'

/**
 * 내 곡 올리기 1단계 — 업로드 주소 발급.
 * 로그인·형식·용량·같은 파일 중복을 먼저 확인하고, 경로는 서버가 정하고, 파일은 R2 로 바로 올라간다(Supabase 저장소는 쓰지 않는다 — 무료 1GB 보호).
 */
export async function POST(request: Request) {
  const a = await requireUser()
  if (isResponse(a)) return a
  // 관리자 계정은 호출 한도 없음
  if (!hit(`creator-prepare:${a.user.id}`, 20, 3600_000) && !(await isAdminAccount(a.supabase, a.user.id))) return NextResponse.json({ error: '잠시 뒤 다시 시도해 주세요.' }, { status: 429 })

  const body = await request.json().catch(() => ({}))
  const f = checkUploadFile(body.ext, body.size)
  if (!f.ok) return NextResponse.json({ error: f.error }, { status: 400 })
  if (typeof body.sha256 !== 'string' || !SHA256_RE.test(body.sha256)) return NextResponse.json({ error: '파일 확인값이 올바르지 않아요.' }, { status: 400 })

  const db = adminDb()
  if (!db) return NextResponse.json({ error: '지금은 올릴 수 없어요.' }, { status: 503 })

  // 제재 단계표(§2-6): 제한·정지·해지 중에는 올릴 수 없다
  const blocked = uploadBlockMessage(await userSanctionLevel(db, a.user.id))
  if (blocked) return NextResponse.json({ error: blocked, code: 'sanction' }, { status: 403 })

  const { data: dup } = await db.from('creator_uploads').select('song_id').eq('sha256', body.sha256).maybeSingle()
  if (dup) return NextResponse.json({ error: '이미 올라와 있는 파일이에요.', code: 'duplicate' }, { status: 409 })

  const path = `uploads/${a.user.id}/upload-${crypto.randomUUID()}.${body.ext}`
  const ticket = signTicket('put', path, 15 * 60)
  if (!ticket) return NextResponse.json({ error: '업로드 주소를 만들지 못했어요.' }, { status: 500 })
  const uploadUrl = `${R2_WORKER_ORIGIN}/${path}?t=${ticket}`
  return NextResponse.json({ path, uploadUrl, contentType: UPLOAD_TYPES[body.ext as string] })
}
