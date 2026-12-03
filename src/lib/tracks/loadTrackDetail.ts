import { lyricsOfItem } from '@/lib/studio/lyricsOf'
import { sanitizeCategories, type ChartCategoryId } from '@/lib/charts/categories'
import { getWindowCounts } from '@/lib/charts/cachedCounts'
import { deriveTags } from './tags'
import { trackLevel, type TrackLevel } from './level'
import { trackCredits, type TrackCredits } from './credit'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
type Db = { from: (t: string) => any }

export interface TrackDetail {
  id: string
  title: string
  coverUrl: string | null
  /** 재생용 원본 키(또는 주소) — 화면에서 서명 주소로 바꿔 쓴다 */
  fileUrl: string
  durationSec: number | null
  lyrics: string
  style: string
  tags: string[]
  categories: ChartCategoryId[]
  plays: number
  likes: number
  createdAt: string
  artist: { name: string; slug: string | null; avatarUrl: string | null }
  level: TrackLevel
  credits: TrackCredits
  /** 이번 주 청취자 기준 순위(기록이 없으면 null) */
  weekRank: { rank: number; listeners: number } | null
  others: { id: string; title: string; coverUrl: string | null }[]
}

const WEEK_MS = 7 * 86_400_000

/** 공개 곡만 — 비공개·휴지통·정지 계정·없는 곡은 null(페이지는 404). */
export async function loadTrackDetail(db: Db, id: string): Promise<TrackDetail | null> {
  if (!UUID_RE.test(id)) return null
  const { data: row } = await db
    .from('song_history')
    .select('*')
    .eq('id', id)
    .eq('is_published', true)
    .eq('status', 'completed')
    .is('trashed_at', null)
    .maybeSingle()
  if (!row) return null

  const [profileRes, channelRes] = await Promise.all([
    db.from('public_profiles').select('id, display_name, handle, avatar_url, is_banned').eq('id', row.user_id).maybeSingle(),
    row.channel_id
      ? db.from('artists').select('name, slug, avatar_url').eq('id', row.channel_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ])
  const profile = profileRes.data
  if (profile?.is_banned) return null
  const channel = channelRes.data

  let othersQ = db
    .from('song_history')
    .select('id, title, image_url')
    .eq('user_id', row.user_id)
    .eq('is_published', true)
    .eq('status', 'completed')
    .is('trashed_at', null)
    .neq('id', row.id)
    .order('created_at', { ascending: false })
    .limit(6)
  if (row.channel_id) othersQ = othersQ.eq('channel_id', row.channel_id)
  const [othersRes, counts] = await Promise.all([othersQ, getWindowCounts(WEEK_MS).catch(() => ({}))])

  const mine = (counts as Record<string, number>)[row.id] ?? 0
  const weekRank = mine > 0
    ? { rank: Object.values(counts as Record<string, number>).filter((n) => n > mine).length + 1, listeners: mine }
    : null

  const form = row.form && typeof row.form === 'object' ? row.form : {}
  const plays = Number(form.play_count || 0)
  const likes = Number(form.like_count || (row.liked ? 1 : 0))
  return {
    id: row.id,
    title: row.title || '제목 없음',
    coverUrl: row.image_url || null,
    fileUrl: row.audio_url || '',
    durationSec: Number(form.duration_sec) || null,
    lyrics: lyricsOfItem(row),
    style: typeof row.prompt === 'string' ? row.prompt.trim() : '',
    tags: deriveTags({ genre: row.genre, prompt: row.prompt, form }),
    categories: sanitizeCategories(form.categories),
    plays,
    likes,
    createdAt: row.created_at,
    artist: {
      name: channel?.name || profile?.display_name || profile?.handle || 'Suno AI',
      slug: channel?.slug || profile?.handle || null,
      avatarUrl: channel?.avatar_url || profile?.avatar_url || null,
    },
    level: trackLevel(plays, likes),
    credits: trackCredits(row),
    weekRank,
    others: ((othersRes.data as any[]) || []).map((o) => ({ id: o.id, title: o.title, coverUrl: o.image_url || null })),
  }
}
