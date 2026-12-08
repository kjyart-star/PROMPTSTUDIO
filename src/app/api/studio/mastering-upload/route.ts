import { NextResponse } from 'next/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { hasServiceKey, serviceCreds, SERVICE_KEY_MISSING } from '@/lib/supabase/serviceKey'
import { hit } from '@/lib/rateLimit'

/**
 * 마스터링본 업로드 주소 발급.
 *
 * 마스터링은 브라우저에서 끝나고, 결과 파일만 `tracks` 버킷에 올린다. 그 버킷은 사용자 세션으로는
 * 쓰기가 막혀 있어(관리자 정책) 서버가 서비스 키로 서명 업로드 주소를 만들어 준다.
 * 경로는 서버가 정한다 — 클라이언트는 확장자와 파일 크기만 알린다.
 * 남용 방지: 파일 크기 상한, 분당 연타 제한, 사용자별 하루 발급 한도(이미 올라온 마스터링본 수 + 이 인스턴스 발급 수).
 */
const TYPES: Record<string, string> = { wav: 'audio/wav', mp3: 'audio/mpeg' }
const MAX_MASTER_BYTES = 200 * 1024 * 1024
const DAILY_MASTER_UPLOADS = 20

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: '로그인이 필요해요.' }, { status: 401 })
    if (!hasServiceKey()) return NextResponse.json(SERVICE_KEY_MISSING, { status: 503 })

    const { ext, size } = await request.json().catch(() => ({}))
    if (typeof ext !== 'string' || !TYPES[ext]) {
      return NextResponse.json({ error: 'wav 또는 mp3 만 올릴 수 있어요.' }, { status: 400 })
    }
    if (typeof size !== 'number' || !Number.isFinite(size) || size <= 0) {
      return NextResponse.json({ error: '파일 크기를 확인하지 못했어요.' }, { status: 400 })
    }
    if (size > MAX_MASTER_BYTES) {
      return NextResponse.json({ error: '파일이 너무 커요. 200MB 이하로 올려 주세요.' }, { status: 413 })
    }
    if (!hit(`master-up-min:${user.id}`, 5, 60_000) || !hit(`master-up-day:${user.id}`, DAILY_MASTER_UPLOADS, 86_400_000)) {
      return NextResponse.json({ error: '오늘은 더 올릴 수 없어요. 잠시 뒤 다시 시도해 주세요.' }, { status: 429 })
    }

    const { url, key } = serviceCreds()
    const admin = createAdminClient(url, key)
    // 영속 한도: 최근 24시간에 이미 올라온 내 마스터링본 수
    const { data: files, error: listErr } = await admin.storage.from('tracks').list(`audio/${user.id}`, { limit: 200, search: 'mastered-' })
    if (listErr) throw listErr
    const since = Date.now() - 86_400_000
    const today = (files ?? []).filter((f: any) => f.name?.startsWith('mastered-') && Date.parse(f.created_at ?? '') >= since).length
    if (today >= DAILY_MASTER_UPLOADS) {
      return NextResponse.json({ error: '오늘 올릴 수 있는 마스터링본 수를 모두 썼어요. 내일 다시 올려 주세요.' }, { status: 429 })
    }

    const path = `audio/${user.id}/mastered-${crypto.randomUUID()}.${ext}`
    const { data, error } = await admin.storage.from('tracks').createSignedUploadUrl(path)
    if (error) throw error
    return NextResponse.json({ path, token: data.token, contentType: TYPES[ext], maxBytes: MAX_MASTER_BYTES })
  } catch (err) {
    console.error('mastering-upload error:', err)
    return NextResponse.json({ error: '업로드 주소를 만들지 못했어요.' }, { status: 500 })
  }
}
