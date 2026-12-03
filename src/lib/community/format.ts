/** 화면용 작은 도우미 — 날짜 표기·목록 주소 만들기 */
export function timeAgo(iso: string, now = Date.now()): string {
  const t = new Date(iso).getTime()
  if (!Number.isFinite(t)) return ''
  const s = Math.max(0, Math.floor((now - t) / 1000))
  if (s < 60) return '방금'
  if (s < 3600) return `${Math.floor(s / 60)}분 전`
  if (s < 86_400) return `${Math.floor(s / 3600)}시간 전`
  if (s < 7 * 86_400) return `${Math.floor(s / 86_400)}일 전`
  const d = new Date(t)
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
}

export interface ListQuery { category?: string; sort?: string; q?: string; page?: number }
/** /community 목록 주소(기본값은 생략) */
export function communityHref(p: ListQuery): string {
  const sp = new URLSearchParams()
  if (p.category && p.category !== 'all') sp.set('category', p.category)
  if (p.sort && p.sort !== 'new') sp.set('sort', p.sort)
  if (p.q) sp.set('q', p.q)
  if (p.page && p.page > 1) sp.set('page', String(p.page))
  const qs = sp.toString()
  return qs ? `/community?${qs}` : '/community'
}
export const fmt = (n: number) => n.toLocaleString('ko-KR')
