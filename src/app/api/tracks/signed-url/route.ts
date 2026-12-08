import { serverError } from '@/lib/apiError'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { hasAdminSecondFactor } from '@/lib/auth/adminSecond'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { CDN_ORIGINS, audioUrlVariants } from '@/lib/publicTrack'
import { R2_WORKER_ORIGIN, isStagedKey, signTicket } from '@/lib/r2Ticket'

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const rawPath = searchParams.get('file_path')
    // 옛 곡 일부는 audio_url 이 CDN 전체 주소다 — 저장소 키로 풀어 같은 곡으로 찾고 서명한다
    const cdnPrefix = rawPath ? CDN_ORIGINS.find((o) => rawPath.startsWith(`${o}/`)) : undefined
    const filePath = cdnPrefix ? rawPath!.slice(cdnPrefix.length + 1).split('?')[0] : rawPath

    if (!filePath || filePath.includes('..')) {
      return NextResponse.json({ error: 'file_path is required' }, { status: 400 })
    }

    // 1. Get the current logged-in user's supabase client (reads cookies)
    const userSupabase = await createServerClient()
    const { data: { user } } = await userSupabase.auth.getUser()

    // 2. Query the track in song_history to check permissions.
    // If the track is published (is_published = true), anyone (including guest users) can play it.
    // If the track is a draft, only the owner (user_id = user.id) or an administrator can play it.
    // 같은 경로를 가진 행이 여러 개일 수 있다(복사본). RLS 로 내게 보이는 행(본인 것 + 공개 곡)만 온다.
    const { data: trackRows } = await userSupabase
      .from('song_history')
      .select('is_published, user_id')
      .in('audio_url', audioUrlVariants(filePath))
      .limit(20)
    const rows = trackRows || []
    // 공개 판정은 「그 경로의 원래 주인」 행이어야 한다: 본인 행이거나, 경로 소유가 행 소유자와 맞는 공개 곡.
    const ownerPrefix = /^(?:audio|stems)\/([0-9a-f-]{36})\//i.exec(filePath)?.[1]
    const trackData = rows.find(r => user && r.user_id === user.id)
      || rows.find(r => r.is_published && (!ownerPrefix || ownerPrefix === r.user_id))
      || null

    let isAllowed = false

    if (trackData) {
      if (trackData.is_published) {
        isAllowed = true
      } else if (user && trackData.user_id === user.id) {
        isAllowed = true
      }
    }

    // If still not allowed, check if the current logged-in user is an administrator
    if (!isAllowed && user) {
      const { data: profile } = await userSupabase
        .from('profiles')
        .select('is_admin')
        .eq('id', user.id)
        .maybeSingle()
      if (profile?.is_admin && (await hasAdminSecondFactor(user.id))) {
        isAllowed = true
      }
    }

    if (!isAllowed) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // 2-1. 올리기 임시 위치(R2 `uploads/`·`quarantine/`)의 비공개 곡 — 주인·관리자 미리듣기는 짧은 읽기 표가 붙은 주소로
    if (isStagedKey(filePath) && !trackData?.is_published) {
      const t = signTicket('get', filePath, 3600)
      if (!t) return NextResponse.json({ error: 'unavailable' }, { status: 503 })
      return NextResponse.json({ signedUrl: `${R2_WORKER_ORIGIN}/${filePath}?t=${t}` })
    }

    // 3. Published tracks are served from R2 through the CDN worker (public, free egress,
    //    HTTP Range streaming). The key is stored verbatim in audio_url, so the worker URL is
    //    just base + key. Absolute audio_url values (e.g. cdn.apipass.dev) and unpublished
    //    drafts are not on R2 — those fall through to Supabase signing below.
    const r2Base = process.env.NEXT_PUBLIC_R2_PUBLIC_BASE
    if (r2Base && trackData?.is_published && !/^https?:\/\//i.test(filePath)) {
      return NextResponse.json({
        signedUrl: `${r2Base.replace(/\/+$/, '')}/${filePath.split('/').map(encodeURIComponent).join('/')}`,
      })
    }

    // 4. Initialize admin client with the service role key to bypass storage RLS
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    const adminSupabase = createAdminClient(supabaseUrl, supabaseKey)

    const { data, error } = await adminSupabase.storage
      .from('tracks')
      .createSignedUrl(filePath, 3600)

    if (error) {
      console.error('Error generating signed URL on server:', error)
      return serverError('tracks/signed-url', error)
    }

    return NextResponse.json({ signedUrl: data.signedUrl })
  } catch (err: any) {
    console.error('Server signed-url route error:', err)
    return serverError('tracks/signed-url', err, 'Internal Server Error')
  }
}
