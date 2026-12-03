/**
 * 곡 상세·태그 페이지는 (public) 과 같은 화면 틀을 쓰되 `(public)/loading.tsx` 는 받지 않는다.
 * loading.tsx 가 있으면 본문 판정 전에 200 과 로딩 화면이 먼저 나가서, 없는·비공개 곡도
 * 화면만 404 이고 HTTP 상태는 200 이 된다(크롤러가 빈 주소를 색인). 여기서는 상태 코드가 먼저다.
 */
export { default } from '../(public)/layout'
