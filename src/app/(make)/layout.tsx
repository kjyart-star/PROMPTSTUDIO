import Link from 'next/link'
import type { Viewport } from 'next'

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0d0d0d' }

/** 용도별 소개 페이지의 틀 — 쿠키를 읽지 않아서 페이지가 정적으로 만들어지고 캐시된다. */
export default function MakeLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-on-surface" style={{ colorScheme: 'dark' }}>
      <header className="border-b border-outline-variant">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="text-[15px] font-black text-on-surface">쿠키뮤직</Link>
          <nav className="flex items-center gap-1 text-[13px]">
            <Link href="/charts" className="inline-flex min-h-11 items-center px-3 text-on-surface-variant hover:text-on-surface">차트</Link>
            <Link href="/studio" className="inline-flex min-h-11 items-center px-3 text-on-surface-variant hover:text-on-surface">스튜디오</Link>
          </nav>
        </div>
      </header>
      {children}
    </div>
  )
}
