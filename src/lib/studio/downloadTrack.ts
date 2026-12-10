import { withBase } from '../basePath'
import { getTrackProvenance, type TrackLike, type TrackProvenance } from './trackProvenance'
import { provenanceToParams } from './trackId3'

/** Resolve private tracks through the existing ownership-checked signing route. 곡 객체를 넘기면 MP3 에 곡 고유번호·만든 시각·만든 방법 태그를 넣는다. */
export async function downloadStudioTrack(url: string, title: string, imageUrl?: string, track?: TrackLike) {
  let audioUrl = url
  if (!/^https?:\/\//i.test(audioUrl)) {
    const signed = await fetch(withBase(`/api/tracks/signed-url?file_path=${encodeURIComponent(audioUrl)}`))
    const data = await signed.json()
    if (!signed.ok || !data.signedUrl) throw new Error('음원 접근 권한을 확인할 수 없습니다.')
    audioUrl = data.signedUrl
  }
  const params = new URLSearchParams({ url: audioUrl, filename: title })
  if (imageUrl) params.set('image', imageUrl)
  const provenance: TrackProvenance | null = track ? getTrackProvenance(track) : null
  if (provenance) {
    for (const [k, v] of Object.entries(provenanceToParams(provenance))) params.set(k, v)
  }
  const response = await fetch(withBase(`/api/download?${params}`))
  if (!response.ok) throw new Error('음원을 다운로드하지 못했습니다. 다시 시도해 주세요.')
  const blob = await response.blob()
  const objectUrl = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  // 예전에 WAV 로 저장된 마스터링 곡은 원본 그대로 받으니 확장자도 wav
  const ext = /\.wav(\?|$)/i.test(url) ? 'wav' : 'mp3'
  anchor.download = new RegExp(`\\.${ext}$`, 'i').test(title) ? title : `${title}.${ext}`
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  // Allow the browser to start consuming the blob before releasing it.
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
}
