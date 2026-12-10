/**
 * 공급사 접수 실패를 처리한다(생성·커버 공통). 서버 전용.
 *
 * 순서: 환불(2회 시도·결과 확인) → 곡 기록을 「실패」로 남기며 공급사 응답 요약 저장 → 원인별 응답.
 * 기록을 지우지 않는다 — 보관함의 「실패한 작업」에 남아 설정을 불러와 다시 시도할 수 있다.
 */
import { NextResponse } from 'next/server'
import { refundNote, settleRefund } from '@/lib/credits/refund'
import type { SunoCreateOutcome } from '@/lib/suno/channel'
import type { CreditAction } from '@/lib/credits/suite'

type Failed = Extract<SunoCreateOutcome, { ok: false }>

const STATUS: Record<Failed['failure'], number> = { config: 503, policy: 422, provider: 502 }

export async function handleIntakeFailure(p: {
  supabase: any
  userId: string
  historyId: string
  /** 기록에 이미 있던 form(덮어쓰지 않고 이어 붙인다) */
  form: Record<string, any>
  ledgerId: string
  action: CreditAction
  outcome: Failed
}): Promise<NextResponse> {
  const { outcome } = p
  const attempts = outcome.attempts.map((a) => ({
    channel: a.channel, status: a.status ?? null, reason: a.reason, raw: a.raw ?? '', skipped: !!a.skipped,
  }))
  const settled = await settleRefund({
    supabase: p.supabase, userId: p.userId, ledgerId: p.ledgerId, reason: 'suno 접수 실패',
    action: p.action, ref: p.historyId, detail: { failure: outcome.failure, attempts },
  })

  const at = new Date().toISOString()
  const form = {
    ...p.form,
    ...(p.ledgerId ? { ledger_id: p.ledgerId } : {}),
    fail: { at, kind: outcome.failure, attempts },
    ...(settled.refunded ? { refund: { ok: true, at } } : {}),
  }
  const { error } = await p.supabase.from('song_history')
    .update({ status: 'failed', form }).eq('id', p.historyId).eq('user_id', p.userId)
  if (error) console.error(`[suno] 실패 기록 저장 실패 history=${p.historyId} code=${error.code ?? '-'}`)

  return NextResponse.json(
    {
      error: `${outcome.message} ${refundNote(settled)}`,
      code: outcome.failure,
      refunded: settled.refunded,
      refundPending: settled.pending,
      recorded: true,
    },
    { status: STATUS[outcome.failure] },
  )
}
