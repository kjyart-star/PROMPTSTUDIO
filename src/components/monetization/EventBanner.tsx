'use client'

import { useEffect, useState } from 'react'
import { Gift } from 'lucide-react'
import { withBase } from '@/lib/basePath'
import { formatEventEnd } from '@/lib/monetization/config'

/** 「오픈 기념 무료 이벤트」 안내 — 이벤트가 열려 있을 때만 보인다(종료일·상태는 서버 설정값). */
export function EventBanner({ compact = false }: { compact?: boolean }) {
  const [st, setSt] = useState<{ eventOpen: boolean; eventEndsOn: string | null } | null>(null)
  useEffect(() => { fetch(withBase('/api/monetization/status')).then((r) => (r.ok ? r.json() : null)).then(setSt).catch(() => {}) }, [])
  if (!st?.eventOpen) return null
  return (
    <div className="rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 flex items-start gap-3" role="note">
      <Gift className="w-4 h-4 text-primary shrink-0 mt-0.5" />
      <div className="text-xs leading-relaxed text-zinc-200">
        <p className="font-black text-primary">오픈 기념 무료 이벤트 · {formatEventEnd(st.eventEndsOn)}</p>
        {!compact && <p className="mt-0.5 text-zinc-300">지금은 곡 올리기와 통계 화면이 모두 무료예요. 이벤트가 끝나기 전에 미리 알려 드릴게요.</p>}
      </div>
    </div>
  )
}
