/**
 * 만 나이 계산 — 한국 시간(KST, UTC+9) 기준.
 *
 * 가입 연령 제한(만 14세 미만 차단)에 쓴다. 클라이언트·서버가 같은 함수를 쓰므로
 * next/* 는 import 하지 않는다. 생일은 'YYYY-MM-DD' 문자열만 받는다.
 *
 * 2월 29일생은 평년에는 3월 1일에 한 살을 먹는 것으로 본다(민법 158조의 만 나이 계산과
 * 같은 결과: 2/28 에는 아직, 3/1 에는 지남).
 */

export const MIN_SIGNUP_AGE = 14

const KST_OFFSET_MS = 9 * 60 * 60 * 1000

export type KstDate = { y: number; m: number; d: number }

/** 지금 한국 시간으로 며칠인지. */
export function todayKst(now: Date): KstDate {
  const t = new Date(now.getTime() + KST_OFFSET_MS)
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }
}

/** 'YYYY-MM-DD' 를 실제 달력에 있는 날짜로만 받아들인다. 아니면 null. */
export function parseBirthIso(birthIso: unknown): KstDate | null {
  if (typeof birthIso !== 'string') return null
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthIso)
  if (!match) return null
  const y = Number(match[1])
  const m = Number(match[2])
  const d = Number(match[3])
  if (y < 1900 || m < 1 || m > 12 || d < 1) return null
  const probe = new Date(Date.UTC(y, m - 1, d))
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== m - 1 || probe.getUTCDate() !== d) {
    return null
  }
  return { y, m, d }
}

/**
 * 한국 시간 기준 만 나이. 잘못된 날짜·미래 날짜는 null.
 * 오늘이 생일이면 그 나이로 친다(오늘 14번째 생일 = 만 14세).
 */
export function calcAgeKst(birthIso: string, now: Date = new Date()): number | null {
  const birth = parseBirthIso(birthIso)
  if (!birth) return null
  const today = todayKst(now)
  const beforeBirthday = today.m < birth.m || (today.m === birth.m && today.d < birth.d)
  const age = today.y - birth.y - (beforeBirthday ? 1 : 0)
  if (age < 0) return null
  return age
}

/** 만 14세 미만이면 true. 잘못된 날짜는 false — 거부는 `checkBirth` 로 따로 한다. */
export function isUnder14(birthIso: string, now: Date = new Date()): boolean {
  const age = calcAgeKst(birthIso, now)
  return age !== null && age < MIN_SIGNUP_AGE
}

export type BirthCheck =
  | { status: 'ok'; age: number }
  | { status: 'under14'; age: number }
  | { status: 'invalid' }

/** 화면·서버 공용 판정. 비었거나 잘못됐거나 미래면 invalid. */
export function checkBirth(birthIso: unknown, now: Date = new Date()): BirthCheck {
  if (typeof birthIso !== 'string') return { status: 'invalid' }
  const age = calcAgeKst(birthIso, now)
  if (age === null) return { status: 'invalid' }
  return age < MIN_SIGNUP_AGE ? { status: 'under14', age } : { status: 'ok', age }
}
