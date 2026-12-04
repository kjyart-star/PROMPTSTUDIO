/**
 * 수익화 설정값 — 한 곳에서만 정한다.
 * `null` 은 「대표 결정 전」이다. 화면은 null 이면 숫자를 보이지 않고 「준비 중」·「오픈 때 공개」로 안내한다.
 * 가격·배분율·이월 기준을 여기 숫자로 채우면 별도 코드 수정 없이 화면이 바뀐다(결제 연동은 별개).
 */
export const MONETIZATION = {
  /** 오픈 기념 무료 이벤트 — 켜져 있는 동안 올리기·수익 화면·상위 요금제 혜택이 전원 무료 */
  eventActive: true,
  /** 이벤트 종료일(YYYY-MM-DD). null 이면 「이벤트 기간 동안」으로만 표시 */
  eventEndsOn: null as string | null,

  /** 유효 재생 규칙 — 정산 기준용 집계 */
  validPlay: {
    minSeconds: 30,
    minRatio: 0.5, // 곡 길이의 절반 이상 (그리고 최소 30초)
    dailyCapPerListener: 10, // 같은 사람·같은 곡 하루 최대
    dayTimeZone: 'Asia/Seoul',
  },

  upload: {
    maxBytes: 50 * 1024 * 1024,
    minSeconds: 30,
    dailyLimit: 5, // 하루 올리기 수
    maxAiTools: 5,
    exts: ['mp3', 'wav'] as const,
  },

  report: {
    autoHideAt: 5, // 서로 다른 사람의 신고가 이만큼 쌓이면 올린 곡을 자동으로 숨김
  },

  /** 월 가격(원) — null 이면 「준비 중」 */
  prices: {
    listenerSupport: null as number | null,
    creatorPlus: null as number | null,
  },

  /** 정산 — 모두 대표 결정 전 */
  settlement: {
    revenueShareRate: null as number | null, // 멤버십 순매출 중 창작자 몫(0~1)
    monthlyPoolKrw: null as number | null, // 이번 달 정산 풀(원)
    carryoverMinKrw: null as number | null, // 이월 기준 금액(원)
  },

  /** 정산 대상 곡·청취자 필터(설계 문서 §4-3) — 관리자가 설정에서 바꿀 수 있다 */
  settlementFilter: {
    loggedInOnly: true, // 로그인한 계정의 재생만(비로그인 IP 청취자는 재생 수 표시에만)
    excludeAdmin: true, // 운영자(관리자) 계정 곡 제외
    uploadOnly: true, // 올리기 곡만(스튜디오에서 만든 곡은 대표 결정 전까지 제외)
  },
} as const

export type EventState = { active: boolean; endsOn: string | null }
export const eventState = (): EventState => ({ active: MONETIZATION.eventActive, endsOn: MONETIZATION.eventEndsOn })

/** 「2026-12-31」 → 「2026년 12월 31일」 */
export function formatEventEnd(endsOn: string | null): string {
  const m = endsOn ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(endsOn) : null
  return m ? `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일까지` : '이벤트 기간 동안'
}

/**
 * 신고·권리 통지·제재 규칙 값 — 설계 문서 §2-5~2-7. 한 곳에서만 정한다.
 * 법률 확인이 필요한 값(재개 예정일 등)은 표시해 두었고, 확인 뒤 여기 숫자만 바꾼다.
 */
export const MODERATION = {
  /** 신고 사유 → 종류. rights = 저작권·사칭·명예훼손(권리 관련), category = 카테고리 오용 */
  reasonKind: { copyright: 'rights', impersonation: 'rights', defamation: 'rights', abuse: 'content', adult: 'content', spam: 'content', category: 'category', other: 'content' } as Record<string, 'rights' | 'content' | 'category'>,
  /** 신고자 가중: 가입 N일 미만이거나 허위 신고 이력이 있으면 이 값 */
  reporter: { newAccountDays: 7, lowWeight: 0.5, falseHistoryLimit: 2 },
  /** 가중 신고 합이 이 값 이상이면 곡을 숨김(일반 사유 기준 서로 다른 5명) */
  hideAt: 5,
  /** 권리 관련 사유(저작권·사칭·명예훼손) 가중 합이 이 값 이상이면 정산만 먼저 보류 */
  rightsSettleHoldAt: 2,
  /** 「카테고리가 안 맞아요」 가중 합이 이 값 이상이면 카테고리만 자동 해제(곡은 그대로) */
  categoryClearAt: 3,
  /** 권리자 통지 → 올린 사람 재개 요구 → 이 일수 뒤 권리자의 소송 제기 통지가 없으면 자동 재개. ※ 저작권법 시행령 기간 원문 대조 필요(법률 문서 4절) */
  rightsRestoreAfterDays: 14,
  /** 반복 침해자: 권리 침해 확인이 이 횟수면 계정 해지 */
  repeatInfringerAt: 3,
  /** 제재 단계표(§2-6): 단계 → 기간(일). null = 기한 없음 */
  sanctionDays: { 0: 0, 1: 0, 2: 7, 3: 30, 4: null } as Record<number, number | null>,
  /** 경고 N회면 단계 2(올리기 7일 제한) */
  warningsToRestrict: 3,
} as const
