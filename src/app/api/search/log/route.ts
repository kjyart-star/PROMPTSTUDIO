import { NextResponse } from 'next/server'
import crypto from 'crypto'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { hit } from '@/lib/rateLimit'
import { safeSearchQuery } from '@/lib/search/queryFilter'

/** 검색어 기록 — 검색어와 시각만 저장(서비스 키로만 쓰기, 공개 키로는 표에 쓸 수 없다). 걸러진 검색어·한도 초과는 조용히 무시한다. */
export async function POST(req: Request) {
  let body: any
  try { body = await req.json() } catch { return NextResponse.json({ error: 'invalid body' }, { status: 400 }) }
  const q = safeSearchQuery(body?.q)
  if (!q) return NextResponse.json({ ok: true, logged: false })

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0] ?? 'unknown'
  const h = crypto.createHash('sha256').update(ip + (process.env.IP_SALT || 'suno-music-salt')).digest('hex').slice(0, 16)
  // 도배 방지: 같은 사람은 1분에 8번, 같은 검색어는 1분에 1번만 센다(인스턴스별 최선 노력)
  if (!hit(`slog:${h}`, 8, 60_000) || !hit(`slog:${h}:${q}`, 1, 60_000)) return NextResponse.json({ ok: true, logged: false })

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) return NextResponse.json({ ok: true, logged: false })
  try {
    const admin = createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
    const { error } = await admin.from('search_log').insert({ q })
    return NextResponse.json({ ok: true, logged: !error })
  } catch {
    return NextResponse.json({ ok: true, logged: false })
  }
}
