import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: '만든 곡의 권리와 이용 — 쿠키뮤직', description: '쿠키뮤직에서 만든 곡을 어디까지 쓸 수 있는지, 지켜야 할 점과 알아둘 점.' }

/** 개정일. 내용이 바뀌면 이 값을 올리고, 바뀐 내용은 이 페이지와 서비스 공지로 먼저 알린다. */
const REVISED = '2026-12-10'

const card = 'rounded-2xl border border-[#262626] bg-[#161616] p-6'
const ul = 'mt-2 text-xs leading-relaxed space-y-1.5 list-disc pl-5 text-zinc-300'

export default function OutputRightsPage() {
  return (
    <main className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-5 text-zinc-200">
      <header>
        <h1 className="text-2xl font-black text-white">만든 곡의 권리와 이용</h1>
        <p className="text-sm text-zinc-400 mt-1">쿠키뮤직에서 만든 곡을 어디까지 쓸 수 있는지 정리했어요. 이용약관의 「결과물의 권리」를 음악에 맞게 풀어 쓴 내용이에요. 개정일 {REVISED}</p>
      </header>

      <section className={card}><h2 className="font-black text-white">제1조 곡의 이용</h2>
        <ul className={ul}>
          <li>결제한 크레딧으로 만든 곡은 개인 감상은 물론 상업적으로도 쓸 수 있어요. 음원 발매, 스트리밍 등록, 유튜브 등 영상의 수익화, 광고, 영상 배경음이 그 예예요.</li>
          <li>회사는 만든 곡의 소유를 주장하지 않아요. 입력한 가사와 설명에 대한 권리도 만든 분에게 있어요.</li>
          <li>이 범위는 곡을 만들 때 서비스에 표시한 조건과 관계 법령 안에서 적용돼요. 곡을 받아 간 뒤 서비스를 그만두거나 크레딧 기간이 끝나도, 이미 만든 곡의 이용 범위는 달라지지 않아요.</li>
        </ul></section>

      <section className={card}><h2 className="font-black text-white">제2조 회사에 주는 이용 허락</h2>
        <p className="mt-2 text-xs leading-relaxed text-zinc-300">차트, 검색, 추천처럼 서비스를 운영하고 알리려고, 만든 분이 <b className="text-white">공개한 곡에 한해</b> 회사가 곡을 재생하고 보여 주고 소개하는 것을 독점이 아닌 방식으로 허락해 주셔야 해요. 비공개 곡에는 적용되지 않고, 곡을 비공개로 바꾸거나 내리면 새로 쓰지 않아요.</p></section>

      <section className={card}><h2 className="font-black text-white">제3조 알아둘 점</h2>
        <ul className={ul}>
          <li>AI가 만든 부분에는 저작권이 생기지 않을 수 있어요. 회사는 만든 곡에 저작권이 성립하는지, 나만 쓸 수 있는지를 보증하지 않아요. 우리나라에서는 사람이 창작에 기여한 부분(직접 쓴 가사, 직접 부른 노래, 곡의 선택·배열 등)을 기준으로 저작권 등록 여부를 판단해요.</li>
          <li>비슷한 곡이 다른 이용자에게 만들어질 수 있어요. 회사는 곡이 독창적이라거나 남의 권리를 침해하지 않는다고 보증하지 않아요. 발매나 수익화 전에 쓰려는 곳(음원 유통사, 영상 플랫폼)의 규정을 확인해 주세요. 곡을 어디에 어떻게 쓰는지에 대한 책임은 쓰는 분에게 있어요.</li>
          <li>곡 생성에는 외부 음악 생성 서비스가 쓰여요. 그 서비스의 이용 조건이 바뀌면 이 페이지의 범위도 바뀔 수 있고, 바뀌면 적용 전에 이 페이지와 공지로 먼저 알려요.</li>
        </ul></section>

      <section className={card}><h2 className="font-black text-white">제4조 하면 안 되는 일</h2>
        <ul className={ul}>
          <li>실존 가수나 다른 사람의 곡·목소리를 따라 하도록 요청하거나, 그렇게 만든 곡을 그 사람이 만든 것처럼 내놓는 일.</li>
          <li>권리가 없는 음원이나 목소리를 올려서 곡을 만드는 일. 올린 음원이 들어간 결과물은 그 원래 음원의 권리가 허락하는 범위에서만 쓸 수 있어요.</li>
          <li>곡에 들어 있는 소리 표시(워터마크·지문)나 정보를 지우거나 바꾸는 일.</li>
          <li>이 규칙을 어긴 곡은 내려갈 수 있고 정산이 보류돼요. 자세한 단계는 <Link href="/guide" className="underline">업로드 기준</Link>을 보세요.</li>
        </ul></section>

      <section className={card}><h2 className="font-black text-white">자주 묻는 질문</h2>
        <div className="mt-2 text-xs leading-relaxed space-y-3 text-zinc-300">
          <div><p className="font-bold text-white">만든 곡을 상업적으로 써도 되나요?</p><p>결제한 크레딧으로 만든 곡이라면 네. 발매, 스트리밍, 유튜브 수익화, 광고, 영상 배경음으로 쓸 수 있어요. 다만 저작권이 인정되지 않을 수 있고, 유통사나 플랫폼이 AI 곡을 따로 제한할 수 있어요.</p></div>
          <div><p className="font-bold text-white">크레딧이 끝나면 만든 곡은 어떻게 되나요?</p><p>이미 만든 곡의 이용 범위는 그대로예요.</p></div>
        </div></section>

      <p className="text-xs text-zinc-500">개정일 {REVISED} · 이 내용은 운영하면서 보완돼요. 바뀌면 이 페이지에 먼저 알려요.</p>
    </main>
  )
}
