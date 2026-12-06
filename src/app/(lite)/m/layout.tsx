import type { Metadata, Viewport } from 'next'
import { LiteShell } from '@/components/lite/LiteShell'

// 테마색은 메타 태그라 CSS 변수를 못 쓴다 — 배경 토큰(--color-background)과 같은 값
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0d0d0d',
}

const OG_IMAGE = 'https://cookieplay.app/music/brand/cookiemusic-og.png'

export const metadata: Metadata = {
  title: '쿠키뮤직',
  description: 'AI로 만든 음악을 바로 듣고 링크로 나눠 보세요.',
  openGraph: {
    type: 'website',
    siteName: '쿠키뮤직',
    locale: 'ko_KR',
    title: '쿠키뮤직 — AI 음원 차트',
    description: 'AI로 만든 음악을 바로 듣고 링크로 나눠 보세요.',
    images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: '쿠키뮤직' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: '쿠키뮤직 — AI 음원 차트',
    description: 'AI로 만든 음악을 바로 듣고 링크로 나눠 보세요.',
    images: [OG_IMAGE],
  },
}

/** 쿠키를 읽지 않는다 — 읽는 순간 하위 모든 페이지가 요청마다 서버에서 다시 그려진다. 로그인 여부·좋아요는 LiteProvider 가 클라이언트에서 받는다. */
export default function LiteLayout({ children }: { children: React.ReactNode }) {
  return <LiteShell>{children}</LiteShell>
}
