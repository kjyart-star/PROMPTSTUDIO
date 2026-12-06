import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Music } from 'lucide-react'
import { ShareTrackButton } from '@/components/common/ShareTrackButton'
import { createClient } from '@/lib/supabase/server'
import { deriveTags, isSafeTag } from '@/lib/tracks/tags'

export const revalidate = 0

interface PageProps { params: Promise<{ tag: string }> }

const decode = (raw: string) => { try { return decodeURIComponent(raw).trim() } catch { return '' } }

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const tag = decode((await params).tag)
  if (!isSafeTag(tag)) return { title: '쿠키뮤직', robots: { index: false } }
  return {
    title: `#${tag} 곡 모음 | 쿠키뮤직`,
    description: `「${tag}」 스타일로 만든 AI 곡을 쿠키뮤직에서 들어 보세요.`,
    alternates: { canonical: `https://cookieplay.app/music/tags/${encodeURIComponent(tag)}` },
  }
}

export default async function TagPage({ params }: PageProps) {
  const tag = decode((await params).tag)
  if (!isSafeTag(tag)) notFound()
  const db = await createClient()
  const esc = tag.replace(/[\\%_]/g, (c) => `\\${c}`)
  const base = () => db.from('song_history').select('id, title, image_url, prompt, genre, form, created_at')
    .eq('is_published', true).eq('status', 'completed').is('trashed_at', null)
  const [byStyle, byGenre] = await Promise.all([
    base().ilike('prompt', `%${esc}%`).order('created_at', { ascending: false }).limit(120),
    base().ilike('genre', esc).order('created_at', { ascending: false }).limit(60),
  ])
  const seen = new Set<string>()
  const lower = tag.toLowerCase()
  const songs = [...(byStyle.data || []), ...(byGenre.data || [])].filter((s: any) => {
    if (seen.has(s.id)) return false
    seen.add(s.id)
    return deriveTags({ genre: s.genre, prompt: s.prompt, form: s.form }).some((t) => t.toLowerCase() === lower)
  }).slice(0, 60)

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-8">
      <h1 className="text-2xl font-black text-on-surface">#{tag}</h1>
      {songs.length === 0 ? (
        <p className="text-sm text-on-surface-variant">이 태그로 공개된 곡이 아직 없어요.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
          {songs.map((s: any) => (
            <li key={s.id} className="relative">
              <Link href={`/tracks/${s.id}`} className="group block">
                <div className="aspect-square overflow-hidden rounded-xl border border-outline-variant/15 bg-surface-container-lowest">
                  {s.image_url ? <img src={s.image_url} alt="" className="h-full w-full object-cover transition-transform group-hover:scale-105" /> : <div className="flex h-full items-center justify-center"><Music className="h-6 w-6 text-on-surface-variant/40" /></div>}
                </div>
                <span className="mt-1.5 block truncate text-xs font-semibold text-on-surface group-hover:text-primary">{s.title}</span>
              </Link>
              <ShareTrackButton track={{ id: s.id, title: s.title }} className="absolute right-1 top-1 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-background/70 text-on-surface hover:text-primary" />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
