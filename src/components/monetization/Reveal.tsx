'use client'

import { useLayoutEffect, useRef, type ReactNode } from 'react'

/** 스크롤해서 보일 때 한 번만 아래에서 올라오며 나타난다. 움직임 줄이기 설정이거나 이미 화면 안이면 아무것도 하지 않는다(즉시 보임). */
export function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    if (el.getBoundingClientRect().top < window.innerHeight * 0.9) return
    el.style.opacity = '0'
    el.style.transform = 'translateY(24px)'
    el.style.transition = `opacity .8s cubic-bezier(0.16,1,0.3,1) ${delay}ms, transform .8s cubic-bezier(0.16,1,0.3,1) ${delay}ms`
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return
      el.style.opacity = '1'
      el.style.transform = 'none'
      io.disconnect()
    }, { threshold: 0.1 })
    io.observe(el)
    return () => { io.disconnect(); el.style.opacity = ''; el.style.transform = ''; el.style.transition = '' }
  }, [delay])
  return <div ref={ref} className={className}>{children}</div>
}
