import type { Metadata } from 'next'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getSettings, isEventOpen } from '@/lib/monetization/settings'
import { formatEventEnd } from '@/lib/monetization/config'
import { WaitlistButton } from '@/components/monetization/WaitlistButton'

export const revalidate = 0
export const metadata: Metadata = { title: '멤버십·크리에이터 요금제 — 쿠키뮤직', description: '창작자 응원 멤버십과 크리에이터 요금제 안내. 지금은 오픈 기념 무료 이벤트 기간이에요.' }

const card = 'rounded-2xl border border-[#262626] bg-[#161616] p-6'

export default async function MembershipPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const s = await getSettings()
  const event = isEventOpen(s)
  const price = (v: number | null) => (v === null ? '준비 중' : `월 ${v.toLocaleString('ko-KR')}원`)
  const rate = s.settlement.revenueShareRate

  return (
    <main className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6 text-zinc-200">
      <header>
        <h1 className="text-2xl font-black text-white">멤버십 · 크리에이터 요금제</h1>
        <p className="text-sm text-zinc-400 mt-1">듣기는 계속 무료예요. 곡을 만든 사람에게 수익이 돌아가는 길을 준비하고 있어요.</p>
      </header>

      {event && (
        <div className="rounded-xl border border-primary/30 bg-primary/10 px-5 py-4" role="note">
          <p className="text-sm font-black text-primary">오픈 기념 무료 이벤트 · {formatEventEnd(s.eventEndsOn)}</p>
          <p className="text-xs text-zinc-300 mt-1 leading-relaxed">지금은 모든 기능이 무료예요. 곡 올리기, 크리에이터 수익 화면, 아래 상위 요금제 혜택까지 모두 열려 있어요. 이벤트가 끝나기 전에 미리 알려 드릴게요.</p>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-5">
        <section className={card} aria-labelledby="m-listener">
          <h2 id="m-listener" className="text-lg font-black text-white">창작자 응원 멤버십</h2>
          <p className="text-2xl font-black text-white mt-2">{event ? '이벤트 중 무료' : price(s.prices.listenerSupport)}</p>
          {event && <p className="text-[11px] text-zinc-500">정식 가격: {price(s.prices.listenerSupport)}</p>}
          <ul className="mt-4 space-y-2 text-xs leading-relaxed text-zinc-300 list-disc pl-5">
            <li>듣기, 차트, 플레이리스트는 멤버십이 없어도 계속 무료예요.</li>
            <li>멤버십 요금에서 결제 수수료와 부가세를 뺀 금액의 일부가 곡을 올린 창작자에게 돌아가요.</li>
            <li>누구에게 얼마가 가는지는 <b className="text-white">유효 재생 비율</b>로 정해요(아래 설명).</li>
          </ul>
          <div className="mt-5"><WaitlistButton kind="listener" loggedIn={!!user} label="열리면 알려 주세요" /></div>
        </section>

        <section className={card} aria-labelledby="m-creator">
          <h2 id="m-creator" className="text-lg font-black text-white">크리에이터 요금제</h2>
          <p className="text-2xl font-black text-white mt-2">{event ? '이벤트 중 모두 상위 혜택' : '무료 / 상위'}</p>
          {event && <p className="text-[11px] text-zinc-500">정식 가격: 무료 · 상위 {price(s.prices.creatorPlus)}</p>}
          <table className="w-full mt-4 text-xs">
            <thead><tr className="text-zinc-500 text-left"><th className="py-1.5 font-bold">혜택</th><th className="py-1.5 font-bold">무료</th><th className="py-1.5 font-bold">상위</th></tr></thead>
            <tbody className="text-zinc-300">
              <tr className="border-t border-[#262626]"><td className="py-2">곡 올리기·자동 심사</td><td>하루 5곡</td><td>오픈 때 공개</td></tr>
              <tr className="border-t border-[#262626]"><td className="py-2">유효 재생·청취자·비율 통계</td><td>기본</td><td>곡별 추이 포함(준비 중)</td></tr>
              <tr className="border-t border-[#262626]"><td className="py-2">신곡 홍보 자리(「홍보」 표시, 순위엔 영향 없음)</td><td>–</td><td>준비 중</td></tr>
            </tbody>
          </table>
          <p className="text-[11px] text-zinc-500 mt-2">이벤트 기간에는 무료 요금제도 상위 혜택을 같이 써요.</p>
          <div className="mt-5"><WaitlistButton kind="creator" loggedIn={!!user} label="열리면 알려 주세요" /></div>
        </section>
      </div>

      <section className={card} aria-labelledby="m-share">
        <h2 id="m-share" className="text-lg font-black text-white">수익은 이렇게 나눠요</h2>
        <ol className="mt-3 space-y-2 text-xs leading-relaxed text-zinc-300 list-decimal pl-5">
          <li>그달 멤버십 순매출(부가세·결제 수수료를 뺀 금액)에서 창작자 몫을 정해요. 창작자 몫 비율: <b className="text-white">{rate === null ? '비율은 오픈 때 공개' : `${Math.round(rate * 100)}%`}</b>.</li>
          <li>창작자 몫을 그달 <b className="text-white">전체 유효 재생</b> 중 내 곡의 비율대로 나눠요. 유효 재생은 곡 길이의 절반 이상(최소 30초)을 실제로 들은 재생이에요.</li>
          <li>내 곡 재생, 같은 곡 1시간 안 반복, 같은 기기의 여러 계정, 같은 사람·같은 곡 하루 10회 초과는 세지 않아요.</li>
          <li>받을 금액이 이월 기준에 못 미치면 다음 달로 넘어가요(기준 금액: {s.settlement.carryoverMinKrw === null ? '오픈 때 공개' : `${s.settlement.carryoverMinKrw.toLocaleString('ko-KR')}원`}). 개인 창작자는 지급할 때 원천징수 3.3%가 빠져요.</li>
        </ol>
        <p className="text-xs text-amber-400 font-bold mt-3">이벤트 기간에는 현금 정산이 없어요. 정산 시작일과 세부 기준은 오픈할 때 먼저 공개해요.</p>
        <p className="text-xs text-zinc-400 mt-3">
          <Link href="/guide" className="underline">업로드·정산 기준 전체 보기</Link> · <Link href="/studio?tab=earnings" className="underline">내 유효 재생 보기</Link> · <Link href="/studio?tab=upload" className="underline">내 곡 올리기</Link>
        </p>
      </section>
    </main>
  )
}
