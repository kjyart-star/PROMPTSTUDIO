import Link from 'next/link'
import Form from 'next/form'
import { MessageSquare, Heart, Eye, Search, PenLine, Music, MessagesSquare, ChevronDown } from 'lucide-react'
import { CATEGORIES, SORTS, RULES, FIRST_TIME_FAQ, categoryLabel } from '@/lib/community/constants'
import { communityHref, timeAgo, fmt, type ListQuery } from '@/lib/community/format'
import type { PostItem, HotItem } from '@/lib/community/read'

/** 서버·클라이언트 어디서든 쓸 수 있는 순수 표시 부품(상태 없음). */

export function CategoryTabs({ query, counts }: { query: ListQuery; counts?: Record<string, number> }) {
  const cur = query.category || 'all'
  const items = [{ id: 'all', label: '전체' }, ...CATEGORIES.map((c) => ({ id: c.id, label: c.label }))]
  return (
    <nav aria-label="말머리" className="flex flex-wrap gap-x-5 gap-y-1 border-b border-outline-variant/15">
      {items.map((c) => (
        <Link
          key={c.id}
          href={communityHref({ ...query, category: c.id, page: 1 })}
          aria-current={cur === c.id ? 'page' : undefined}
          className={`-mb-px border-b-2 py-2.5 text-sm font-bold transition-colors ${cur === c.id ? 'border-primary text-on-surface' : 'border-transparent text-on-surface-variant hover:text-on-surface'}`}
        >
          {c.label}
          {counts && typeof counts[c.id] === 'number' && <span data-count className="ml-1.5 text-[11px] font-semibold text-on-surface-variant/60">{counts[c.id]}</span>}
        </Link>
      ))}
    </nav>
  )
}

export function SortAndSearch({ query }: { query: ListQuery }) {
  const cur = query.sort || 'new'
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Form action="/community" className="flex w-full min-w-0 items-center gap-2 sm:w-auto sm:max-w-xs sm:flex-1" role="search">
        {query.category && query.category !== 'all' && <input type="hidden" name="category" value={query.category} />}
        {query.sort && query.sort !== 'new' && <input type="hidden" name="sort" value={query.sort} />}
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">제목·내용 검색</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-on-surface-variant/60" />
          <input
            name="q"
            defaultValue={query.q ?? ''}
            minLength={2}
            maxLength={40}
            placeholder="제목·내용 검색 (2자 이상)"
            className="w-full rounded-lg border border-outline-variant/20 bg-surface-container-lowest py-2 pl-9 pr-3 text-xs text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary/60 focus:outline-none"
          />
        </label>
        <button type="submit" className="shrink-0 cursor-pointer rounded-lg border border-outline-variant/20 bg-surface-container-low px-3 py-2 text-xs font-bold text-on-surface hover:border-primary/40">검색</button>
      </Form>
      <details className="group relative ml-auto">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-lg px-2 py-2 text-xs font-bold text-on-surface-variant marker:content-none hover:text-on-surface">
          <span className="text-on-surface-variant/60">보기</span>
          <span className="text-on-surface">{SORTS.find((s) => s.id === cur)?.label ?? SORTS[0].label}</span>
          <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
        </summary>
        <nav aria-label="정렬" className="absolute right-0 z-10 mt-1 w-36 rounded-xl border border-outline-variant/20 bg-surface-container-high p-1 shadow-lg">
          {SORTS.map((s) => (
            <Link
              key={s.id}
              href={communityHref({ ...query, sort: s.id, page: 1 })}
              aria-current={cur === s.id ? 'page' : undefined}
              className={`block rounded-lg px-3 py-2 text-xs font-bold ${cur === s.id ? 'text-primary' : 'text-on-surface-variant hover:text-on-surface'}`}
            >
              {s.label}
            </Link>
          ))}
        </nav>
      </details>
    </div>
  )
}

