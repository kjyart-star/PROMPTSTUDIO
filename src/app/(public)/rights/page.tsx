import type { Metadata } from 'next'
import { RightsNoticeForm } from '@/components/rights/RightsNoticeForm'

export const metadata: Metadata = { title: '권리 침해 신고 — 쿠키뮤직', description: '내 곡이나 내 권리가 허락 없이 올라와 있다면 알려 주세요. 접수되면 곡을 바로 내려요.' }

export default function RightsPage() {
  return (
    <main className="w-full max-w-2xl mx-auto px-4 sm:px-6 py-8 space-y-5 text-zinc-200">
      <header>
        <h1 className="text-2xl font-black text-white">권리 침해 신고</h1>
        <p className="text-sm text-zinc-400 mt-1">내 곡이나 내 권리가 허락 없이 올라와 있다면 아래 양식으로 알려 주세요. 로그인하지 않아도 낼 수 있어요.</p>
      </header>
      <section className="rounded-2xl border border-[#262626] bg-[#161616] p-5 text-xs leading-relaxed text-zinc-300 space-y-1.5">
        <p className="font-black text-white text-sm">접수되면 이렇게 처리해요</p>
        <ol className="list-decimal pl-5 space-y-1">
          <li>접수 즉시 해당 곡을 비공개로 바꾸고, 그 곡의 정산을 멈춰요. 파일은 지우지 않고 보관해요.</li>
          <li>올린 분께 알리고, 권리가 있다면 소명을 내 재개를 요구할 수 있게 해요. 요구 내용은 신고하신 분께 전달돼요.</li>
          <li>재개 요구가 들어온 뒤 정해진 날까지 소송을 제기했다는 연락이 없으면 곡이 다시 공개돼요.</li>
          <li>침해가 확인되면 올린 분의 계정에 단계별 조치를 해요. 같은 일이 세 번 확인되면 계정이 해지돼요.</li>
        </ol>
      </section>
      <RightsNoticeForm />
    </main>
  )
}
