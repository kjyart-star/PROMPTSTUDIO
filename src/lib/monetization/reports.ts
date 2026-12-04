import { MODERATION } from './config'

export type ReportRow = { reporter: string; reason: string }
export type ReporterInfo = { createdAt: string | null; dismissedCount: number }

/** 신고자 가중 — 가입 7일 미만이거나 허위 신고 이력이 있으면 0.5, 아니면 1 */
export function reporterWeight(info: ReporterInfo | undefined, now = Date.now()): number {
  const { newAccountDays, lowWeight, falseHistoryLimit } = MODERATION.reporter
  if (!info) return lowWeight
  const age = info.createdAt ? (now - Date.parse(info.createdAt)) / 86400_000 : 0
  return age < newAccountDays || info.dismissedCount >= falseHistoryLimit ? lowWeight : 1
}

export type ReportVerdict = {
  total: number // 가중 합(전체)
  rights: number // 권리 관련 사유 가중 합
  category: number // 카테고리 사유 가중 합
  hide: boolean
  settleHold: boolean
  clearCategories: boolean
}

/** 신고 목록 → 조치 판정. 같은 신고자는 한 번만 센다(곡당 1건 제약과 같은 뜻). */
export function judgeReports(rows: ReportRow[], reporters: Map<string, ReporterInfo>, now = Date.now()): ReportVerdict {
  const seen = new Set<string>()
  let total = 0, rights = 0, category = 0
  for (const r of rows) {
    if (seen.has(r.reporter)) continue
    seen.add(r.reporter)
    const w = reporterWeight(reporters.get(r.reporter), now)
    const kind = MODERATION.reasonKind[r.reason] ?? 'content'
    total += w
    if (kind === 'rights') rights += w
    if (kind === 'category') category += w
  }
  return {
    total, rights, category,
    // 카테고리 신고는 곡을 숨기지 않는다 — 합계에서 뺀다
    hide: total - category >= MODERATION.hideAt,
    settleHold: rights >= MODERATION.rightsSettleHoldAt,
    clearCategories: category >= MODERATION.categoryClearAt,
  }
}