function CategoryTag({ id }: { id: string }) {
  return (
    <span className={`inline-block shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold ${id === 'notice' ? 'bg-primary/15 text-primary' : 'bg-surface-container-high text-on-surface-variant'}`}>
      {categoryLabel(id)}
    </span>
  )
}

function Row({ p, pinned }: { p: PostItem; pinned?: boolean }) {
  return (
    <li className={`grid items-center gap-x-3 gap-y-1 border-b border-outline-variant/10 px-3 py-3 last:border-b-0 md:grid-cols-[112px_minmax(0,1fr)_120px_84px_48px_48px] ${pinned ? 'bg-primary/[0.04]' : ''}`}>
      <div className="flex items-center gap-2 md:block"><CategoryTag id={p.category} /></div>
      <div className="flex min-w-0 items-center gap-2.5">
        {p.song?.coverUrl && <img src={p.song.coverUrl} alt="" className="h-9 w-9 shrink-0 rounded-md object-cover" />}
        {!p.song?.coverUrl && p.category === 'promo' && <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-surface-container-high"><Music className="h-4 w-4 text-on-surface-variant/50" /></span>}
        <Link href={`/community/${p.id}`} className="min-w-0 truncate text-sm font-semibold text-on-surface hover:text-primary">{p.title}</Link>
        {p.commentCount > 0 && <span className="shrink-0 text-xs font-bold text-primary">[{p.commentCount}]</span>}
        {p.wantsFeedback && <span className="shrink-0 rounded-full border border-primary/40 px-2 py-0.5 text-[10px] font-bold text-primary">피드백 원해요</span>}
      </div>
      <div className="truncate text-xs text-on-surface-variant md:text-left">{p.author.name}</div>
      <div className="text-xs text-on-surface-variant/70">{timeAgo(p.createdAt)}</div>
      <div className="hidden text-xs text-on-surface-variant md:block md:text-right">{fmt(p.likeCount)}</div>
      <div className="hidden text-xs text-on-surface-variant md:block md:text-right">{fmt(p.viewCount)}</div>
      <div className="flex gap-3 text-[11px] text-on-surface-variant/70 md:hidden">
        <span className="inline-flex items-center gap-1"><Heart className="h-3 w-3" />{fmt(p.likeCount)}</span>
        <span className="inline-flex items-center gap-1"><Eye className="h-3 w-3" />{fmt(p.viewCount)}</span>
        <span className="inline-flex items-center gap-1"><MessageSquare className="h-3 w-3" />{fmt(p.commentCount)}</span>
      </div>
    </li>
  )
}

/** 목록 표 — 좁은 화면에서는 줄마다 카드처럼 쌓인다(가로 스크롤 없음). 공지는 맨 위에 고정. */
export function PostTable({ notices, posts }: { notices: PostItem[]; posts: PostItem[] }) {
  return (
    <div className="overflow-hidden rounded-xl border border-outline-variant/15 bg-surface-container-low">
      <div className="hidden grid-cols-[112px_minmax(0,1fr)_120px_84px_48px_48px] gap-x-3 border-b border-outline-variant/15 px-3 py-2 text-[11px] font-bold text-on-surface-variant/70 md:grid" aria-hidden="true">
        <span>말머리</span><span>제목</span><span>글쓴이</span><span>작성</span><span className="text-right">좋아요</span><span className="text-right">조회</span>
      </div>
      <ul>
        {notices.map((p) => <Row key={p.id} p={p} pinned />)}
        {posts.map((p) => <Row key={p.id} p={p} />)}
      </ul>
    </div>
  )
}

export function EmptyState({ filtered, writeHref }: { filtered: boolean; writeHref: string }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-outline-variant/25 px-6 py-14 text-center">
      <MessagesSquare className="h-8 w-8 text-on-surface-variant/40" />
      <p className="text-sm font-bold text-on-surface">{filtered ? '조건에 맞는 글이 없어요' : '아직 글이 없어요'}</p>
      <p className="text-xs text-on-surface-variant">{filtered ? '말머리나 검색어를 바꿔 보세요.' : '첫 글을 남겨서 이야기를 시작해 보세요.'}</p>
      <Link href={writeHref} className="mt-1 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-on-primary hover:brightness-110"><PenLine className="h-3.5 w-3.5" />{filtered ? '글쓰기' : '첫 글 쓰기'}</Link>
    </div>
  )
}

