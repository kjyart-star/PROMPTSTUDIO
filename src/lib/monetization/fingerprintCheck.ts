import { containedFraction, fingerprintOf, judgeFingerprint, matchFraction, queryKeys, sanitizeFp, sparseForStore, type Fp, type FpVerdict } from './fingerprint'
import { decodeWavMono } from './audioMeta'
import type { Reason } from './review'

type Db = { from: (t: string) => any; rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: any; error: any }> }

export type FpCheck = {
  /** 지문 표가 아직 없는 DB 이거나 검사를 못 한 경우 false — 업로드를 막지 않는다 */
  available: boolean
  verdict: FpVerdict | 'mismatch' | 'missing'
  songId?: string
  score?: number
  /** 서버가 파일에서 다시 계산해 신고 지문과 맞는지 확인했는가(wav 만) */
  verified: boolean
  reasons: Reason[]
  store: Fp | null
}

/** 신고 지문과 서버가 wav 에서 직접 계산한 지문의 포함 비율이 이 이상이어야 정상(재표본 오차 허용) */
const VERIFY_AT = 0.5

/**
 * 업로드 직후 음원 지문 검사(설계 문서 §2-1, 자체 지문):
 *  1) wav 는 서버가 PCM 으로 다시 계산해 신고 지문과 대조(위조 반려). mp3 는 서버에 디코더가 없어 대조하지 못한다(라이선스 확인된 디코더 도입 전).
 *  2) 후보 곡을 DB 에서 찾고 시간차 일치율로 판정: 다른 사람 곡과 같음 = 반려, 비슷함 = 보류, 내 곡과 같음 = 「다른 버전」.
 */
export async function checkFingerprint(db: Db, input: { claimed: unknown; ext: string; buf: Buffer; userId: string }): Promise<FpCheck> {
  const claimed = sanitizeFp(input.claimed)
  // 표가 있는지 가볍게 확인(없으면 아래 모든 검사를 건너뛴다 — 마이그레이션 적용 전에도 올리기는 된다)
  const probe = await db.rpc('fingerprint_candidates', { p_fp: [-1], p_limit: 1 })
  const available = !probe.error
  const base: FpCheck = { available, verdict: 'ok', verified: false, reasons: [], store: null }
  if (!claimed) {
    if (!available) return base
    return { ...base, verdict: 'missing', reasons: [{ code: 'fingerprint-missing', message: '소리 지문을 확인하지 못해 운영팀이 먼저 확인해요.' }] }
  }

  let verified = false
  if (input.ext === 'wav') {
    const pcm = decodeWavMono(input.buf)
    if (pcm) {
      const server = fingerprintOf(pcm.samples, pcm.sampleRate)
      if (containedFraction(claimed, server) < VERIFY_AT) {
        return { ...base, verdict: 'mismatch', reasons: [{ code: 'fingerprint-mismatch', message: '파일의 소리와 확인 정보가 맞지 않아요. 파일을 다시 선택해 올려 주세요.' }] }
      }
      verified = true
    }
  }
  const store = sparseForStore(claimed)
  if (!available) return { ...base, verified, store }

  const { data: cands } = await db.rpc('fingerprint_candidates', { p_fp: queryKeys(claimed), p_limit: 8 })
  const top = ((cands ?? []) as { song_id: string; user_id: string; overlap: number }[]).filter((c) => c.overlap >= 3).slice(0, 5)
  if (!top.length) return { ...base, verified, store }
  const { data: rows } = await db.from('song_fingerprints').select('song_id, user_id, fp, tm').in('song_id', top.map((c) => c.song_id))
  const scored = ((rows ?? []) as { song_id: string; user_id: string; fp: number[]; tm: number[] }[]).map((r) => ({ song_id: r.song_id, user_id: r.user_id, score: matchFraction({ h: r.fp, t: r.tm }, claimed) }))
  const j = judgeFingerprint(scored, input.userId)
  const reasons: Reason[] =
    j.verdict === 'duplicate' ? [{ code: 'duplicate-audio', message: '이미 올라와 있는 곡과 같은 소리예요. 내 곡의 다른 버전이라면 같은 계정으로 올려 주세요.' }]
    : j.verdict === 'similar' ? [{ code: 'similar-audio', message: '이미 올라온 다른 곡과 소리가 많이 비슷해서 운영팀이 확인해요.' }]
    : []
  return { ...base, verdict: j.verdict, songId: j.songId, score: j.score, verified, reasons, store }
}
