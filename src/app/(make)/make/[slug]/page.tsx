import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Music } from 'lucide-react'
import { MakeForm } from '@/components/make/MakeForm'
import { fetchSuitePrices } from '@/lib/credits/suite'
import { formatPriceCredits } from '@/lib/credits/format'
import { loadMakeSamples } from '@/lib/seo/makeSamples'
import { MAKE_PAGES, MAKE_SLUGS, faqJsonLd, faqsOf, getMakePage, makeUrl, studioHref } from '@/lib/seo/makePages'

/** 곡 샘플·단가가 시간이 지나며 바뀌므로 정적 페이지를 한 시간마다 다시 만든다(단가 요청은 60초 캐시) */
export const revalidate = 3600
export const dynamicParams = false

export function generateStaticParams() {
  return MAKE_SLUGS.map((slug) => ({ slug }))
}

interface PageProps { params: Promise<{ slug: string }> }

const OG_IMAGE = 'https://cookieplay.app/music/brand/cookiemusic-og.png'

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const p = getMakePage((await params).slug)
  if (!p) return { title: '쿠키뮤직', robots: { index: false } }
  const url = makeUrl(p.slug)
  return {
    title: p.metaTitle,
    description: p.metaDescription,
    alternates: { canonical: url },
    openGraph: { type: 'website', siteName: '쿠키뮤직', locale: 'ko_KR', title: p.metaTitle, description: p.metaDescription, url, images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: '쿠키뮤직' }] },
    twitter: { card: 'summary_large_image', title: p.metaTitle, description: p.metaDescription, images: [OG_IMAGE] },
  }
}

const h2 = 'text-[18px] font-bold text-on-surface'
const card = 'rounded-[10px] border border-outline-variant bg-surface-container-low'

export default async function MakePage({ params }: PageProps) {
  const p = getMakePage((await params).slug)
  if (!p) notFound()
  const [samples, prices] = await Promise.all([loadMakeSamples(p.sampleKeywords), fetchSuitePrices()])
  const price = prices[p.priceAction]
  const others = MAKE_PAGES.filter((o) => o.slug !== p.slug)
  const faqs = faqsOf(p)

  return (
    <main className="mx-auto w-full max-w-4xl space-y-10 px-4 py-8 sm:px-6 sm:py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(p)).replace(/</g, '\\u003c') }} />

      <section className="space-y-3">
        <h1 className="text-[28px] font-black leading-tight text-on-surface sm:text-[36px]">{p.h1}</h1>
        <p className="text-[15px] leading-relaxed text-on-surface-variant sm:text-[16px]">{p.lead}</p>
        <MakeForm slug={p.slug} inputLabel={p.inputLabel} placeholder={p.placeholder} examples={p.examples} />
      </section>

      {samples.length > 0 && (
        <section className="space-y-3">
          <h2 className={h2}>이런 곡이 올라와 있어요</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {samples.map((s) => (
              <li key={s.id}>
                <Link href={`/tracks/${s.id}`} className="group block">
                  <div className="aspect-square overflow-hidden rounded-lg border border-outline-variant bg-surface-container-lowest">
                    {s.image_url
                      ? <img src={s.image_url} alt="" loading="lazy" className="h-full w-full object-cover" />
                      : <div className="flex h-full items-center justify-center"><Music className="h-6 w-6 text-outline" /></div>}
                  </div>
                  <span className="mt-1.5 block truncate text-[13px] font-semibold text-on-surface group-hover:text-primary">{s.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <h2 className={h2}>만드는 방법</h2>
        <ol className="space-y-2">
          {p.steps.map((s, i) => (
            <li key={s} className={`${card} flex items-start gap-3 p-3.5`}>
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary text-[13px] font-bold text-on-primary">{i + 1}</span>
              <span className="text-[15px] leading-relaxed text-on-surface">{s}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-3">
        <h2 className={h2}>무료와 유료</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className={`${card} p-4`}>
            <h3 className="text-[14px] font-bold text-on-surface">크레딧이 들지 않아요</h3>
            <p className="mt-1.5 text-[14px] leading-relaxed text-on-surface-variant">곡 듣기, 차트 보기, 보관함 정리, 마스터링, 영상 화면.</p>
          </div>
          <div className={`${card} p-4`}>
            <h3 className="text-[14px] font-bold text-on-surface">크레딧이 들어요</h3>
            <p className="mt-1.5 text-[14px] leading-relaxed text-on-surface-variant">
              {p.priceWhat}
              {price != null ? <> — 한 번에 <b className="text-on-surface">{formatPriceCredits(price)} 크레딧</b></> : null}
              . 시작하기 전에 스튜디오 화면에서 한 번 더 확인해요.
            </p>
          </div>
        </div>
        <p className="text-[13px] text-outline">
          곡의 이용 범위와 조건은 <a href="https://cookieplay.app/terms" className="underline hover:text-on-surface">이용약관</a>에서 확인해 주세요.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className={h2}>자주 묻는 질문</h2>
        <div className="space-y-2">
          {faqs.map((f) => (
            <details key={f.q} className={`${card} group px-4`}>
              <summary className="flex min-h-12 cursor-pointer list-none items-center py-3 text-[15px] font-semibold text-on-surface">{f.q}</summary>
              <p className="pb-4 text-[14px] leading-relaxed text-on-surface-variant">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className={h2}>다른 용도로도 만들어 보세요</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {others.map((o) => (
            <li key={o.slug}>
              <Link href={`/make/${o.slug}`} className={`${card} block p-3.5 hover:border-primary`}>
                <span className="block text-[15px] font-semibold text-on-surface">{o.label}</span>
                <span className="mt-0.5 block text-[13px] text-on-surface-variant">{o.blurb}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className={`${card} flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center sm:justify-between`}>
        <p className="text-[16px] font-bold text-on-surface">지금 바로 만들어 볼까요?</p>
        <Link href={studioHref(p.slug)} className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-primary px-5 text-[15px] font-bold text-on-primary hover:bg-primary-fixed-dim sm:w-auto">스튜디오에서 시작하기</Link>
      </section>
    </main>
  )
}
