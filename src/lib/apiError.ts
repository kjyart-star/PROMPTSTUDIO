import { NextResponse } from 'next/server'

/**
 * 서버 오류 응답 — 내부 메시지(DB·라이브러리 문구)는 응답에 싣지 않고 서버 로그에만 남긴다.
 * 화면에는 일반 한국어 문구만 간다.
 */
export const GENERIC_ERROR = '처리하지 못했어요. 잠시 뒤 다시 시도해 주세요.'

export function serverError(tag: string, err: unknown, message = GENERIC_ERROR, status = 500) {
  console.error(`[${tag}]`, err)
  return NextResponse.json({ error: message }, { status })
}
