'use client'

import { Share2 } from 'lucide-react'
import { shareSite } from '@/lib/share/track'
import { useLite } from './LiteContext'

/** 소개 페이지 — 쿠키뮤직 자체를 친구에게 알리는 버튼(공유 시트 우선, 없으면 링크 복사) */
export function ShareSiteButton() {
  const { toast } = useLite()
  return (
    <button
      type="button"
      onClick={() => void shareSite(toast)}
      className="flex items-center justify-center gap-2 w-full min-h-12 rounded-[8px] bg-surface-container-high border border-outline-variant text-on-surface text-[15px] font-semibold hover:bg-surface-container-highest"
    >
      <Share2 className="w-4 h-4" />친구에게 쿠키뮤직 알려주기
    </button>
  )
}
