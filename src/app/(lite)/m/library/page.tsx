import { createClient } from '@/lib/supabase/server'
import { fetchTracksByIds, loadLikedIds } from '@/lib/lite/data'
import { LibraryView } from '@/components/lite/LibraryView'

export const dynamic = 'force-dynamic'

export default async function LiteLibrary() {
  const sb = await createClient()
  const { data: { user } } = await sb.auth.getUser()
  const liked = user ? await fetchTracksByIds(sb, await loadLikedIds(sb, user.id), false) : []
  return <LibraryView signedIn={!!user} liked={liked} />
}
