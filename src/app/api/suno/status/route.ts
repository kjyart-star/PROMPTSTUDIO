import { NextResponse, after } from 'next/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { getSunoStatus } from '@/lib/suno/channel'
import { hasServiceKey, serviceCreds, SERVICE_KEY_MISSING } from '@/lib/supabase/serviceKey'
import { createHash } from 'node:crypto'
import { kickFreeQueue } from '@/lib/lyricsSync/kick'
import { isMobileUA } from '@/lib/lyricsSync/platform'
import { REFUNDED_MESSAGE, REFUND_PENDING_MESSAGE, refundFailedSong } from '@/lib/suno/failRefund'

/**
 * 스토리지 쓰기 전용 클라이언트.
 *
 * 생성 결과는 `tracks`(비공개) 버킷에 넣는데, 그 버킷은 관리자만 쓰도록 정책이 걸려 있어
 * 사용자 세션 클라이언트로는 업로드가 막힌다. 서버에서만 도는 경로이므로 서비스 키를 쓴다.
 */
function storageClient() {
  const { url, key } = serviceCreds()
  return createAdminClient(url, key)
}

/**
 * 외부 CDN 의 결과물을 우리 스토리지로 옮긴다.
 *
 * `mode: 'path'` 는 비공개 `tracks` 버킷용이라 **경로만** 돌려준다 — 재생은
 * `/api/tracks/signed-url` 이 서명해서 내보낸다(업로드 경로와 같은 규칙).
 * `mode: 'publicUrl'` 는 공개 버킷(커버 이미지)용이다.
 *
 * 실패하면 원본 URL 을 그대로 돌려주되 **에러를 삼키지 않고 남긴다** — 예전에는 존재하지도
 * 않는 버킷(`audio_uploads`)에 올리려다 조용히 실패해서, 음원이 계속 외부 CDN 을 가리켰다.
 */
async function uploadToStorage(
  supabase: any,
  url: string,
  bucketName: string,
  filePath: string,
  mode: 'path' | 'publicUrl' = 'publicUrl'
): Promise<string> {
  if (!url) return ''
  try {
    const res = await fetch(url)
    if (!res.ok) {
      console.error(`Failed to download file from URL: ${url}`)
      return url
    }
    const contentType = res.headers.get('content-type') || 'application/octet-stream'
    const arrayBuffer = await res.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    const { error } = await supabase.storage
      .from(bucketName)
      .upload(filePath, buffer, {
        upsert: true,
        contentType: contentType
      })

    if (error) {
      console.error(`Failed to upload ${filePath} to ${bucketName}:`, error)
      return url
    }

    if (mode === 'path') return filePath

    const { data: { publicUrl } } = supabase.storage
      .from(bucketName)
      .getPublicUrl(filePath)

    return publicUrl
  } catch (err) {
    console.error(`Error uploading file from ${url} to storage:`, err)
    return url
  }
}

