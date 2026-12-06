import { createClient } from '@/lib/supabase/server'
import { fetchTracksByIds, loadLikedIds, withoutLyrics } from '@/lib/lite/data'
import { LibraryView } from '@/components/lite/LibraryView'

export const dynamic = 'force-dynamic'

export default async function LiteLibrary() {
  const sb = await createClient()
  const { data: { user } } = await sb.auth.getUser()
  const liked = user ? await fetchTracksByIds(sb, await loadLikedIds(sb, user.id), false).then((a) => a.map(withoutLyrics)) : []
  return <LibraryView signedIn={!!user} liked={liked} />
}
