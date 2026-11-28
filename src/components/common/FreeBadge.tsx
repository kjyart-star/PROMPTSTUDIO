/**
 * 「무료」 배지 — 크레딧이 나가지 않는 것에만 붙는 공용 표시(COOKIELAB `FreeBadge` 와 같은 모양·문구).
 * 글자로 말한다(색만으로 말하지 않는다). 유료에는 배지를 달지 않는다. 판정은 `src/lib/freeLabel.ts`.
 */
export function FreeBadge({ className = '' }: { className?: string }) {
  return (
    <span
      data-free-badge
      className={
        'inline-flex shrink-0 items-center rounded-sm border border-emerald-500/50 bg-emerald-500/15 px-1.5 text-[10px] leading-4 font-semibold whitespace-nowrap text-emerald-400 ' +
        className
      }
    >
      무료
    </span>
  )
}

/** 「일부 유료」 배지 — 무료 배지와 같은 크기·모양, 중립색(COOKIELAB `PartialPaidBadge` 와 같은 문구) */
export function PartialPaidBadge({ className = '' }: { className?: string }) {
  return (
    <span
      data-partial-paid-badge
      className={
        'inline-flex shrink-0 items-center rounded-sm border border-[#292929] bg-[#212121] px-1.5 text-[10px] leading-4 font-semibold whitespace-nowrap text-[#a1a1a1] ' +
        className
      }
    >
      일부 유료
    </span>
  )
}
