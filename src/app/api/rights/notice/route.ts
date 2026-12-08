import { NextResponse } from 'next/server'
import crypto from 'crypto'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { hit } from '@/lib/rateLimit'
import { parseNotice, songIdFromUrl, normalizeContact, planNotice, NOTICE_LIMITS } from '@/lib/monetization/rights'

/**
 * 권리 침해 신고(권리자 통지) — 로그인 없이 낼 수 있다(권리자는 우리 회원이 아닐 수 있다).
 * 접수되면 곡을 바로 숨기고(정산 보류 포함) 올린 사람이 업로드 화면에서 알림을 보게 한다. 모든 단계는 변경 불가 원장에 남는다.
 * 같은 신고자(IP·연락처)가 24시간 안에 서로 다른 곡·크리에이터를 여러 개 내리려 하면 접수만 받고 숨김은 관리자 확인으로 넘긴다(악용 방지).
 * 숨김은 삭제가 아니다 — 파일은 그대로 두고, 올린 사람의 재개 요구 또는 관리자 확인으로 되돌릴 수 있다.
 */
export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0] ?? 'unknown'
  const ipHash = crypto.createHash('sha256').update(ip + (process.env.IP_SALT || 'suno-music-salt')).digest('hex').slice(0, 16)
  if (!hit(`rights:${ipHash}`, 5, 3600_000) || !hit('rights:all', 200, 3600_000)) return NextResponse.json({ error: '잠시 뒤 다시 시도해 주세요.' }, { status: 429 })
  const parsed = parseNotice(await request.json().catch(() => ({})))
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })
  const n = parsed.value
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!key || !process.env.NEXT_PUBLIC_SUPABASE_URL) return NextResponse.json({ error: '지금은 접수할 수 없어요. 잠시 뒤 다시 시도해 주세요.' }, { status: 503 })
  const db = createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL, key)

  const songId = songIdFromUrl(n.targetUrl)!
  const { data: song } = await db.from('song_history').select('id, user_id, title, is_published, form').eq('id', songId).maybeSingle()

  // 영속 한도: 같은 IP·같은 연락처의 최근 24시간 통지를 DB 에서 센다. 조회가 실패하면 위 메모리 한도만 적용한다.
  const contactKey = normalizeContact(n.claimantContact)
  const since = new Date(Date.now() - NOTICE_LIMITS.windowMs).toISOString()
  const [byIp, byContact] = await Promise.all([
    db.from('rights_notices').select('id, song_id, owner_id, status').eq('ip_hash', ipHash).gte('created_at', since).limit(100),
    db.from('rights_notices').select('id, song_id, owner_id, status').eq('claimant_contact', contactKey).gte('created_at', since).limit(100),
  ])
  let hide = true
  if (!byIp.error && !byContact.error) {
    const seen = new Map<number, { id: number; song_id: string | null; owner_id: string | null; status: string }>()
    for (const r of [...(byIp.data ?? []), ...(byContact.data ?? [])]) seen.set(r.id, r)
    const recent = [...seen.values()]
    const dup = song && recent.find((r) => r.song_id === song.id)
    if (dup) return NextResponse.json({ ok: true, receipt: dup.id })
    const plan = planNotice(recent, song?.id ?? null, song?.user_id ?? null)
    if (!plan.allow) return NextResponse.json({ error: '신고가 짧은 시간에 너무 많이 접수됐어요. 잠시 뒤 다시 시도해 주세요.' }, { status: 429 })
    hide = plan.hide
  }
  const doHide = !!song && hide
  const { data: notice, error } = await db.from('rights_notices').insert({
    song_id: song?.id ?? null, owner_id: song?.user_id ?? null, kind: n.kind, claimant_name: n.claimantName, claimant_contact: contactKey,
    target_url: n.targetUrl, basis: n.basis, description: n.description, declaration: true,
    status: doHide ? 'hidden' : 'received', was_published: song?.is_published === true, ip_hash: ipHash,
  }).select('id').single()
  if (error || !notice) return NextResponse.json({ error: '접수하지 못했어요. 잠시 뒤 다시 시도해 주세요.' }, { status: 500 })
  await db.from('rights_notice_events').insert({ notice_id: notice.id, event: 'received', note: n.kind })

  if (doHide && song) {
    // 즉시 숨김 + 정산 보류. 이미 다른 사유로 숨겨진 곡도 통지 기록은 남는다.
    const form = { ...(song.form ?? {}), review: 'hidden', settle_hold: true, rights_notice_id: notice.id }
    await db.from('song_history').update({ is_published: false, form }).eq('id', song.id)
    await db.from('upload_reviews').insert({ user_id: song.user_id, song_id: song.id, title: song.title, verdict: 'hidden', reasons: [{ code: 'rights_notice', message: '권리자의 침해 신고가 접수되어 곡을 비공개로 바꿨어요. 권리가 있다면 「재개 요구」로 소명해 주세요.' }] })
    await db.from('rights_notice_events').insert({ notice_id: notice.id, event: 'hidden', note: '접수 즉시 숨김·정산 보류' })
  }
  return NextResponse.json({ ok: true, receipt: notice.id })
}
