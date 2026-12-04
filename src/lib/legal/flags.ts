/**
 * 생년월일 입력·만 14세 차단 스위치(대표 2026-12-04 「일단 배제」).
 *
 * 기본은 꺼짐이다. 켜려면 `NEXT_PUBLIC_LEGAL_BIRTHDATE_REQUIRED=true` 로 빌드한다 —
 * 화면과 서버가 같은 값을 보게 NEXT_PUBLIC 하나만 쓴다. 꺼져 있어도 이미 저장된 값과
 * 저장·잠금 코드는 그대로 남는다.
 */
export function birthdateRequired(): boolean {
  return process.env.NEXT_PUBLIC_LEGAL_BIRTHDATE_REQUIRED === 'true'
}
