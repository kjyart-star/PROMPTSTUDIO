import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import BasePathFetch from "@/components/common/BasePathFetch";
import AuthCodeCatcher from "@/components/common/AuthCodeCatcher";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// 쿠키플레이(https://cookieplay.app)의 음악 서비스. 공유 카드에 뜨는 값이 여기서 나온다.
const DESCRIPTION =
  "AI로 만든 음원을 듣고, 차트에서 순위를 보고, 내 채널에 올립니다. 쿠키플레이의 음악 서비스입니다."

const OG_IMAGE = "https://cookieplay.app/music/brand/cookiemusic-og.png";

export const metadata: Metadata = {
  // 정식 주소는 https://cookieplay.app/music — 배포 원본(music.cookieplay.app)으로 열려도 canonical·og:url 은 정식 주소를 가리킨다.
  metadataBase: new URL("https://cookieplay.app/music/"),
  alternates: { canonical: "./" },
  title: "쿠키뮤직 — AI 음원 차트",
  description: DESCRIPTION,
  applicationName: "쿠키뮤직",
  openGraph: {
    type: "website",
    url: "./",
    siteName: "쿠키뮤직",
    locale: "ko_KR",
    title: "쿠키뮤직 — AI 음원 차트",
    description: DESCRIPTION,
    images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: "쿠키뮤직" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "쿠키뮤직 — AI 음원 차트",
    description: DESCRIPTION,
    images: [OG_IMAGE],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <BasePathFetch />
        {/* 잘못 떨어진 ?code= 를 세션으로 바꾸는 구글 로그인 안전망 */}
        <AuthCodeCatcher />
        {children}
      </body>
    </html>
  );
}
