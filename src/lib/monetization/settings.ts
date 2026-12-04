import { createClient as createAdminClient } from '@supabase/supabase-js'
import { MONETIZATION } from './config'

/** 관리자가 고치는 값 — 코드 기본값(config.ts) 위에 DB 값을 덮어 쓴다. null = 대표 결정 전. */
export type MonetizationSettings = {
  eventActive: boolean
  eventEndsOn: string | null
  prices: { listenerSupport: number | null; creatorPlus: number | null }
  settlement: { revenueShareRate: number | null; monthlyPoolKrw: number | null; carryoverMinKrw: number | null }
  settlementFilter: { loggedInOnly: boolean; excludeAdmin: boolean; uploadOnly: boolean }
}

export const defaultSettings = (): MonetizationSettings => ({
  eventActive: MONETIZATION.eventActive,
  eventEndsOn: MONETIZATION.eventEndsOn,
  prices: { ...MONETIZATION.prices },
  settlement: { ...MONETIZATION.settlement },
  settlementFilter: { ...MONETIZATION.settlementFilter },
})

const intOrNull = (v: unknown, max: number): number | null | undefined => {
  if (v === null || v === '') return null
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > max || !Number.isInteger(v)) return undefined
  return v
}

/** 관리자가 보낸 값을 검증해 정리한다. 잘못된 값은 error 로 돌려준다. */
export function mergeSettings(cur: MonetizationSettings, patch: unknown): { ok: true; value: MonetizationSettings } | { ok: false; error: string } {
  const p = (patch && typeof patch === 'object' ? patch : {}) as Record<string, any>
  const next: MonetizationSettings = JSON.parse(JSON.stringify(cur))
  if ('eventActive' in p) {
    if (typeof p.eventActive !== 'boolean') return { ok: false, error: '이벤트 켜짐 값이 올바르지 않아요.' }
    next.eventActive = p.eventActive
  }
  if ('eventEndsOn' in p) {
    if (p.eventEndsOn === null || p.eventEndsOn === '') next.eventEndsOn = null
    else if (typeof p.eventEndsOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.eventEndsOn) && !Number.isNaN(Date.parse(p.eventEndsOn))) next.eventEndsOn = p.eventEndsOn
    else return { ok: false, error: '이벤트 종료일은 YYYY-MM-DD 형식이어야 해요.' }
  }
  for (const k of ['listenerSupport', 'creatorPlus'] as const) {
    if (p.prices && k in p.prices) {
      const v = intOrNull(p.prices[k], 10_000_000)
      if (v === undefined) return { ok: false, error: '가격은 0 이상의 정수(원)여야 해요.' }
      next.prices[k] = v
    }
  }
  if (p.settlement && 'revenueShareRate' in p.settlement) {
    const v = p.settlement.revenueShareRate
    if (v === null || v === '') next.settlement.revenueShareRate = null
    else if (typeof v === 'number' && v >= 0 && v <= 1) next.settlement.revenueShareRate = v
    else return { ok: false, error: '배분율은 0~1 사이 값이어야 해요(예: 0.7).' }
  }
  for (const k of ['monthlyPoolKrw', 'carryoverMinKrw'] as const) {
    if (p.settlement && k in p.settlement) {
      const v = intOrNull(p.settlement[k], 100_000_000_000)
      if (v === undefined) return { ok: false, error: '금액은 0 이상의 정수(원)여야 해요.' }
      next.settlement[k] = v
    }
  }
  if (p.settlementFilter) {
    for (const k of ['loggedInOnly', 'excludeAdmin', 'uploadOnly'] as const) {
      if (k in p.settlementFilter) {
        if (typeof p.settlementFilter[k] !== 'boolean') return { ok: false, error: '정산 대상 필터 값이 올바르지 않아요.' }
        next.settlementFilter[k] = p.settlementFilter[k]
      }
    }
  }
  return { ok: true, value: next }
}

function adminDb() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!key || !process.env.NEXT_PUBLIC_SUPABASE_URL) return null
  return createAdminClient(process.env.NEXT_PUBLIC_SUPABASE_URL, key)
}

let cache: { at: number; v: MonetizationSettings } | null = null
export const resetSettingsCache = () => { cache = null }

/** 현재 설정(60초 캐시). 읽기에 실패하면 코드 기본값. */
export async function getSettings(): Promise<MonetizationSettings> {
  if (cache && Date.now() - cache.at < 60_000) return cache.v
  let v = defaultSettings()
  try {
    const db = adminDb()
    if (db) {
      const { data } = await db.from('monetization_settings').select('data').eq('id', 1).maybeSingle()
      const m = mergeSettings(v, data?.data ?? {})
      if (m.ok) v = m.value
    }
  } catch { /* 기본값 */ }
  cache = { at: Date.now(), v }
  return v
}

export async function saveSettings(next: MonetizationSettings, userId: string): Promise<boolean> {
  const db = adminDb()
  if (!db) return false
  const { error } = await db.from('monetization_settings').upsert({ id: 1, data: next, updated_by: userId, updated_at: new Date().toISOString() })
  resetSettingsCache()
  return !error
}

/** 이벤트가 지금 열려 있는가(종료일이 지났으면 닫힌 것으로 본다) */
export function isEventOpen(s: MonetizationSettings, now = new Date()): boolean {
  if (!s.eventActive) return false
  if (!s.eventEndsOn) return true
  return now.getTime() < Date.parse(`${s.eventEndsOn}T23:59:59+09:00`)
}
