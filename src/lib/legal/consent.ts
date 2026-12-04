import { checkBirth } from './age'

/** 이용약관·개인정보 안내 기준일. 문서가 바뀌면 이 값을 올린다. */
export const TERMS_VERSION = '2026-12-04'

export const UNDER14_MESSAGE = '만 14세 미만은 가입할 수 없어요.'

export const LEGAL_LINKS = {
  terms: 'https://cookieplay.app/terms',
  privacy: 'https://cookieplay.app/privacy',
  refund: 'https://cookieplay.app/refund',
  youth: 'https://cookieplay.app/youth',
} as const

/** 서버가 받은 가입·보완 입력을 다시 검사한다. 통과하면 user_metadata 로 넣을 값을 돌려준다. */
export type LegalMetadata = {
  birth_date: string
  terms_version: string
  terms_agreed_at: string
  marketing_opt_in: boolean
}

export type LegalCheck =
  | { ok: true; metadata: LegalMetadata }
  | { ok: false; reason: 'under14' | 'invalid_birth' | 'terms_missing'; message: string }

export function checkLegalInput(
  input: { birthDate?: unknown; termsAgreed?: unknown; marketingOptIn?: unknown },
  now: Date = new Date()
): LegalCheck {
  const birth = checkBirth(input.birthDate, now)
  if (birth.status === 'invalid') {
    return { ok: false, reason: 'invalid_birth', message: '생년월일을 다시 확인해 주세요.' }
  }
  if (birth.status === 'under14') {
    return { ok: false, reason: 'under14', message: UNDER14_MESSAGE }
  }
  if (input.termsAgreed !== true) {
    return { ok: false, reason: 'terms_missing', message: '이용약관에 동의해 주세요.' }
  }
  return {
    ok: true,
    metadata: {
      birth_date: input.birthDate as string,
      terms_version: TERMS_VERSION,
      terms_agreed_at: now.toISOString(),
      marketing_opt_in: input.marketingOptIn === true,
    },
  }
}
