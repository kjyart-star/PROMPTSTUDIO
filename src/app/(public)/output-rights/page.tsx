import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: '만든 곡의 권리와 이용 — 쿠키뮤직', description: '쿠키뮤직에서 만든 곡의 권리와 이용 범위, 지켜야 할 점과 알아둘 점.' }

/** 개정일. 내용이 바뀌면 이 값을 올리고, 바뀐 내용은 이 페이지와 서비스 공지로 먼저 알린다. */
const REVISED = '2026-12-10'

/** 곡 생성에 쓰는 원천 서비스의 이용약관. 권리·이용 범위는 이 약관을 따른다(대표 결정 2026-12-10). */
const SOURCE_TERMS_URL = 'https://suno.com/terms'

const card = 'rounded-2xl border border-[#262626] bg-[#161616] p-6'
const ul = 'mt-2 text-xs leading-relaxed space-y-1.5 list-disc pl-5 text-zinc-300'
const a = 'underline text-white'

export default function OutputRightsPage() {
  return (
    <main className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-5 text-zinc-200">
      <header>
        <h1 className="text-2xl font-black text-white">만든 곡의 권리와 이용</h1>
        <p className="text-sm text-zinc-400 mt-1">쿠키뮤직에서 만든 곡의 권리와 이용 범위를 정리했어요. 개정일 {REVISED}</p>
      </header>

      <section className={card}><h2 className="font-black text-white">제1조 회사가 하는 일</h2>
        <ul className={ul}>
          <li>쿠키뮤직의 곡 만들기는 외부 음악 생성 서비스인 Suno를 연결해 제공하는 기능이에요.</li>
          <li>회사는 <b className="text-white">곡을 누가 언제 만들었는지</b>(만든 사람, 만든 날짜, 곡 고유번호)만 기록하고 보여 드려요. 곡 상세 화면과 내려받은 파일 정보에서 볼 수 있어요.</li>
          <li>회사는 만든 곡의 소유를 주장하지 않아요. 만든 곡의 권리와 이용 범위는 <a href={SOURCE_TERMS_URL} target="_blank" rel="noopener noreferrer" className={a}>Suno 이용약관</a>과 관계 법령을 따라요. 그 약관이 바뀌면 바뀐 내용이 적용돼요.</li>
        </ul></section>

      <section className={card}><h2 className="font-black text-white">제2조 회사에 주는 이용 허락</h2>
        <p className="mt-2 text-xs leading-relaxed text-zinc-300">차트, 검색, 추천처럼 서비스를 운영하고 알리려고, 만든 분이 <b className="text-white">공개한 곡에 한해</b> 회사가 곡을 재생하고 보여 주고 소개하는 것을 독점이 아닌 방식으로 허락해 주셔야 해요. 비공개 곡에는 적용되지 않고, 곡을 비공개로 바꾸거나 내리면 새로 쓰지 않아요.</p></section>

      <section className={card}><h2 className="font-black text-white">제3조 활용하실 때 알아 두실 점</h2>
        <ul className={ul}>
          <li>AI로 만든 곡은 저작권이 인정되는지, 다른 곡과 얼마나 비슷한지, 발매·수익화·광고 같은 용도에 쓸 수 있는지를 미리 판단하기 어려워요. 그래서 이런 부분은 회사가 약속해 드리기 어려운 점 너그러이 양해 부탁드려요.</li>
          <li>곡을 활용하시기 전에 Suno 이용약관과 사용하시려는 곳(음원 유통사, 영상 플랫폼)의 규정을 한 번 확인해 주세요. 곡을 활용하며 생긴 일은 활용하신 분께서 맡아 주셔야 해요. 다만 회사의 고의나 중대한 과실로 생긴 손해는 회사가 책임져요.</li>
        </ul></section>

      <section className={card}><h2 className="font-black text-white">제4조 하면 안 되는 일</h2>
        <ul className={ul}>
          <li>실존 가수나 다른 사람의 곡·목소리를 따라 하도록 요청하거나, 그렇게 만든 곡을 그 사람이 만든 것처럼 내놓는 일.</li>
          <li>권리가 없는 음원이나 목소리를 올려서 곡을 만드는 일.</li>
          <li>곡에 들어 있는 소리 표시(워터마크·지문)나 정보를 지우거나 바꾸는 일.</li>
          <li>이 밖에 Suno 이용약관이 금지하는 일.</li>
          <li>이 규칙을 어긴 곡은 내려갈 수 있고 정산이 보류돼요. 자세한 단계는 <Link href="/guide" className="underline">업로드 기준</Link>을 보세요.</li>
        </ul></section>

      <section className={card}><h2 className="font-black text-white">자주 묻는 질문</h2>
        <div className="mt-2 text-xs leading-relaxed space-y-3 text-zinc-300">
          <div><p className="font-bold text-white">만든 곡을 상업적으로 써도 되나요?</p><p><a href={SOURCE_TERMS_URL} target="_blank" rel="noopener noreferrer" className={a}>Suno 이용약관</a>이 허락하는 범위에서 쓸 수 있어요. 발매나 수익화 전에 그 약관과 사용하시려는 곳의 규정을 한 번 확인해 주세요.</p></div>
        </div></section>

      <p className="text-xs text-zinc-500">개정일 {REVISED} · 바뀌면 이 페이지와 공지로 먼저 알려요.</p>
    </main>
  )
}
