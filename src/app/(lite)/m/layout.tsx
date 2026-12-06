import type { Metadata, Viewport } from 'next'
import { createClient } from '@/lib/supabase/server'
import { loadLikedIds } from '@/lib/lite/data'
import { LiteShell } from '@/components/lite/LiteShell'

export const dynamic = 'force-dynamic'

// 테마색은 메타 태그라 CSS 변수를 못 쓴다 — 배경 토큰(--color-background)과 같은 값
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0d0d0d',
}

export const metadata: Metadata = {
  title: '쿠키뮤직',
  description: 'AI로 만든 음악을 바로 듣고 링크로 나눠 보세요.',
}

export default async function LiteLayout({ children }: { children: React.ReactNode }) {
  const sb = await createClient()
  const { data: { user } } = await sb.auth.getUser()
  const likedIds = user ? await loadLikedIds(sb, user.id) : []
  return (
    <LiteShell signedIn={!!user} likedIds={likedIds}>
      {children}
    </LiteShell>
  )
}
