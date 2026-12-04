'use client'

import { useLayoutEffect, type RefObject } from 'react'

/**
 * 페이지 등장 모션 — 화면 안에 있는 블록은 위에서부터 70ms 간격으로 올라오고,
 * 아래에 있는 블록은 스크롤로 들어올 때 한 번 나타난다(0.45초·12px·ease-out, 튕김 없음).
 * 숨김 클래스는 이 훅이 붙이므로 JS 가 실패하면 내용은 그대로 보이고, 모션 줄이기면 아무것도 하지 않는다.
 * 쿠키플레이 본 사이트의 공용 .rv-enter/.rv-scroll 과 같은 값이다.
 */
export function usePageReveal(ref: RefObject<HTMLElement | null>, key: string) {
  useLayoutEffect(() => {
    const root = ref.current
    if (!root) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    if (!('IntersectionObserver' in window)) return

    const vh = window.innerHeight || 800
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue
          e.target.classList.add('rv-show')
          io.unobserve(e.target)
        }
      },
      { rootMargin: '0px 0px -3% 0px' },
    )
    let n = 0
    // 페이지 내용은 Suspense·데이터 로딩으로 늦게 채워지므로, 처음 4초 동안 새로 생긴 블록도 같은 규칙으로 처리한다
    const process = () => {
      // 한 덩어리로 감싼 페이지는 안쪽으로 내려가 실제 블록 목록을 잡는다
      let box: HTMLElement = root
      for (let i = 0; i < 3 && box.children.length === 1; i++) box = box.children[0] as HTMLElement
      Array.from(box.children).forEach((node) => {
        const el = node as HTMLElement
        if (el.dataset.rv) return
        const r = el.getBoundingClientRect()
        if (r.height === 0 || getComputedStyle(el).position === 'fixed') return
        el.dataset.rv = '1'
        if (r.top < vh) {
          el.classList.add('rv-load')
          el.style.animationDelay = `${Math.min(n++, 6) * 70}ms`
        } else {
          el.classList.add('rv-hide')
          io.observe(el)
        }
      })
    }
    process()
    let queued = false
    const mo = new MutationObserver(() => {
      if (queued) return
      queued = true
      requestAnimationFrame(() => {
        queued = false
        process()
      })
    })
    mo.observe(root, { childList: true, subtree: true })
    const stop = window.setTimeout(() => mo.disconnect(), 4000)
    return () => {
      window.clearTimeout(stop)
      mo.disconnect()
      io.disconnect()
    }
  }, [ref, key])
}
