import { serverError } from '@/lib/apiError'
import { NextResponse, after } from 'next/server'
import { hasAdminSecondFactor } from '@/lib/auth/adminSecond'
import { purgeTrackCache } from '@/lib/cdnPurge'
import { createClient } from '@/lib/supabase/server'
import { validateAutoLrc } from '@/lib/player/lrcValidate'
import { LRC_BROWSER_MODEL, audioKeyOf } from '@/lib/studio/lyricsOf'
import { gpuDone } from '@/lib/player/lrcWorkerJobs'
import { clientInfoOf, modelTagOf } from '@/lib/lyricsSync/submission'
import { releaseIfSynced } from '@/lib/lyricsSync/publishGate'
import { kickFreeQueue } from '@/lib/lyricsSync/kick'
import { sanitizeCategories } from '@/lib/charts/categories'

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id } = await params
    const body = await request.json()
    const { is_published, playlist_id, liked, image_url, video_url, genre, channel_id, trashed, title, lyrics, lrc, lrc_auto, lrc_auto_v, playlist_order, categories } = body

    // 1. 소유권 확인
    const { data: songCheck } = await supabase
      .from('song_history')
      .select('user_id, form, audio_url')
      .eq('id', id)
      .single()

    if (!songCheck) {
      return NextResponse.json({ error: 'Song not found' }, { status: 404 })
    }

    const isOwner = songCheck.user_id === user.id

    // 2. 관리자 권한 확인
    const { data: profileData } = await supabase
      .from('profiles')
      .select('is_admin')
      .eq('id', user.id)
      .single()
    const isAdmin = !!profileData?.is_admin && (await hasAdminSecondFactor(user.id))

    if (!isOwner && !isAdmin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // 소유자가 아니고 관리자일 경우, 오직 'is_published'만 수정 가능하도록 제한
    const updateData: any = {}
    if (!isOwner && isAdmin) {
      if (playlist_id !== undefined || channel_id !== undefined) {
        return NextResponse.json({ error: 'Admins can only change the publishing status or media of other users\' songs.' }, { status: 403 })
      }
      if (is_published !== undefined) updateData.is_published = is_published
      if (image_url !== undefined) updateData.image_url = image_url
      if (video_url !== undefined) updateData.video_url = video_url
    } else {
      // 소유자인 경우 모든 항목 수정 가능
      if (is_published !== undefined) updateData.is_published = is_published
      if (playlist_id !== undefined) updateData.playlist_id = playlist_id
      if (liked !== undefined) updateData.liked = liked
      if (playlist_order === null || Number.isInteger(playlist_order)) updateData.playlist_order = playlist_order
      if (trashed === false) updateData.trashed_at = null // 휴지통에서 복원
      if (typeof title === 'string' && title.trim()) updateData.title = title.trim().slice(0, 200)
      if (typeof lyrics === 'string') updateData.lyrics = lyrics.slice(0, 20000)
      if (lrc !== undefined) {
        // 가사 시간표(LRC/SRT 를 읽은 결과) — form.lrc 에 보관, null 이면 지운다
        const base = (songCheck as any).form && typeof (songCheck as any).form === 'object' ? { ...(songCheck as any).form } : {}
        // 이 경로로 들어오는 시간표는 사용자가 올리거나 편집한 것 — lrc_by 로 표시해 옛 자동 결과(표시 없음)와 구분한다
        if (lrc === null) { delete base.lrc; delete base.lrc_by }
        else if (Array.isArray(lrc)) { base.lrc = lrc.slice(0, 2000).map((l: any) => ({ t: Number(l.t) || 0, text: String(l.text || '').slice(0, 500) })); base.lrc_by = 'user'; delete base.lrc_review }
        updateData.form = base
      }
      if (Array.isArray(lrc_auto) && lrc === undefined) {
        // 자동 맞추기 결과 — 사용자가 올린 form.lrc 와 따로 form.lrc_auto 에 판 번호와 함께 둔다(사용자 시간표가 있으면 저장하지 않는다)
        const base = (songCheck as any).form && typeof (songCheck as any).form === 'object' ? { ...(songCheck as any).form } : {}
        // 시간이 단조 증가하고 곡 길이 안인 결과만 받는다(검증 규칙은 공개 곡 공유 라우트와 같다)
        const check = validateAutoLrc(lrc_auto, { durationSec: Number(base.duration_sec ?? base.duration) || null })
        // 회사 PC 사전 계산(GPU) 결과가 이미 있으면 브라우저 결과로 덮지 않는다
        if (check.ok && !gpuDone(base) && (base.lrc_by !== 'user' || !Array.isArray(base.lrc) || !base.lrc.length)) {
          base.lrc_auto = check.lines
          base.lrc_auto_v = Number(lrc_auto_v) || 0
          // 계산한 음원 파일에 묶는다(파일이 바뀌면 이 시간표는 쓰지 않는다)
          base.lrc_auto_audio = audioKeyOf((songCheck as any).audio_url)
          // 웹·앱 공용 제출 형식 — 클라이언트(web/ios/android)·엔진·모델을 함께 남긴다
          base.lrc_auto_model = modelTagOf(clientInfoOf(body, LRC_BROWSER_MODEL))
          // 정렬 신뢰도가 낮으면 만든 사람에게 「가사 시간 확인」을 권한다(사람이 고친 값이 최우선)
          if (body?.lrc_review === true) base.lrc_review = { reason: 'low-confidence', at: new Date().toISOString() }
          else delete base.lrc_review
          updateData.form = base
        }
      }
      // 상황별 카테고리(차트 칩) — form.categories. 알 수 없는 값은 버리고 최대 2개
      if (categories !== undefined && (sanitizeCategories(categories).length > 0 || Array.isArray((songCheck as any).form?.categories))) {
        const base = updateData.form ?? ((songCheck as any).form && typeof (songCheck as any).form === 'object' ? { ...(songCheck as any).form } : {})
        base.categories = sanitizeCategories(categories)
        updateData.form = base
      }
      // 비공개로 돌리면 공개 대기도 끝낸다
      const curForm = (songCheck as any).form
      if (is_published === false && curForm?.publish_pending) {
        updateData.form = { ...(updateData.form ?? curForm) }
        delete updateData.form.publish_pending
      }
      // 가사 싱크가 끝나 공개를 기다리던 곡이면 이제 공개한다(DB 트리거도 시간표가 있으면 통과시킨다)
      if (updateData.form) Object.assign(updateData, releaseIfSynced(updateData.form))
      if (image_url !== undefined) updateData.image_url = image_url
      if (video_url !== undefined) updateData.video_url = video_url
      if (genre !== undefined) updateData.genre = genre
      if (channel_id !== undefined) {
        // 남의 채널에 내 곡을 붙일 수 없다. 채널 소유권을 서버에서 반드시 확인한다.
        if (channel_id === null) {
          updateData.channel_id = null
        } else {
          const { data: channelCheck } = await supabase
            .from('artists')
            .select('owner_user_id')
            .eq('id', channel_id)
            .single()

          if (!channelCheck || channelCheck.owner_user_id !== user.id) {
            return NextResponse.json({ error: 'You do not own this channel.' }, { status: 403 })
          }
          updateData.channel_id = channel_id
        }
      }
    }

    const { data, error } = await supabase
      .from('song_history')
      .update(updateData)
      .eq('id', id)
      .select()
      .single()

    if (error) {
      return serverError('song-history/[id]', error)
    }
    // 공개 요청이 「가사 싱크 처리 중」으로 바뀌었으면 서버 무료 큐도 깨운다(PC 브라우저가 먼저 끝내면 큐는 건너뛴다)
    if (is_published === true && (data as any)?.form?.publish_pending) after(kickFreeQueue)
    // 비공개로 돌린 곡: CDN 캐시 퍼지(파일은 그대로, 공개 게이트가 이미 막는다 — 감사 M-7)
    if (is_published === false && (data as any)?.audio_url) after(() => purgeTrackCache([(data as any).audio_url]).then(() => undefined))

    return NextResponse.json(data)
  } catch (err: any) {
    console.error('API PUT song_history error:', err)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
