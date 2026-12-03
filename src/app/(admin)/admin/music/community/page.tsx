import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { CommunityAdminClient } from '@/components/admin/CommunityAdminClient'

export const revalidate = 0

export default async function CommunityAdminPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: profileData } = await supabase.from('profiles').select('is_admin').eq('id', user.id).single()
  if (!profileData?.is_admin) redirect('/')
  return <CommunityAdminClient />
}
