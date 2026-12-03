// 공개 음원 판정(감사 M-7): CDN 게이트가 묻는 질문 — 이 R2 키가 지금 공개 곡이고 그 주인이 정지되지 않았나.
export function validTrackKey(key: unknown): key is string {
  return typeof key === 'string' && key.length > 0 && key.length <= 500 && !key.includes('..') && !/[\u0000-\u001f\\]/.test(key)
}

/** audio_url 은 R2 키(`audio/x.mp3`)로 저장되지만 2026-05~08 곡 일부는 CDN 전체 주소로 저장돼 있다 — 둘 다 같은 곡이다 */
export const CDN_ORIGINS = ['https://cookiemusic-cdn.kjyart.workers.dev', 'https://cookiemusic-media.pages.dev']
export const audioUrlVariants = (key: string): string[] => [key, ...CDN_ORIGINS.map((o) => `${o}/${key}`)]

type Db = { from: (t: string) => any }

/** 표지 키(`covers/…`) — 음원과 달리 곡의 audio_url 이 아니라 image_url 에 들어 있다. */
export function isCoverKey(key: string): boolean {
  return key.startsWith('covers/')
}

export async function isPublicTrackKey(db: Db, key: string): Promise<boolean> {
  // 표지는 비공개 곡의 것도 주인의 보관함·재생 화면에 나와야 하므로, 휴지통에 없고 주인이 정지되지 않은 곡이 쓰고 있으면 내준다
  // (음원과 달리 표지 키는 곡 id 가 든 추측 불가 경로). 예전엔 audio_url 로만 찾아 표지가 전부 404 였다.
  const q = db.from('song_history').select('user_id')
  const { data: rows } = isCoverKey(key)
    ? await q.like('image_url', `%/${key.replace(/[\\%_]/g, (c) => '\\' + c)}`).is('trashed_at', null).limit(5)
    : await q
        .in('audio_url', audioUrlVariants(key))
        .eq('is_published', true)
        .is('trashed_at', null)
        .limit(5)
  const owners: string[] = Array.from(new Set(((rows ?? []) as { user_id: string }[]).map((r) => r.user_id)))
  if (owners.length === 0) return false
  const { data: banned } = await db.from('profiles').select('id').in('id', owners).eq('is_banned', true)
  const bannedIds = new Set(((banned ?? []) as { id: string }[]).map((b) => b.id))
  return owners.some((o) => !bannedIds.has(o))
}
