import { createClient } from '@/lib/supabase/server'
import { Empty } from '@/components/lite/Section'

export const dynamic = 'force-dynamic'

export default async function LiteNotices() {
  const sb = await createClient()
  const { data } = await sb.from('announcements').select('id, title, content, created_at').order('created_at', { ascending: false }).limit(50)
  return (
    <>
      <h1 className="text-[22px] font-extrabold text-on-surface mb-4">공지</h1>
      {!data?.length && <Empty>등록된 공지가 없어요</Empty>}
      <ul className="flex flex-col gap-3">
        {(data || []).map((n: any) => (
          <li key={n.id} className="p-4 rounded-[8px] bg-surface-container-low border border-outline-variant">
            <p className="text-[15px] font-bold text-on-surface">{n.title}</p>
            <p className="mt-1 text-[12px] text-on-surface-variant">{new Date(n.created_at).toLocaleDateString('ko-KR')}</p>
            <p className="mt-2 text-[14px] text-on-surface whitespace-pre-line">{n.content}</p>
          </li>
        ))}
      </ul>
    </>
  )
}
