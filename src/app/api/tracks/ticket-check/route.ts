import { NextResponse } from 'next/server'
import { MONETIZATION } from '@/lib/monetization/config'
import { QUARANTINE_KEY_RE, UPLOAD_KEY_RE, verifyTicket, type TicketOp } from '@/lib/r2Ticket'

// CDN 워커가 올리기·비공개 읽기·격리 이동·관리자 삭제 전에 부르는 확인. 200=허용, 403=거절. 응답에 정보 없음.
// 표는 서버가 만든 것만 통과한다(HMAC). 허용 키 모양도 여기서 한 번 더 고정한다.
const OPS: TicketOp[] = ['put', 'get', 'move', 'delete']

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams
  const op = q.get('op') as TicketOp
  const key = q.get('key') ?? ''
  const to = q.get('to') ?? ''
  const len = Number(q.get('len') ?? '0')
  const deny = () => NextResponse.json({ ok: false }, { status: 403, headers: { 'Cache-Control': 'no-store' } })
  if (!OPS.includes(op) || key.includes('..')) return deny()
  const shapeOk =
    op === 'put' ? UPLOAD_KEY_RE.test(key) && Number.isFinite(len) && len > 0 && len <= MONETIZATION.upload.maxBytes
    : op === 'get' ? UPLOAD_KEY_RE.test(key) || QUARANTINE_KEY_RE.test(key)
    : op === 'move' ? UPLOAD_KEY_RE.test(key) && QUARANTINE_KEY_RE.test(to) && to === key.replace(/^uploads\//, 'quarantine/')
    : QUARANTINE_KEY_RE.test(key) // 삭제는 격리 파일만
  if (!shapeOk || !verifyTicket(op, key, q.get('t'), op === 'move' ? to : '')) return deny()
  return NextResponse.json({ ok: true }, { status: 200, headers: { 'Cache-Control': 'no-store' } })
}