export async function GET(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (!hasServiceKey()) return NextResponse.json(SERVICE_KEY_MISSING, { status: 503 })

    const { searchParams } = new URL(request.url)
    const taskId = searchParams.get('taskId')
    const historyId = searchParams.get('historyId')

    if (!taskId || !historyId) {
      return NextResponse.json({ error: 'taskId and historyId are required' }, { status: 400 })
    }

    // Authorize BEFORE looking up the provider task or using privileged storage.
    const { data: originalItem, error: historyError } = await supabase
      .from('song_history').select('*').eq('id', historyId).eq('user_id', user.id).maybeSingle()
    if (historyError) return NextResponse.json({ error: 'History lookup failed' }, { status: 500 })
    if (!originalItem || originalItem.suno_task_id !== taskId) {
      return NextResponse.json({ error: 'Task not found' }, { status: 404 })
    }
    if (originalItem.status === 'completed') {
      return NextResponse.json({ status: 'completed', audio_url: originalItem.audio_url, image_url: originalItem.image_url })
    }

    if (originalItem.status === 'failed' && originalItem.suno_task_id) {
      const { refunded } = await refundFailedSong(supabase, originalItem, user.id)
      return NextResponse.json({ status: 'failed', refunded, message: refunded ? REFUNDED_MESSAGE : REFUND_PENDING_MESSAGE })
    }

    // 접수한 그 채널에만 묻는다 — 작업 id 의 접두사가 길을 정한다.
    // 접두사가 없는 id 는 2채널 이전에 만들어진 것이라 APIPASS 로 간다.
    const outcome = await getSunoStatus(taskId)

    if (!outcome.ok) {
      console.error('suno status lookup failed:', outcome.message)
      return NextResponse.json({ error: '상태를 확인하지 못했어요. 잠시 뒤 다시 시도해 주세요.' }, { status: 400 })
    }

    if (outcome.state === 'succeeded') {
      // Extract the first generated audio and image
      const resultsArr = outcome.results
      if (!resultsArr.length || resultsArr.some(result => !result.audio_url)) {
        return NextResponse.json({ error: 'Provider returned incomplete audio results' }, { status: 502 })
      }
      const mockAudioUrl = resultsArr[0]?.audio_url || ''
      const mockImageUrl = resultsArr[0]?.image_url || ''

      // 생성 결과를 우리 스토리지로 옮긴다 — 외부 CDN 링크가 사라져도 곡이 남게.
      const storage = storageClient()
      let finalAudioUrl = mockAudioUrl
      let finalImageUrl = mockImageUrl

      if (mockAudioUrl) {
        finalAudioUrl = await uploadToStorage(storage, mockAudioUrl, 'tracks', `audio/${historyId}.mp3`, 'path')
      }
      if (mockImageUrl) {
        finalImageUrl = await uploadToStorage(storage, mockImageUrl, 'avatars', `suno_covers/${user.id}/${historyId}.png`)
      }

      if (resultsArr.length > 0) {
        resultsArr[0].audio_url = finalAudioUrl
        resultsArr[0].image_url = finalImageUrl
      }

      // If there are multiple variations (Suno normally generates 2 tracks), insert them as separate entries
      if (resultsArr.length > 1 && originalItem) {
        for (let i = 1; i < resultsArr.length; i++) {
          const extraAudio = resultsArr[i]?.audio_url || ''
          const extraImage = resultsArr[i]?.image_url || ''
          if (extraAudio) {
            // Stable primary key makes concurrent polls/retries idempotent without a migration.
            const hash = createHash('sha256').update(`${user.id}:${historyId}:${taskId}:${i}`).digest('hex')
            const extraId = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-5${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`
            const finalExtraAudio = await uploadToStorage(storage, extraAudio, 'tracks', `audio/${extraId}.mp3`, 'path')
            const finalExtraImage = extraImage
              ? await uploadToStorage(storage, extraImage, 'avatars', `suno_covers/${user.id}/${extraId}.png`)
              : ''

            resultsArr[i].audio_url = finalExtraAudio
            resultsArr[i].image_url = finalExtraImage

            const { error: variationError } = await supabase.from('song_history').upsert({
              id: extraId,
              user_id: user.id,
              title: originalItem.title + ` (v${i + 1})`,
              prompt: originalItem.prompt || '',
              lyrics: originalItem.lyrics || '',
              notes: originalItem.notes || '',
              form: { ...(originalItem.form || {}), ...(resultsArr[i]?.id ? { suno_audio_id: String(resultsArr[i].id) } : {}) },
              suno_task_id: taskId,
              status: 'completed',
              audio_url: finalExtraAudio,
              image_url: finalExtraImage,
              is_published: false
            }, { onConflict: 'id', ignoreDuplicates: true })
            if (variationError) {
              return NextResponse.json({ error: 'Could not save all generated tracks. Retry status lookup.' }, { status: 500 })
            }
          }
        }
      }

      // Only mark the parent complete after EVERY variation has been saved.
      const { data: saved, error } = await supabase.from('song_history')
        .update({
          status: 'completed', audio_url: finalAudioUrl, image_url: finalImageUrl,
          // 스템 분리에 쓰는 Suno 곡 id — 이 id 가 있어야 나중에 보컬/악기를 나눌 수 있다
          ...(resultsArr[0]?.id ? { form: { ...(originalItem.form || {}), suno_audio_id: String(resultsArr[0].id) } } : {}),
        })
        .eq('id', historyId).eq('user_id', user.id).eq('suno_task_id', taskId)
        .select('id').maybeSingle()
      if (error || !saved) return NextResponse.json({ error: 'Could not save generated track' }, { status: 500 })
      // 폰에서 만든 곡은 브라우저가 가사 시간을 계산하지 않는다 — 생성이 끝나는 즉시 서버 무료 큐를 깨운다
      if (originalItem.form?.client_platform === 'mobile' || isMobileUA(request.headers.get('user-agent'))) after(kickFreeQueue)

      return NextResponse.json({
        status: 'completed',
        audio_url: finalAudioUrl,
        image_url: finalImageUrl,
        results: resultsArr
      })
    } else if (outcome.state === 'failed') {
      // 실패 확정 — 행을 실패로 닫고, 차감한 크레딧을 한 번만 돌려준다
      await supabase
        .from('song_history')
        .update({ status: 'failed' })
        .eq('id', historyId)
        .eq('user_id', user.id)

      const { refunded } = await refundFailedSong(supabase, originalItem, user.id)
      return NextResponse.json({
        status: 'failed',
        refunded,
        message: refunded ? REFUNDED_MESSAGE : REFUND_PENDING_MESSAGE,
        reason: outcome.message,
      })
    } else {
      return NextResponse.json({ status: 'processing', state: outcome.message })
    }
  } catch (err: any) {
    console.error('API GET suno/status error:', err)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
