import { NextRequest, NextResponse } from 'next/server'
import NodeID3 from 'node-id3'
import { createClient } from '@/lib/supabase/server'
import { assertSafeUrl } from '@/lib/security/ssrf'
import { MAX_AUDIO_BYTES, MAX_IMAGE_BYTES, isAllowedDownloadHost, readCapped } from '@/lib/security/downloadHosts'
import { buildTrackId3Tags, parseTrackProvenanceParams } from '@/lib/studio/trackId3'

export async function GET(request: NextRequest) {
  // Require an authenticated session — this endpoint proxies server-side
  // fetches, so it must never be callable anonymously.
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const fileUrl = searchParams.get('url')
  const imageUrl = searchParams.get('image')
  let filename = searchParams.get('filename') || 'track.mp3'

  // Ensure filename has .mp3 extension if not present
  if (!filename.toLowerCase().endsWith('.mp3')) {
    filename = `${filename}.mp3`
  }

  if (!fileUrl) {
    return NextResponse.json({ error: 'Missing url parameter' }, { status: 400 })
  }

  // SSRF guard: reject non-http(s) and any URL resolving to an internal IP.
  let safeFileUrl: URL
  try {
    safeFileUrl = await assertSafeUrl(fileUrl)
  } catch {
    return NextResponse.json({ error: 'Invalid or disallowed url' }, { status: 400 })
  }
  // 우리 저장소·CDN·생성 공급자 CDN 만(개방형 프록시 방지, 감사 M-12)
  if (!isAllowedDownloadHost(safeFileUrl)) {
    return NextResponse.json({ error: 'Invalid or disallowed url' }, { status: 400 })
  }

  try {
    // 1. Fetch Audio file
    const audioRes = await fetch(safeFileUrl, { redirect: 'error' })
    if (!audioRes.ok) {
      throw new Error(`Failed to fetch audio file: ${audioRes.statusText}`)
    }
    const capped = await readCapped(audioRes, MAX_AUDIO_BYTES)
    if (!capped) return NextResponse.json({ error: 'File too large' }, { status: 413 })
    let audioBuffer = capped

    // 2. 앨범 아트(있을 때만) + 곡 근거 태그(곡 고유번호·만든 시각·만든 방법, 데이터로 확인되는 값만)
    let imageBuffer: Buffer | null = null
    let imageMime = 'image/jpeg'
    if (imageUrl) {
      try {
        const safeImageUrl = await assertSafeUrl(imageUrl)
        if (!isAllowedDownloadHost(safeImageUrl)) throw new Error('image host not allowed')
        const imageRes = await fetch(safeImageUrl, { redirect: 'error' })
        imageBuffer = imageRes.ok ? await readCapped(imageRes, MAX_IMAGE_BYTES) : null
        imageMime = imageRes.headers.get('Content-Type') || 'image/jpeg'
      } catch (imgError) {
        console.error('Failed to embed album art:', imgError)
        // Non-blocking: continue without image embedding if image fetch fails
      }
    }

    const provenance = parseTrackProvenanceParams(searchParams)
    const provenanceTags = provenance ? buildTrackId3Tags(provenance) : null
    if (imageBuffer || provenanceTags) {
      try {
        const tags = {
          ...(imageBuffer ? {
            title: filename.replace(/\.mp3$/i, ''),
            image: {
              mime: imageMime,
              type: {
                id: 3, // Cover (front)
                name: 'front cover'
              },
              description: 'Album Art',
              imageBuffer: imageBuffer
            }
          } : {}),
          ...(provenanceTags ?? {}),
        }
        audioBuffer = Buffer.from(NodeID3.write(tags, audioBuffer))
      } catch (tagError) {
        console.error('Failed to write ID3 tags:', tagError)
        // Non-blocking: 태그를 못 넣어도 음원은 내려준다
      }
    }

    const headers = new Headers()
    const safeFilename = encodeURIComponent(filename)
    headers.set('Content-Disposition', `attachment; filename="${safeFilename}"; filename*=UTF-8''${safeFilename}`)
    headers.set('Content-Type', 'audio/mpeg')
    headers.set('Content-Length', audioBuffer.length.toString())

    return new NextResponse(new Uint8Array(audioBuffer), {
      status: 200,
      headers
    })
  } catch (error) {
    console.error('Download error:', error)
    return NextResponse.json({ error: 'Failed to download file' }, { status: 500 })
  }
}
