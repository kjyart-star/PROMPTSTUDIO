'use client'

import { useState, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { AlertCircle, Check, ArrowRight, MailCheck } from 'lucide-react'
import Image from 'next/image'
import { readRedirectParam } from '@/lib/auth/redirectTarget'
import { suiteHref, withBase } from '@/lib/basePath'
import {
  BirthDateFields, ConsentFields, LegalFooterLinks,
  EMPTY_BIRTH, birthLabel, birthState, birthToIso,
  type BirthParts,
} from '@/components/auth/LegalFields'
import { LEGAL_LINKS } from '@/lib/legal/consent'

/** 구글 가입은 화면을 떠났다가 돌아오므로, 입력한 생년월일을 잠깐 들고 있는다. */
const PENDING_LEGAL_KEY = 'cookieplay_legal_pending'

/**
 * 쿠키플레이 통합 로그인 관문.
 *
 * 이 화면은 물리적으로 쿠키뮤직 앱 안에 살지만 **쿠키뮤직의 로그인이 아니다.**
 * 쿠키플레이 계정 하나로 허브와 모든 서비스에 들어가는 문이라, 브랜드는 쿠키플레이로
 * 쓴다. 뮤직 앱의 다른 화면들은 쿠키뮤직 브랜드 그대로다 — 여기만 예외다.
 */
function LoginContent() {
  const searchParams = useSearchParams()
  // 허브는 `redirect`, 앱 안의 가드는 `next` 를 쓴다. 허용 목록 밖이면 기본 동선으로 떨어진다.
  // 기본 동선은 **쿠키플레이 홈**이다(대표 2026-08-28: "로그인하면 쿠키플레이 화면"). 이 앱은
  // basePath /music 위에 살아서 '/' 를 그대로 두면 뮤직 홈으로 떨어진다 — 관문은 쿠키플레이
  // 관문이므로, 목적지를 따로 실어 오지 않은 로그인은 허브 루트(현재 오리진의 /)로 보낸다.
  // 뮤직 앱 내부 가드는 언제나 `next` 를 명시하므로 이 기본값에 걸리지 않는다.
  const nextPath = readRedirectParam(
    searchParams,
    typeof window === 'undefined' ? '/' : `${window.location.origin}/`
  )
  // `?switch=1` 은 "세션이 있어도 폼을 보여달라" — 계정을 바꾸려는 사람의 길이다.
  const forceForm = searchParams.get('switch') === '1'

  const [mode, setMode] = useState<'login' | 'signup'>(
    searchParams.get('mode') === 'signup' ? 'signup' : 'login'
  )
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [birth, setBirth] = useState<BirthParts>(EMPTY_BIRTH)
  const [termsAgreed, setTermsAgreed] = useState(false)
  const [marketing, setMarketing] = useState(false)
  // 제출 전에 생년월일을 한 번 확인받는다. 어떤 동작을 이어서 할지 들고 있는다.
  const [confirmFor, setConfirmFor] = useState<'email' | 'google' | 'legal' | null>(null)
  // 생년월일이 아직 없는 계정(기존 회원·구글)은 로그인 뒤 이 단계만 보여 준다.
  const [needsLegal, setNeedsLegal] = useState(searchParams.get('step') === 'legal')
  const router = useRouter()
  const supabase = createClient()

  // 로그인 세션이 이미 존재하면 리다이렉트
  useEffect(() => {
    if (forceForm) return
    const supabase = createClient()
    const checkUser = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        // 판정은 서버 저장값으로만 한다(브라우저의 user_metadata 는 믿지 않는다).
        const st = await fetch('/api/auth/legal-state').then((r) => r.json()).catch(() => ({ state: 'needs' }))
        if (st.state === 'under14') {
          setNeedsLegal(false)
          return
        }
        if (st.state !== 'ok') {
          // 자동으로 보내지 않고 한 번만 묻는다. 구글 가입에서 넘어온 값이 있으면 바로 저장한다.
          setNeedsLegal(true)
          await submitPendingLegal()
          return
        }
        // 목적지가 다른 오리진(쿠키플레이 허브)일 수 있어 router.push 로는 못 간다.
        window.location.href = withBase(nextPath)
      } else {
        setNeedsLegal(false)
      }
    }
    checkUser()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, nextPath, forceForm])

  const saveLegalProfile = async (birthDate: string, marketingOptIn: boolean) => {
    const res = await fetch('/api/auth/legal-profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ birthDate, termsAgreed: true, marketingOptIn }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      if (res.status === 403) setNeedsLegal(false)
      throw new Error(data.error || '저장에 실패했어요. 잠시 뒤 다시 시도해 주세요.')
    }
  }

  /** 구글 가입 직전에 담아 둔 생년월일이 있으면 로그인 직후 한 번에 저장한다. */
  const submitPendingLegal = async () => {
    let pending: { birthDate: string; marketing: boolean } | null = null
    try {
      const raw = sessionStorage.getItem(PENDING_LEGAL_KEY)
      pending = raw ? JSON.parse(raw) : null
    } catch { pending = null }
    if (!pending) return
    try {
      await saveLegalProfile(pending.birthDate, !!pending.marketing)
      try { sessionStorage.removeItem(PENDING_LEGAL_KEY) } catch { /* 저장소를 못 쓰면 그냥 넘어간다 */ }
      window.location.href = withBase(nextPath)
    } catch (err: any) {
      try { sessionStorage.removeItem(PENDING_LEGAL_KEY) } catch { /* 위와 같다 */ }
      setError(err.message)
    }
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setNotice(null)

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || '로그인에 실패했습니다.')

      if (data.needsLegalProfile) {
        setNeedsLegal(true)
        setPassword('')
        return
      }
      window.location.href = withBase(nextPath)
    } catch (err: any) {
      setError(err.message || '로그인에 실패했습니다.')
    } finally {
      setLoading(false)
    }
  }

  const birthIso = birthToIso(birth)
  const bState = birthState(birth)
  // 가입 모드에서 생년월일(만 14세 이상)과 약관이 갖춰져야 가입·구글 버튼이 열린다.
  const legalReady = bState === 'ok' && termsAgreed

  const handleSignup = async () => {
    setConfirmFor(null)
    setLoading(true)
    setError(null)
    setNotice(null)

    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, next: nextPath, birthDate: birthIso, termsAgreed, marketingOptIn: marketing }),
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data.error || '가입에 실패했습니다.')

      // 이메일 확인이 켜져 있어(mailer_autoconfirm: false) 대개 세션 없이 돌아온다.
      // 그 사실을 말해 주지 않으면 사용자는 왜 못 들어가는지 모른다.
      if (data.needsConfirmation) {
        setNotice(`${email} 로 확인 메일을 보냈습니다. 메일의 링크를 눌러야 로그인할 수 있습니다.`)
        setPassword('')
      } else {
        window.location.href = withBase(nextPath)
      }
    } catch (err: any) {
      setError(err.message || '가입에 실패했습니다.')
    } finally {
      setLoading(false)
    }
  }

  const switchMode = (next: 'login' | 'signup') => {
    setMode(next)
    setConfirmFor(null)
    setError(null)
    setNotice(null)
  }

  const handleGoogleLogin = async () => {
    setConfirmFor(null)
    setError(null)
    if (mode === 'signup' && birthIso) {
      try {
        sessionStorage.setItem(PENDING_LEGAL_KEY, JSON.stringify({ birthDate: birthIso, marketing }))
      } catch { /* 저장소를 못 쓰면 로그인 뒤 단계에서 다시 묻는다 */ }
    }
    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}${withBase('/api/auth/callback')}?next=${encodeURIComponent(nextPath)}`,
        },
      })
      if (oauthError) throw oauthError
    } catch (err: any) {
      setError(err.message || '구글 로그인 연동에 실패했습니다.')
    }
  }

  const isSignup = mode === 'signup'

  const handleLegalSubmit = async () => {
    setConfirmFor(null)
    if (!birthIso) return
    setLoading(true)
    setError(null)
    try {
      await saveLegalProfile(birthIso, marketing)
      window.location.href = withBase(nextPath)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const confirmAction = () => {
    if (confirmFor === 'email') return handleSignup()
    if (confirmFor === 'google') return handleGoogleLogin()
    if (confirmFor === 'legal') return handleLegalSubmit()
  }

  const confirmPanel = confirmFor && (
    <div role="group" aria-label="생년월일 확인" className="w-full p-3 rounded-[8px] bg-[#0d0d0d] border border-[#333] text-left">
      <p className="text-xs text-white mb-3">입력한 생년월일이 {birthLabel(birth)} 맞나요?</p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setConfirmFor(null)}
          className="flex-1 py-2.5 rounded-[8px] border border-[#333] text-[#dedede] text-xs font-bold hover:bg-[#1c1c1c] transition-colors cursor-pointer"
        >
          다시 고칠게요
        </button>
        <button
          type="button"
          onClick={confirmAction}
          className="flex-1 py-2.5 rounded-[8px] bg-[var(--suite-primary)] text-[var(--suite-primary-foreground)] text-xs font-bold hover:brightness-95 transition-colors cursor-pointer"
        >
          맞아요
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-[#0d0d0d] flex flex-col lg:flex-row font-sans selection:bg-[var(--suite-primary)] selection:text-[var(--suite-primary-foreground)]">

      {/* 왼쪽 — 쿠키플레이 브랜드 패널. 캐릭터는 쿠키플레이 메인 히어로 첫 장의 3D 쿠키 그대로
          (COOKIELAB public/landing/hero-play-cookie-3d.jpg 를 webp 로만 옮김 — 새로 만들지 않았다). */}
      {/* 표시용 브랜드 패널 — I빔·드래그 선택이 뜨면 제품스럽지 않다(대표 2026-08-28, 윈도우 실측) */}
      <div className="hidden lg:flex flex-col w-1/2 p-12 xl:p-16 justify-between relative overflow-hidden select-none cursor-default">

        <div className="absolute inset-0 z-0">
          {/* 그림 상자는 위에 붙인 78% 높이 — 가로 그림을 세로 긴 패널에 cover 로 채우면 위치값이 안 먹어 얼굴이 아래로 처진다(대표 2026-12-04). 상자를 줄이면 그림이 같이 줄어 얼굴이 올라가고, 아래 빈자리는 바로 밑 어두운 그라데이션이 덮는다 */}
          <div className="absolute inset-x-0 top-0 h-[78%]">
            <Image
              src={withBase('/images/auth-cookie-3d.webp')}
              alt=""
              aria-hidden="true"
              fill
              className="object-cover [object-position:70%_30%]"
              priority
              unoptimized={true}
            />
          </div>
          {/* 위는 로고만 읽히게 살짝, 아래 절반은 글자 자리라 바탕색까지 눌러 덮는다 — 캐릭터 얼굴(위·가운데)은 살린다 */}
          <div className="absolute inset-0 bg-gradient-to-b from-[#0d0d0d]/80 via-[#0d0d0d]/10 via-35% to-transparent to-50%" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0d0d0d] from-35% via-[#0d0d0d]/85 via-50% to-transparent to-70%" />
        </div>

        <div className="relative z-10">
          <Wordmark />
        </div>

        <div className="relative z-10">
          <h1 className="text-4xl xl:text-5xl font-black text-white leading-[1.15] mb-5 tracking-tight">
            쿠키플레이 계정 하나로<br />
            <span className="text-[var(--suite-primary)]">만들고, 올리고, 즐깁니다</span>
          </h1>

          <p className="text-[#dedede] text-sm leading-relaxed max-w-lg mb-6">
            하나의 계정으로 영상·사진·그림·음악·영화·캐릭터 대화·연습생 오디션까지
            쿠키플레이의 모든 서비스를 잇습니다. 편집 도구는 계정 없이도 무료입니다.
          </p>

          <ul className="grid grid-cols-1 xl:grid-cols-2 gap-x-6 gap-y-2.5 max-w-xl xl:max-w-2xl">
            {[
              ['쿠키컷', '영상 편집, 설치 없이 무료'],
              ['쿠키이펙트', '모션 그래픽과 합성'],
              ['쿠키픽스', '사진 보정'],
              ['쿠키일러스트', '벡터 드로잉'],
              ['쿠키드림', 'AI 이미지·영상 만들기'],
              ['쿠키뮤직 스튜디오', 'AI 음악 만들기'],
              ['쿠키뮤직', '음악 듣기 · 내 채널 · 플레이리스트'],
              ['쿠키시네마', 'AI 영화'],
              ['쿠키챗', 'AI 캐릭터와 대화'],
              ['쿠키엔터', 'AI 연습생 응원 · 투표로 함께 만드는 데뷔'],
              ['쿠키포토스튜디오', '셀카 한 장으로 프로필 헤드샷'],
            ].map(([name, desc]) => (
              <li key={name} className="flex items-start gap-2.5 text-sm text-[#dedede] min-w-0">
                <span className="mt-0.5 w-4 h-4 rounded-full bg-[var(--suite-primary)] flex items-center justify-center shrink-0">
                  <Check className="w-2.5 h-2.5 text-[var(--suite-primary-foreground)]" strokeWidth={3} />
                </span>
                <span className="min-w-0">
                  <span className="font-bold text-white">{name}</span>
                  <span className="text-[#a1a1a1]"> — {desc}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-[#a1a1a1]">쿠키플레이 서비스 어디서나 같은 계정</p>
        </div>
      </div>

      {/* 모바일·태블릿 — 같은 캐릭터를 위쪽 작은 배너로 */}
      <div className="lg:hidden relative h-44 sm:h-56 w-full overflow-hidden select-none cursor-default shrink-0">
        <Image
          src={withBase('/images/auth-cookie-3d.webp')}
          alt=""
          aria-hidden="true"
          fill
          className="object-cover [object-position:60%_35%]"
          priority
          unoptimized={true}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0d0d0d]/75 via-transparent to-[#0d0d0d]" />
        <div className="absolute top-0 left-0 p-5">
          <Wordmark compact />
        </div>
      </div>

      {/* 오른쪽 — 폼 */}
      <div className="w-full lg:w-1/2 flex flex-col items-center justify-center px-4 pb-10 pt-2 sm:px-8 lg:p-8 bg-[#0d0d0d] relative z-10 lg:border-l lg:border-[#292929]">

        <div className="w-full max-w-[400px] flex flex-col items-center rounded-[10px] border border-[#292929] bg-[#141414] p-6 sm:p-8">

          <div className="mb-8 text-center w-full select-none cursor-default">
            <h2 className="text-2xl font-extrabold text-white mb-2">
              {needsLegal
                ? '생년월일을 한 번만 알려 주세요'
                : isSignup ? '쿠키플레이 계정 만들기' : '쿠키플레이 계정으로 로그인'}
            </h2>
            <p className="text-[#a1a1a1] text-xs">
              {needsLegal
                ? '한 번만 입력하면 이어서 바로 쓸 수 있어요'
                : isSignup
                  ? '이메일만 있으면 바로 시작할 수 있습니다'
                  : '계정 하나로 쿠키플레이의 모든 서비스를 씁니다'}
            </p>
          </div>

          {error && (
            <div className="w-full p-3 mb-5 rounded-[8px] bg-[#2a1416] border border-[#7f1d1d] text-[#fca5a5] text-xs flex items-center justify-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="w-full p-3 mb-5 rounded-[8px] bg-[var(--suite-secondary)] border border-[var(--suite-secondary-border)] text-[#d9f37a] text-xs flex items-start gap-2 text-left">
              <MailCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{notice}</span>
            </div>
          )}

          {needsLegal ? (
            <form
              onSubmit={(e) => { e.preventDefault(); if (legalReady) setConfirmFor('legal') }}
              className="space-y-4 w-full"
            >
              <BirthDateFields value={birth} onChange={setBirth} />
              <ConsentFields
                termsAgreed={termsAgreed}
                onTerms={setTermsAgreed}
                marketing={marketing}
                onMarketing={setMarketing}
              />
              {confirmPanel}
              <button
                id="btn-legal-submit"
                type="submit"
                disabled={loading || !legalReady}
                className="w-full py-3.5 px-4 rounded-[8px] bg-[var(--suite-primary)] hover:brightness-95 text-[var(--suite-primary-foreground)] font-bold transition-colors disabled:opacity-50 text-sm flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
              >
                {loading ? '저장 중...' : '계속하기'}
              </button>
            </form>
          ) : (
          <>
          {isSignup && (
            <div className="w-full space-y-4 mb-5">
              <BirthDateFields value={birth} onChange={setBirth} />
              <ConsentFields
                termsAgreed={termsAgreed}
                onTerms={setTermsAgreed}
                marketing={marketing}
                onMarketing={setMarketing}
              />
              {confirmPanel}
            </div>
          )}

          {/* 구글 버튼은 흰 배경 유지 — 구글 브랜드 관례다 */}
          <button
            id="btn-google-login"
            onClick={() => (isSignup ? setConfirmFor('google') : handleGoogleLogin())}
            type="button"
            disabled={isSignup && !legalReady}
            className="w-full disabled:opacity-50 disabled:cursor-not-allowed py-3.5 px-4 rounded-[8px] bg-white text-[#1f2328] font-bold hover:bg-[#f1f1f1] transition-colors flex items-center justify-center gap-3 text-sm cursor-pointer"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" width="24" height="24" xmlns="http://www.w3.org/2000/svg">
              <path d="M21.35,11.1H12v2.7h5.38C17.15,15.11,15.42,16.5,12,16.5c-3.59,0-6.5-2.91-6.5-6.5S8.41,3.5,12,3.5c1.72,0,3.28,0.67,4.45,1.75l2.02-2.02C16.65,1.55,14.48,0.8,12,0.8C6.92,0.8,2.8,4.92,2.8,10s4.12,9.2,9.2,9.2c5.3,0,9.23-3.72,9.23-9.2C21.23,11.75,21.31,11.1,21.35,11.1z" fill="currentColor" />
            </svg>
            {isSignup ? 'Google로 가입' : 'Google로 로그인'}
          </button>

          <div className="relative flex py-5 items-center w-full">
            <div className="flex-grow border-t border-[#292929]" />
            <span className="flex-shrink mx-4 text-[#a1a1a1] text-[10px] tracking-wide">또는 이메일로 계속하기</span>
            <div className="flex-grow border-t border-[#292929]" />
          </div>

          <form
            onSubmit={(e) => {
              if (!isSignup) return handleLogin(e)
              e.preventDefault()
              if (legalReady) setConfirmFor('email')
            }}
            className="space-y-4 w-full"
          >
            <div className="w-full">
              <label htmlFor="email-input" className="block text-[11px] font-semibold text-[#a1a1a1] mb-1.5 ml-1 text-left">
                이메일
              </label>
              <input
                id="email-input"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-3.5 rounded-[8px] bg-[#0d0d0d] border border-[#333] text-white placeholder-[#6e6e6e] focus:outline-none focus:border-[var(--suite-primary)] focus:ring-1 focus:ring-[var(--suite-primary)]/40 transition-colors text-sm"
                placeholder="name@example.com"
              />
            </div>

            <div className="w-full">
              <label htmlFor="password-input" className="block text-[11px] font-semibold text-[#a1a1a1] mb-1.5 ml-1 text-left">
                비밀번호
              </label>
              <input
                id="password-input"
                type="password"
                required
                minLength={isSignup ? 10 : undefined}
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-3.5 rounded-[8px] bg-[#0d0d0d] border border-[#333] text-white placeholder-[#6e6e6e] focus:outline-none focus:border-[var(--suite-primary)] focus:ring-1 focus:ring-[var(--suite-primary)]/40 transition-colors text-sm"
                placeholder={isSignup ? '10자 이상' : '••••••••'}
              />
            </div>

            <button
              id="btn-login-submit"
              type="submit"
              disabled={loading || (isSignup && !legalReady)}
              className="w-full py-3.5 px-4 mt-4 rounded-[8px] bg-[var(--suite-primary)] hover:brightness-95 text-[var(--suite-primary-foreground)] font-bold transition-colors disabled:opacity-50 text-sm flex items-center justify-center gap-2 group cursor-pointer disabled:cursor-not-allowed"
            >
              {loading
                ? isSignup ? '가입 중...' : '로그인 중...'
                : isSignup ? '가입하기' : '로그인'}
              {!loading && <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />}
            </button>
          </form>

          <div className="text-center mt-6 w-full">
            {isSignup ? (
              <p className="text-[#a1a1a1] text-xs">
                이미 계정이 있으신가요?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="text-white font-bold hover:text-[var(--suite-primary)] hover:underline transition-colors cursor-pointer"
                >
                  로그인하기
                </button>
              </p>
            ) : (
              <p className="text-[#a1a1a1] text-xs">
                계정이 없으신가요?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="text-white font-bold hover:text-[var(--suite-primary)] hover:underline transition-colors cursor-pointer"
                >
                  무료 가입하기
                </button>
              </p>
            )}
          </div>

          </>
          )}

          <div className="mt-8 w-full flex justify-center">
            {!isSignup && !needsLegal && (
              <p className="text-center text-[#8a8a8a] text-[11px] leading-relaxed">
                계속 진행 시 다음 내용에 동의하게 됩니다.<br />
                <a href={LEGAL_LINKS.terms} target="_blank" rel="noreferrer noopener" className="underline hover:text-[#dedede] transition-colors">이용약관</a> 및{' '}
                <a href={LEGAL_LINKS.privacy} target="_blank" rel="noreferrer noopener" className="underline hover:text-[#dedede] transition-colors">개인정보처리방침</a>
              </p>
            )}
            {(isSignup || needsLegal) && (
              <p className="text-center text-[#8a8a8a] text-[11px] leading-relaxed">
                쿠키플레이는 생성형 AI로 이미지·영상·음악·대화를 만드는 서비스예요.
              </p>
            )}
          </div>
        </div>

        <div className="w-full max-w-[400px] flex flex-col items-center">

          <div className="mt-6 w-full flex flex-col items-center gap-1">
            <a
              href="https://cookieplay.app"
              target="_blank"
              rel="noreferrer noopener"
              className="text-[11px] font-semibold text-[#a1a1a1] hover:text-[var(--suite-primary)] transition-colors"
            >
              🍪 CookiePlay
            </a>
            <span className="text-[10px] text-[#8a8a8a]">© 2026 APPLESEED</span>
            <LegalFooterLinks className="mt-1 justify-center" />
          </div>
        </div>
      </div>
    </div>
  )
}

/** 허브 헤더와 같은 락업 — COOKIE 는 라임, PLAY 는 흰색. */
function Wordmark({ className = '', compact = false }: { className?: string; compact?: boolean }) {
  // 로고를 누르면 쿠키플레이 메인으로 — 대표 확정 동선. 일반 <a href="/"> 는
  // basePath 가 붙지 않아 window.location.origin + '/' (쿠키플레이 홈)로 간다.
  return (
    <a href={suiteHref('/')} title="쿠키플레이 홈" className={`flex items-center select-none w-fit ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="https://cookieplay.app/brand/cookieplay-lockup.svg"
        alt="COOKIEPLAY"
        width={1131}
        height={169}
        className={`${compact ? 'w-[150px]' : 'w-[180px]'} h-auto shrink-0`}
      />
    </a>
  )
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0d0d0d] flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-[var(--suite-primary)] border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  )
}
