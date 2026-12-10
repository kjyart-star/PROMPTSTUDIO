'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { studioHref, STUDIO_TARGETS, type MakeExample } from '@/lib/seo/makePages'

interface Props {
  slug: string
  inputLabel: string
  placeholder: string
  examples: MakeExample[]
}

/** 입력한 글을 스튜디오의 해당 탭으로 넘긴다(기존 `?tab=&style=` 쿼리 방식). 탭만 여는 용도는 버튼만 보인다. */
export function MakeForm({ slug, inputLabel, placeholder, examples }: Props) {
  const router = useRouter()
  const [text, setText] = useState('')
  const prefill = STUDIO_TARGETS[slug]?.prefill !== false && !!inputLabel

  return (
    <form
      className="rounded-[10px] border border-outline-variant bg-surface-container-low p-4 sm:p-5"
      onSubmit={(e) => {
        e.preventDefault()
        router.push(studioHref(slug, prefill ? text : ''))
      }}
    >
      {prefill && (
        <>
          <label htmlFor="make-input" className="block text-[13px] font-semibold text-on-surface">{inputLabel}</label>
          <textarea
            id="make-input"
            rows={3}
            maxLength={500}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={placeholder}
            className="mt-2 w-full resize-none rounded-lg border border-outline-variant bg-background px-3 py-2.5 text-[15px] text-on-surface placeholder:text-outline focus:border-primary focus:outline-none"
          />
          {examples.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2" aria-label="예시">
              {examples.map((e) => (
                <button
                  key={e.label}
                  type="button"
                  onClick={() => setText(e.value)}
                  className="min-h-9 cursor-pointer rounded-lg border border-outline-variant px-3 text-[13px] text-on-surface-variant hover:border-primary hover:text-on-surface"
                >
                  {e.label}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      <button
        type="submit"
        className="mt-4 inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-lg bg-primary px-5 text-[15px] font-bold text-on-primary hover:bg-primary-fixed-dim sm:w-auto"
      >
        스튜디오에서 시작하기
      </button>
    </form>
  )
}
