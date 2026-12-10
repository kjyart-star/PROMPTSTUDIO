import type { Metadata } from 'next'
import Link from 'next/link'
import { MONETIZATION } from '@/lib/monetization/config'

export const metadata: Metadata = { title: '업로드 기준 — 쿠키뮤직', description: '쿠키뮤직에 곡을 올릴 때의 자동 심사 기준, 신고·이의 제기, 유효 재생 규칙.' }

const card = 'rounded-2xl border border-[#262626] bg-[#161616] p-6'
const U = MONETIZATION.upload
const V = MONETIZATION.validPlay

export default function GuidePage() {
  return (
    <main className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-5 text-zinc-200">
      <header>
        <h1 className="text-2xl font-black text-white">업로드 기준</h1>
        <p className="text-sm text-zinc-400 mt-1">곡을 올리면 사람이 아니라 규칙으로 먼저 확인해요. 결과는 통과, 반려, 보류 세 가지예요.</p>
      </header>

      <section className={card}><h2 className="font-black text-white">1. 올릴 수 있는 곡</h2>
        <ul className="mt-2 text-xs leading-relaxed space-y-1.5 list-disc pl-5 text-zinc-300">
          <li>mp3 또는 wav, {Math.floor(U.maxBytes / 1024 / 1024)}MB 이하, {U.minSeconds}초 이상.</li>
          <li>소리가 거의 없거나 너무 작은 파일, 깨진 파일은 반려돼요. 곡 길이와 소리 크기는 서버가 파일에서 직접 다시 확인해요.</li>
          <li>이미 올라온 파일과 같은 파일은 올릴 수 없어요. 소리 지문으로 같은 곡 확인도 해서, 다른 사람이 올린 곡과 같은 소리면 올라가지 않아요. 내 곡의 다른 버전은 올릴 수 있고, 차트와 정산에서는 한 곡으로 봐요.</li>
          <li>반려된 파일은 이의 제기를 위해 30일 동안 따로 보관해요.</li>
          <li>하루에 최대 {U.dailyLimit}곡까지 올릴 수 있어요.</li>
          <li>쓴 AI 도구(최대 {U.maxAiTools}개)와 보컬·작사·작곡이 AI인지 사람인지 밝혀 주세요.</li>
          <li>상황 카테고리는 최대 2개, 커버 이미지는 기본 이미지 또는 내 곡의 커버만 쓸 수 있어요.</li>
        </ul></section>

      <section className={card}><h2 className="font-black text-white">2. 권리와 동의</h2>
        <ul className="mt-2 text-xs leading-relaxed space-y-1.5 list-disc pl-5 text-zinc-300">
          <li>올릴 때 두 가지에 동의해야 해요. (1) 이 곡을 올릴 권리가 나에게 있고, 사용한 AI 도구의 약관상 공개·상업 이용이 허용돼요. (2) 다른 사람의 저작물이나 목소리를 도용한 곡이 아니에요.</li>
          <li>실존 가수나 기존 곡 이름, 「커버」·「리메이크」 표기가 제목·설명에 있으면 곡이 공개되기 전에 운영팀이 확인해요(보류).</li>
          <li>만든 곡을 어디까지 쓸 수 있는지는 <Link href="/output-rights" className="underline">만든 곡의 권리와 이용</Link>에서 볼 수 있어요.</li>
          <li>동의와 달리 권리를 침해한 곡은 내려갈 수 있고, 그 곡의 정산은 보류돼요.</li>
          <li><b className="text-white">내 곡이 허락 없이 올라와 있다면</b> <Link href="/rights" className="underline">권리 침해 신고</Link>에서 알려 주세요. 접수되면 곡을 바로 내리고 올린 분께 알려요. 올린 분은 권리를 증명해 다시 공개를 요청할 수 있어요.</li>
        </ul></section>

      <section className={card}><h2 className="font-black text-white">3. 내용 기준</h2>
        <p className="mt-2 text-xs leading-relaxed text-zinc-300">제목·가사·설명·태그에 욕설, 특정 집단 비하, 성인용 내용, 전화번호·이메일·주민등록번호 같은 개인정보, 링크·연락처 광고가 있으면 반려돼요. 사유를 알려 드리니 고쳐서 다시 올리면 돼요. 같은 제목을 반복해서 올리는 것도 막아요.</p></section>

      <section className={card}><h2 className="font-black text-white">4. 신고와 이의 제기</h2>
        <ul className="mt-2 text-xs leading-relaxed space-y-1.5 list-disc pl-5 text-zinc-300">
          <li>공개된 곡은 로그인한 누구나 신고할 수 있어요. 서로 다른 사람의 신고가 {MONETIZATION.report.autoHideAt}건 쌓이면 곡이 자동으로 숨겨져요. 저작권·사칭 신고는 2건만 쌓여도 정산이 먼저 보류돼요. 가입한 지 얼마 안 됐거나 틀린 신고가 잦은 계정의 신고는 절반으로 세요.</li>
          <li>카테고리가 안 맞는다는 신고가 쌓이면 카테고리만 해제되고 곡은 그대로예요.</li>
          <li>반려되거나 숨겨진 곡은 이유를 적어 <b className="text-white">한 번</b> 이의 제기할 수 있고, 운영팀이 확인해요.</li>
        </ul></section>

      <section className={card}><h2 className="font-black text-white">규칙을 어기면</h2>
        <p className="mt-2 text-xs leading-relaxed text-zinc-300">안내 → 경고 → 올리기 7일 제한 → 30일 정지 → 계정 해지 순서로 적용돼요. 경고가 세 번 쌓이면 올리기가 7일 제한되고, 남의 권리를 침해한 곡이 세 번 확인되면 계정이 해지돼요. 내려간 곡은 지워지지 않고 비공개로 보관돼요.</p></section>

      <section className={card}><h2 className="font-black text-white">5. 유효 재생 (정산 기준)</h2>
        <ul className="mt-2 text-xs leading-relaxed space-y-1.5 list-disc pl-5 text-zinc-300">
          <li>곡 길이의 절반 이상, 최소 {V.minSeconds}초를 실제로 들어야 유효 재생이에요. 건너뛰거나 소리를 끈 구간은 세지 않아요.</li>
          <li>같은 사람이 같은 곡을 하루 {V.dailyCapPerListener}회까지, 같은 곡 바로 반복은 1시간에 한 번만 세요.</li>
          <li>유효 재생은 재생이 시작될 때 서버가 받은 기록과 함께 확인해요. 시간이 맞지 않는 확인, 여러 곡을 동시에 틀어 놓은 재생은 세지 않아요.</li>
          <li>내 곡을 내가 들은 재생, 같은 기기에서 여러 계정(30일 안 3개 이상)으로 들은 재생은 세지 않고 차트에서도 빠져요. 가족·학교·회사처럼 한 곳의 인터넷을 함께 써도 기기가 다르면 문제없어요.</li>
          <li>재생·좋아요를 사고팔거나 서로 들어 주기를 모집하는 행위는 금지예요.</li>
        </ul></section>

      <section className={card}><h2 className="font-black text-white">6. 수익과 정산</h2>
        <p className="mt-2 text-xs leading-relaxed text-zinc-300">지금은 오픈 기념 무료 이벤트 기간이라 현금 정산이 없어요. 정산이 열리면 기준과 시작일을 먼저 공개해요. 정산은 로그인한 회원이 들은 재생으로만 계산하고, 심사를 통과해 공개 중인 올리기 곡만 대상이에요. 재생 기록이 한쪽으로 크게 몰리면 그달 몫이 잠시 보류되고, 소명하면 확인해요. 정산 방식은 <Link href="/membership" className="underline">멤버십 안내</Link>에서 볼 수 있어요.</p></section>

      <p className="text-xs text-zinc-500">이 기준은 운영하면서 보완돼요. 바뀌면 이 페이지에 먼저 알려요.</p>
    </main>
  )
}