export function Pager({ query, page, hasNext }: { query: ListQuery; page: number; hasNext: boolean }) {
  if (page <= 1 && !hasNext) return null
  const cls = 'rounded-lg border border-outline-variant/20 bg-surface-container-low px-4 py-2 text-xs font-bold text-on-surface hover:border-primary/40'
  return (
    <nav aria-label="페이지" className="flex items-center justify-center gap-3">
      {page > 1 && <Link href={communityHref({ ...query, page: page - 1 })} className={cls}>이전</Link>}
      <span className="text-xs text-on-surface-variant">{page}쪽</span>
      {hasNext && <Link href={communityHref({ ...query, page: page + 1 })} className={cls}>다음</Link>}
    </nav>
  )
}

const card = 'rounded-xl border border-outline-variant/15 bg-surface-container-low p-4'

export function WriteButton({ href }: { href: string }) {
  return <Link href={href} className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-on-primary transition-all hover:brightness-110 active:scale-[0.98]"><PenLine className="h-4 w-4" />글쓰기</Link>
}

export function FirstTimeCard() {
  return (
    <section aria-label="처음 오셨나요" className={card}>
      <h2 className="mb-2 text-sm font-bold text-on-surface">처음 오셨나요</h2>
      <div className="space-y-1">
        {FIRST_TIME_FAQ.map((f) => (
          <details key={f.q} className="group rounded-lg px-1 py-1.5 text-xs">
            <summary className="cursor-pointer list-none font-semibold text-on-surface-variant marker:content-none group-open:text-on-surface">{f.q}</summary>
            <p className="mt-1.5 leading-relaxed text-on-surface-variant/80">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

export function HotCard({ items }: { items: HotItem[] }) {
  if (items.length === 0) return null
  return (
    <section aria-label="요즘 많이 본 글" className={card}>
      <h2 className="mb-2 text-sm font-bold text-on-surface">요즘 많이 본 글</h2>
      <ol className="space-y-1.5">
        {items.map((h, i) => (
          <li key={h.id} className="flex items-baseline gap-2 text-xs">
            <span className="w-4 shrink-0 font-black text-primary">{i + 1}</span>
            <Link href={`/community/${h.id}`} className="min-w-0 truncate font-semibold text-on-surface-variant hover:text-primary">{h.title}</Link>
            {h.commentCount > 0 && <span className="shrink-0 text-on-surface-variant/60">[{h.commentCount}]</span>}
          </li>
        ))}
      </ol>
    </section>
  )
}

export function RulesCard() {
  return (
    <section aria-label="함께 지키는 약속" className={card}>
      <h2 className="mb-2 text-sm font-bold text-on-surface">함께 지키는 약속</h2>
      <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-on-surface-variant">
        {RULES.map((r) => <li key={r}>{r}</li>)}
      </ul>
    </section>
  )
}

export function Sidebar({ writeHref, signedIn, hot }: { writeHref: string; signedIn: boolean; hot: HotItem[] }) {
  return (
    <aside className="space-y-4">
      <WriteButton href={writeHref} />
      {signedIn && <Link href="/community/me" className="block rounded-xl border border-outline-variant/20 bg-surface-container-low py-2.5 text-center text-xs font-bold text-on-surface hover:border-primary/40">내 활동</Link>}
      <FirstTimeCard />
      <HotCard items={hot} />
      <RulesCard />
    </aside>
  )
}
