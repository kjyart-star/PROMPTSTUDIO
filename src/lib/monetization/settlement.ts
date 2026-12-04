/**
 * 월 정산 계산(모의 실행 포함) — 순수 함수. 돈은 움직이지 않고 원장 줄만 만든다.
 *  정산 풀(월 재원) × 창작자 몫 비율 = 창작자 풀 → 곡별 유효 재생 비율로 나눈다.
 *  이벤트 기간·풀 미정이면 금액 0, 비율만 기록한다.
 */
export const WITHHOLDING_RATE = 0.033 // 소득세 3% + 지방소득세 0.3% (사업소득 원천징수 안내값 — 계산 칸일 뿐 신고·납부 아님)

export type SettlementInput = {
  creator_id: string
  song_id: string
  valid_plays: number
  listeners: number
  max_day_plays: number
  active_days: number
  top_listener_plays: number
}
export type SettlementMode = 'ratio_only' | 'event_record' | 'mock_pay'
export type LedgerStatus = 'ratio_only' | 'event_record' | 'carryover' | 'payout_pending' | 'hold'

export type LedgerRow = {
  creator_id: string
  song_id: string | null
  kind: 'song' | 'creator'
  valid_plays: number
  ratio: number
  gross_krw: number
  carry_in_krw: number
  withholding_krw: number
  net_krw: number
  status: LedgerStatus
}
export type Anomaly = { code: 'daily-spike' | 'listener-concentration' | 'creator-dominant'; creator_id: string; song_id: string | null; detail: string }

export type SettlementParams = {
  eventOpen: boolean
  poolKrw: number | null
  rate: number | null
  carryMinKrw: number | null
  carryIn: Record<string, number> // 창작자별 지난달에서 넘어온 이월 금액
}

export function settlementMode(p: Pick<SettlementParams, 'eventOpen' | 'poolKrw' | 'rate'>): SettlementMode {
  if (p.eventOpen) return 'event_record'
  if (p.poolKrw === null || p.rate === null) return 'ratio_only'
  return 'mock_pay'
}

export function computeSettlement(inputs: SettlementInput[], p: SettlementParams): { mode: SettlementMode; total: number; rows: LedgerRow[]; anomalies: Anomaly[] } {
  const mode = settlementMode(p)
  const total = inputs.reduce((a, r) => a + r.valid_plays, 0)
  const creatorPool = mode === 'mock_pay' ? Math.floor((p.poolKrw as number) * (p.rate as number)) : 0
  const rows: LedgerRow[] = []
  const byCreator = new Map<string, { plays: number; gross: number }>()

  for (const r of [...inputs].sort((a, b) => b.valid_plays - a.valid_plays)) {
    const ratio = total > 0 ? r.valid_plays / total : 0
    const gross = mode === 'mock_pay' && total > 0 ? Math.floor((creatorPool * r.valid_plays) / total) : 0
    rows.push({ creator_id: r.creator_id, song_id: r.song_id, kind: 'song', valid_plays: r.valid_plays, ratio, gross_krw: gross, carry_in_krw: 0, withholding_krw: 0, net_krw: 0, status: mode === 'mock_pay' ? 'payout_pending' : mode })
    const c = byCreator.get(r.creator_id) ?? { plays: 0, gross: 0 }
    c.plays += r.valid_plays
    c.gross += gross
    byCreator.set(r.creator_id, c)
  }

  const creatorRows: LedgerRow[] = []
  for (const [creator, c] of byCreator) {
    const ratio = total > 0 ? c.plays / total : 0
    if (mode !== 'mock_pay') {
      creatorRows.push({ creator_id: creator, song_id: null, kind: 'creator', valid_plays: c.plays, ratio, gross_krw: 0, carry_in_krw: 0, withholding_krw: 0, net_krw: 0, status: mode })
      continue
    }
    const carryIn = p.carryIn[creator] ?? 0
    const sum = c.gross + carryIn
    if (p.carryMinKrw !== null && sum < p.carryMinKrw) {
      creatorRows.push({ creator_id: creator, song_id: null, kind: 'creator', valid_plays: c.plays, ratio, gross_krw: c.gross, carry_in_krw: carryIn, withholding_krw: 0, net_krw: 0, status: 'carryover' })
    } else {
      const wh = Math.floor(sum * WITHHOLDING_RATE)
      creatorRows.push({ creator_id: creator, song_id: null, kind: 'creator', valid_plays: c.plays, ratio, gross_krw: c.gross, carry_in_krw: carryIn, withholding_krw: wh, net_krw: sum - wh, status: 'payout_pending' })
    }
  }

  return { mode, total, rows: [...creatorRows, ...rows], anomalies: findAnomalies(inputs, total) }
}

export function findAnomalies(inputs: SettlementInput[], total: number): Anomaly[] {
  const out: Anomaly[] = []
  const perCreator = new Map<string, number>()
  for (const r of inputs) {
    perCreator.set(r.creator_id, (perCreator.get(r.creator_id) ?? 0) + r.valid_plays)
    if (r.active_days >= 2 && r.max_day_plays >= 50) {
      const others = (r.valid_plays - r.max_day_plays) / (r.active_days - 1)
      if (r.max_day_plays > 5 * Math.max(others, 1)) {
        out.push({ code: 'daily-spike', creator_id: r.creator_id, song_id: r.song_id, detail: `하루 최대 ${r.max_day_plays}회, 다른 날 평균 ${others.toFixed(1)}회` })
      }
    }
    if (r.valid_plays >= 20 && r.top_listener_plays / r.valid_plays >= 0.5) {
      out.push({ code: 'listener-concentration', creator_id: r.creator_id, song_id: r.song_id, detail: `한 청취자가 ${Math.round((r.top_listener_plays / r.valid_plays) * 100)}% (${r.top_listener_plays}/${r.valid_plays}회)` })
    }
  }
  if (total >= 100) {
    for (const [creator, plays] of perCreator) {
      if (plays / total > 0.5 && perCreator.size > 1) out.push({ code: 'creator-dominant', creator_id: creator, song_id: null, detail: `전체 유효 재생의 ${Math.round((plays / total) * 100)}%` })
    }
  }
  return out
}
