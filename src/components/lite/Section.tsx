import Link from 'next/link'
import { ChevronRight } from 'lucide-react'

export function Section({ title, href, children }: { title: string; href?: string; children: React.ReactNode }) {
  return (
    <section className="mb-8">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-[17px] font-bold text-on-surface">{title}</h2>
        {href && (
          <Link href={href} className="inline-flex items-center min-h-11 pl-3 text-[13px] text-on-surface-variant hover:text-on-surface">
            더보기<ChevronRight className="w-4 h-4" />
          </Link>
        )}
      </div>
      {children}
    </section>
  )
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-10 text-center text-[14px] text-on-surface-variant">{children}</p>
}
