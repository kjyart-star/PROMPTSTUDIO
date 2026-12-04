'use client'

import { checkBirth } from '@/lib/legal/age'
import { LEGAL_LINKS, UNDER14_MESSAGE } from '@/lib/legal/consent'

export type BirthParts = { y: string; m: string; d: string }
export const EMPTY_BIRTH: BirthParts = { y: '', m: '', d: '' }

const pad = (n: string) => n.padStart(2, '0')

/** 연·월·일 select 값을 'YYYY-MM-DD' 로. 하나라도 비면 null. */
export function birthToIso(b: BirthParts): string | null {
  if (!b.y || !b.m || !b.d) return null
  return `${b.y}-${pad(b.m)}-${pad(b.d)}`
}

/** 화면 판정. 'empty' 는 아직 다 안 고른 상태 — 오류 문구를 보이지 않는다. */
export function birthState(b: BirthParts, now: Date = new Date()): 'empty' | 'invalid' | 'under14' | 'ok' {
  const iso = birthToIso(b)
  if (!iso) return 'empty'
  return checkBirth(iso, now).status
}

export function birthLabel(b: BirthParts): string {
  return `${b.y}년 ${Number(b.m)}월 ${Number(b.d)}일`
}

const selectCls =
  'w-full px-3 py-3 rounded-[8px] bg-[#0d0d0d] border border-[#333] text-white focus:outline-none focus:border-[var(--suite-primary)] focus:ring-1 focus:ring-[var(--suite-primary)]/40 transition-colors text-sm'

export function BirthDateFields({
  value,
  onChange,
}: {
  value: BirthParts
  onChange: (next: BirthParts) => void
}) {
  const thisYear = new Date().getFullYear()
  const years = Array.from({ length: thisYear - 1900 + 1 }, (_, i) => String(thisYear - i))
  const state = birthState(value)
  return (
    <div className="w-full">
      <span id="birth-label" className="block text-[11px] font-semibold text-[#a1a1a1] mb-1.5 ml-1 text-left">
        생년월일
      </span>
      <div role="group" aria-labelledby="birth-label" className="grid grid-cols-[1.4fr_1fr_1fr] gap-2">
        <select
          aria-label="태어난 해"
          required
          value={value.y}
          onChange={(e) => onChange({ ...value, y: e.target.value })}
          className={selectCls}
        >
          <option value="">연</option>
          {years.map((y) => <option key={y} value={y}>{y}년</option>)}
        </select>
        <select
          aria-label="태어난 달"
          required
          value={value.m}
          onChange={(e) => onChange({ ...value, m: e.target.value })}
          className={selectCls}
        >
          <option value="">월</option>
          {Array.from({ length: 12 }, (_, i) => String(i + 1)).map((m) => <option key={m} value={m}>{m}월</option>)}
        </select>
        <select
          aria-label="태어난 날"
          required
          value={value.d}
          onChange={(e) => onChange({ ...value, d: e.target.value })}
          className={selectCls}
        >
          <option value="">일</option>
          {Array.from({ length: 31 }, (_, i) => String(i + 1)).map((d) => <option key={d} value={d}>{d}일</option>)}
        </select>
      </div>
      {state === 'under14' ? (
        <p role="alert" className="mt-2 ml-1 text-xs text-[#fca5a5] text-left">{UNDER14_MESSAGE}</p>
      ) : state === 'invalid' ? (
        <p role="alert" className="mt-2 ml-1 text-xs text-[#fca5a5] text-left">생년월일을 다시 확인해 주세요.</p>
      ) : (
        <p className="mt-2 ml-1 text-[11px] text-[#8a8a8a] text-left">만 14세 이상만 가입할 수 있어요.</p>
      )}
    </div>
  )
}

const checkCls = 'mt-0.5 w-4 h-4 shrink-0 accent-[var(--suite-primary)] cursor-pointer'

export function ConsentFields({
  termsAgreed,
  onTerms,
  marketing,
  onMarketing,
  showMarketing = true,
}: {
  termsAgreed: boolean
  onTerms: (v: boolean) => void
  marketing: boolean
  onMarketing: (v: boolean) => void
  showMarketing?: boolean
}) {
  return (
    <div className="w-full space-y-3 text-left">
      <label className="flex items-start gap-2.5 text-xs text-[#dedede] cursor-pointer">
        <input
          type="checkbox"
          checked={termsAgreed}
          onChange={(e) => onTerms(e.target.checked)}
          className={checkCls}
        />
        <span>
          (필수) <a href={LEGAL_LINKS.terms} target="_blank" rel="noreferrer noopener" className="underline hover:text-white">이용약관</a>에 동의합니다
        </span>
      </label>
      {showMarketing && (
        <label className="flex items-start gap-2.5 text-xs text-[#dedede] cursor-pointer">
          <input
            type="checkbox"
            checked={marketing}
            onChange={(e) => onMarketing(e.target.checked)}
            className={checkCls}
          />
          <span>(선택) 새 기능·혜택 소식을 이메일로 받을게요</span>
        </label>
      )}
      <p className="text-[11px] leading-relaxed text-[#8a8a8a]">
        가입하면{' '}
        <a href={LEGAL_LINKS.privacy} target="_blank" rel="noreferrer noopener" className="underline hover:text-[#dedede]">개인정보처리방침</a>
        에 따라 서비스 제공에 필요한 정보를 처리해요.
      </p>
    </div>
  )
}

/** 이용약관 · 개인정보처리방침 · 환불정책 · 청소년보호정책. 작은 글씨 한 줄. */
export function LegalFooterLinks({ className = '' }: { className?: string }) {
  const items: [string, string][] = [
    ['이용약관', LEGAL_LINKS.terms],
    ['개인정보처리방침', LEGAL_LINKS.privacy],
    ['환불정책', LEGAL_LINKS.refund],
    ['청소년보호정책', LEGAL_LINKS.youth],
  ]
  return (
    <nav aria-label="약관 및 정책" className={`flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-[#8a8a8a] ${className}`}>
      {items.map(([label, href], i) => (
        <span key={label} className="flex items-center gap-1.5">
          {i > 0 && <span aria-hidden="true">·</span>}
          <a href={href} target="_blank" rel="noreferrer noopener" className="hover:text-[#dedede] transition-colors">{label}</a>
        </span>
      ))}
    </nav>
  )
}
