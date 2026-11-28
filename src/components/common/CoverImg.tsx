'use client'

import { useEffect, useState, type ImgHTMLAttributes } from 'react'
import { withBase } from '@/lib/basePath'

/** 표지가 없거나 불러오지 못하면(만료·삭제된 주소) 원곡 표지 → 기본 레코드판 그림 순서로 바꿔 보여 주는 <img>. 표지를 그리는 모든 곳이 이것을 쓴다. */
export const DEFAULT_COVER = '/default-album.png'

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & { src?: string | null; fallbackSrc?: string | null }

export function CoverImg({ src, fallbackSrc, onError, alt = '', ...rest }: Props) {
  const chain = [src, fallbackSrc].filter((s): s is string => !!s && s.trim() !== '')
  const key = chain.join('|')
  const [idx, setIdx] = useState(0)
  useEffect(() => { setIdx(0) }, [key])
  const cur = idx < chain.length ? chain[idx] : withBase(DEFAULT_COVER)
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      {...rest}
      alt={alt}
      src={cur}
      onError={(e) => {
        if (idx < chain.length) setIdx(idx + 1)
        onError?.(e)
      }}
    />
  )
}
