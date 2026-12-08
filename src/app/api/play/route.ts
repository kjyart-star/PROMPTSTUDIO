import { serverError } from '@/lib/apiError'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import crypto from 'crypto'
import { hit } from '@/lib/rateLimit'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { judgeValidPlay, kstDayStartIso } from '@/lib/monetization/validPlay'
import { DEVICE_COOKIE, hashDevice, readCookie, verifySession } from '@/lib/monetization/playSession'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { track_id, duration_played, qualify, track_duration } = body

    if (typeof track_id !== 'string' || !UUID_RE.test(track_id) || typeof duration_played !== 'number' || !Number.isFinite(duration_played) || duration_played < 0 || duration_played > 86400) {
      return NextResponse.json({ error: 'invalid track_id or duration_played' }, { status: 400 })
    }

    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    const ip = req.headers.get('x-forwarded-for')?.split(',')[0] ?? 'unknown'
    const ip_hash = crypto
      .createHash('sha256')
      .update(ip + (process.env.IP_SALT || 'suno-music-salt'))
      .digest('hex')
      .substring(0, 16)

    // 재생수 조작 방지(감사 M-2): 같은 IP 의 같은 곡은 1분에 3번까지, 같은 IP 전체는 1분에 60번까지만 센다.
    // 넘어도 오류로 알리지 않고 조용히 세지 않는다(정상 재생 UI 에 영향 없음). 인스턴스별 최선 노력 제한이다.
    if (!hit(`play:${ip_hash}:${track_id}`, 3, 60_000) || !hit(`play:${ip_hash}`, 60, 60_000)) {
      return NextResponse.json({ ok: true, counted: false })
    }

    // 유효 재생 확인 호출(곡 길이의 절반을 실제로 들은 시점) — 재생 수·play_events 는 올리지 않고 정산 기준 기록만 남긴다
    const isQualify = qualify === true

    // 1. play_events 테이블에 기록 시도 (존재하지 않으면 경고 출력 후 무시)
    try {
      if (!isQualify) await supabase.from('play_events').insert({
        track_id,
        user_id: user?.id ?? null,
        duration_played,
        ip_hash,
      })
    } catch (e) {
      console.warn("play_events table not found, skipping insert")
    }

    // 1-2. 기간별 차트용 재생 기록(곡 id = song_history) + 유효 재생 원장(정산 기준용).
    //      30초 이상만 들어온다. 차트는 같은 사람의 반복을 한 번으로 세고, 정산은 valid=true 이면서 suspect 가 없는 행만 센다.
    //      서비스 키로만 쓴다(표에 공개 정책이 없다). 실패해도 재생 UI 에는 영향 없다.
    try {
      if (process.env.SUPABASE_SERVICE_ROLE_KEY && duration_played >= 30) {
        const admin = createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY)
        const listener = user?.id ?? `ip:${ip_hash}`
        let valid = false
        let suspect: string | null = null
        let device_hash: string | null = null
        let sessionStart: string | null = null
        let sess_replay = false
        try {
          const { data: song } = await admin.from('song_history').select('user_id, is_published, form').eq('id', track_id).maybeSingle()
          if (song) {
            const form = (song.form ?? {}) as Record<string, unknown>
            const stored = Number(form.duration_sec ?? form.duration) || null
            const claimed = typeof track_duration === 'number' && track_duration > 0 && track_duration < 7200 ? track_duration : null
            const dayStart = kstDayStartIso()
            const hourAgo = new Date(Date.now() - 3600_000).toISOString()
            const { count: today } = await admin.from('song_play_log').select('id', { count: 'exact', head: true })
              .eq('song_id', track_id).eq('listener', listener).eq('valid', true).gte('played_at', dayStart)
            const { count: lastHour } = await admin.from('song_play_log').select('id', { count: 'exact', head: true })
              .eq('song_id', track_id).eq('listener', listener).eq('valid', true).gte('played_at', hourAgo)
            // 기기 id(서버가 내려 준 쿠키)와 세션 표 — 유효 재생은 서버가 발급한 세션이 있어야 한다
            const did = readCookie(req.headers.get('cookie'), DEVICE_COOKIE)
            device_hash = did && /^[0-9a-f-]{36}$/i.test(did) ? hashDevice(did) : null
            const sess = verifySession(body.session, track_id, listener, device_hash)
            if (sess.ok) sessionStart = new Date(sess.startMs).toISOString()
            // 같은 기기 id 에서 30일 안에 유효 재생을 한 다른 로그인 계정 수(+같은 IP 점수)
            let others = 0
            let othersIp = 0
            let overlapping = false
            if (user) {
              if (device_hash) {
                const since30 = new Date(Date.now() - 30 * 86400_000).toISOString()
                const { data: dev } = await admin.from('song_play_log').select('listener')
                  .eq('device_hash', device_hash).eq('valid', true).gte('played_at', since30).neq('listener', listener).limit(50)
                others = new Set(((dev ?? []) as { listener: string }[]).map((r) => r.listener).filter((l) => !l.startsWith('ip:'))).size
              }
              const { data: ipRows } = await admin.from('song_play_log').select('listener, device_hash')
                .eq('ip_hash', ip_hash).eq('valid', true).gte('played_at', dayStart).neq('listener', listener).limit(50)
              othersIp = new Set(((ipRows ?? []) as { listener: string; device_hash: string | null }[])
                .filter((r) => !r.listener.startsWith('ip:') && (!device_hash || r.device_hash !== device_hash)).map((r) => r.listener)).size
            }
            if (sess.ok) {
              // 이 청취자의 다른 유효 재생 구간(시작~확인)과 겹치거나, 같은 세션 표를 다시 쓴 경우
              const { count: dup } = await admin.from('song_play_log').select('id', { count: 'exact', head: true })
                .eq('listener', listener).eq('song_id', track_id).eq('session_start', sessionStart)
              if ((dup ?? 0) > 0) sess_replay = true
              const { count: ov } = await admin.from('song_play_log').select('id', { count: 'exact', head: true })
                .eq('listener', listener).eq('valid', true).gt('played_at', sessionStart!).lt('session_start', new Date().toISOString())
              overlapping = (ov ?? 0) > 0
            }
            const r = judgeValidPlay({
              playedSec: duration_played,
              durationSec: stored ?? claimed,
              listenerId: listener,
              ownerId: song.user_id ?? null,
              isPublished: song.is_published === true,
              playsToday: today ?? 0,
              validWithinHour: (lastHour ?? 0) > 0,
              otherAccountsSameDevice: others,
              otherAccountsSameIp: othersIp,
              session: isQualify ? (sess.ok ? 'ok' : sess.reason === 'missing' ? 'missing' : 'bad') : undefined,
              serverElapsedSec: sess.ok ? (Date.now() - sess.startMs) / 1000 : undefined,
              overlapping: overlapping || sess_replay,
            })
            // 유효 재생은 「절반을 들은 확인 호출 + 서버 서명 세션」일 때만 — 30초 시점의 일반 기록은 항상 유효가 아니다
            valid = r.valid && isQualify
            suspect = isQualify ? r.suspect : null
          }
        } catch {
          valid = false
        }
        if (!isQualify || valid || suspect) {
          const row = { song_id: track_id, listener, valid, suspect, ip_hash, played_sec: Math.floor(duration_played) }
          // 새 열(device_hash·session_start)이 아직 없는 DB 에서도 기록이 끊기지 않게, 실패하면 옛 열만으로 다시 쓴다
          const { error: insErr } = await admin.from('song_play_log').insert({ ...row, device_hash, session_start: isQualify ? sessionStart : null })
          if (insErr) await admin.from('song_play_log').insert(row)
        }
      }
    } catch {
      console.warn('song_play_log insert skipped')
    }

    if (isQualify) return NextResponse.json({ ok: true })

    // 2. song_history 테이블의 form 내 play_count 증가, 또는 tracks 테이블의 play_count 증가
    try {
      const { data: song } = await supabase
        .from('song_history')
        .select('form')
        .eq('id', track_id)
        .maybeSingle()

      if (song) {
        const currentForm = song.form || {}
        const currentPlayCount = Number(currentForm.play_count || 0)
        const updatedForm = {
          ...currentForm,
          play_count: currentPlayCount + 1
        }
        await supabase
          .from('song_history')
          .update({ form: updatedForm })
          .eq('id', track_id)
      } else {
        // 만약 song_history에 없다면 (채널에 등록된 앨범 내의 track일 경우)
        const { data: track } = await supabase
          .from('tracks')
          .select('play_count')
          .eq('id', track_id)
          .maybeSingle()
          
        if (track) {
          await supabase
            .from('tracks')
            .update({ play_count: (track.play_count || 0) + 1 })
            .eq('id', track_id)
        }
      }
    } catch (songHistoryErr) {
      console.warn("failed to update play_count in song_history or tracks:", songHistoryErr)
    }

    return NextResponse.json({ ok: true })
  } catch (err: any) {
    console.error('Error logging play event:', err)
    return serverError('play', err, 'Internal Server Error')
  }
}
