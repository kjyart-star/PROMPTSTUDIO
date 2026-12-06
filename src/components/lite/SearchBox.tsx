'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Search as SearchIcon } from 'lucide-react'

export function SearchBox({ initial }: { initial: string }) {
  const router = useRouter()
  const [q, setQ] = useState(initial)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        router.push(`/m/search${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`)
      }}
      className="flex items-center gap-2 min-h-12 px-3 mb-5 rounded-[8px] bg-surface-container-low border border-outline-variant"
    >
      <SearchIcon className="w-5 h-5 text-on-surface-variant shrink-0" />
      <input
        value={q} onChange={(e) => setQ(e.target.value)} type="search" enterKeyHint="search"
        placeholder="곡, 앨범, 아티스트 검색"
        className="flex-1 min-w-0 bg-transparent text-[16px] text-on-surface outline-none placeholder:text-on-surface-variant"
        aria-label="검색어"
      />
    </form>
  )
}
