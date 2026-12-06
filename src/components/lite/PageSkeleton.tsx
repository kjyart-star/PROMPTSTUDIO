/**
 * 서버에서 요청마다 그리는 페이지(검색·내 음악)용 — 메뉴를 누르는 즉시 보이는 자리표시 — 서버 응답을 기다리는 동안 화면이 멈춘 것처럼 보이지 않게 한다.
 * 레이아웃(헤더·탭바·플레이어)은 그대로 두고 본문 자리만 채운다. 곡이 없는 주소(notFound)가 있는 페이지에는 쓰지 않는다 — 먼저 200 이 나가 버려 404 상태가 사라진다. 색은 기존 표면 토큰만, 가로 스크롤 없음.
 */
function Row() {
  return (
    <div className="flex items-center gap-3 min-h-16 border-b border-outline-variant/60">
      <div className="w-9 shrink-0 h-4 rounded-[4px] bg-surface-container-high" />
      <div className="w-12 h-12 shrink-0 rounded-[6px] bg-surface-container-high" />
      <div className="flex-1 min-w-0 flex flex-col gap-2">
        <div className="h-3.5 w-3/5 rounded-[4px] bg-surface-container-high" />
        <div className="h-3 w-2/5 rounded-[4px] bg-surface-container" />
      </div>
    </div>
  )
}

export function PageSkeleton() {
  return (
    <div className="animate-pulse overflow-hidden" role="status" aria-label="불러오는 중">
      <div className="h-6 w-32 rounded-[4px] bg-surface-container-high mb-4" />
      <div className="flex gap-2 mb-4">
        <div className="h-11 w-16 rounded-[8px] bg-surface-container" />
        <div className="h-11 w-16 rounded-[8px] bg-surface-container" />
        <div className="h-11 w-16 rounded-[8px] bg-surface-container" />
      </div>
      {Array.from({ length: 8 }).map((_, i) => <Row key={i} />)}
    </div>
  )
}
