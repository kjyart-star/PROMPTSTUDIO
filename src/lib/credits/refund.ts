/**
 * 환불을 **끝까지 확인하는** 얇은 층. 서버 전용.
 *
 * 2026-12-04 사고: 공급사 접수가 실패했는데 환불이 토큰 부재로 조용히 실패해 크레딧만 빠졌다.
 * 그래서 ① 환불 결과를 반드시 읽고 ② 한 번 더 시도하고 ③ 그래도 안 되면 `refund_pending` 에
 * 남겨 자동으로 다시 시도하며 ④ 사용자에게는 사실대로 말한다.
 */
import { refundCredits } from '@/lib/credits/suite'

export interface SettleParams {
  supabase: any
  userId: string
  ledgerId: string
  reason: string
  action: string
  ref?: string
  detail?: unknown
}

export interface SettleResult {
  /** 크레딧이 실제로 돌아갔다(또는 돌려줄 차감이 없었다). */
  refunded: boolean
  /** 돌려주지 못해 환불 대기로 남겼다(자동 재시도 대상). */
  pending: boolean
}

/** 환불 안내 문구 — 결과에 맞춰 사실대로. */
export function refundNote(r: SettleResult): string {
  if (r.refunded) return '크레딧은 돌려드렸어요.'
  return '크레딧을 돌려드리지 못했어요. 자동으로 다시 시도하고 있어요.'
}

/** 차감 원장이 없으면(단가 0) 돌려줄 것도 없다. 있으면 최대 2번 시도하고 결과를 돌려준다. */
export async function settleRefund(p: SettleParams): Promise<SettleResult> {
  if (!p.ledgerId) return { refunded: true, pending: false }
  let res = await refundCredits(p.ledgerId, p.reason)
  if (!res.ok) res = await refundCredits(p.ledgerId, p.reason)
  if (res.ok) return { refunded: true, pending: false }

  console.error(`[refund-pending] 환불 실패 action=${p.action} ledger=${p.ledgerId} reason=${p.reason}`)
  try {
    const { error } = await p.supabase.from('refund_pending').upsert(
      {
        user_id: p.userId, ledger_id: p.ledgerId, action: p.action, ref: p.ref ?? null,
        reason: p.reason, detail: p.detail ?? null, last_error: 'refund call failed', resolved_at: null,
      },
      { onConflict: 'ledger_id', ignoreDuplicates: true },
    )
    if (error) console.error(`[refund-pending] 기록 실패 ledger=${p.ledgerId} code=${error.code ?? '-'}`)
  } catch (e) {
    console.error(`[refund-pending] 기록 예외 ledger=${p.ledgerId}`, e)
  }
  return { refunded: false, pending: true }
}

/** 이 사용자의 열린 환불 대기를 다시 시도한다(목록을 열 때 불린다). 한 번에 3건까지. */
export async function retryPendingRefunds(supabase: any, userId: string): Promise<number> {
  let done = 0
  try {
    const { data } = await supabase.from('refund_pending')
      .select('id,ledger_id,reason,attempts').eq('user_id', userId).is('resolved_at', null)
      .order('created_at', { ascending: true }).limit(3)
    for (const row of data ?? []) {
      const res = await refundCredits(row.ledger_id, row.reason)
      await supabase.from('refund_pending').update(
        res.ok
          ? { resolved_at: new Date().toISOString(), attempts: row.attempts + 1, last_error: null }
          : { attempts: row.attempts + 1, last_error: 'refund call failed' },
      ).eq('id', row.id).eq('user_id', userId)
      if (res.ok) done += 1
    }
  } catch (e) {
    console.error('[refund-pending] 재시도 예외', e)
  }
  return done
}
