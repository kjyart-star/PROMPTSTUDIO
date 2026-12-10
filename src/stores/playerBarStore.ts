'use client'

import { create } from 'zustand'

/**
 * 하단 재생 바를 가릴지 — 듣기 화면이 아닌 작업 화면(마스터링·영상·올리기·수익·관리자 일부)에서 true.
 * 바는 언마운트하지 않고 화면만 감춘다: 재생 상태(곡·큐·위치)는 playerStore 에 그대로 남고,
 * 다시 듣기 화면으로 오면 같은 바가 돌아온다.
 */
export const usePlayerBarStore = create<{ hidden: boolean; setHidden: (v: boolean) => void }>((set) => ({
  hidden: false,
  setHidden: (v) => set({ hidden: v }),
}))
