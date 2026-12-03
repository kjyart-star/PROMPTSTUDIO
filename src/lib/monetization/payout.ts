/**
 * 지급 실행 자리 — 지금은 연결된 지급대행이 없다(PG 계약·통신판매업·법적 점검 전).
 * 정산 원장의 「지급 대기」 줄을 실제로 송금하는 단계는 여기 한 곳에서만 구현한다.
 * 계좌·주민번호 같은 정보는 이 서비스가 받지 않는다 — 지급대행사의 본인 확인 화면에서만 받는다.
 */
export type PayoutRequest = { ledgerId: number; creatorId: string; netKrw: number }
export type PayoutResult = { ok: false; reason: 'not-connected' } | { ok: true; externalId: string }
export interface PayoutProvider { name: string; pay(req: PayoutRequest): Promise<PayoutResult> }

export const noPayoutProvider: PayoutProvider = {
  name: 'none',
  async pay() { return { ok: false, reason: 'not-connected' } },
}
