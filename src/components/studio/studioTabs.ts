/** 스튜디오 왼쪽 메뉴의 탭 id — URL `?tab=` 이 가리킬 수 있는 값 전부 */
export const STUDIO_TABS = ['easy', 'studio', 'suno', 'library', 'cover', 'mastering', 'cinema', 'upload', 'earnings'] as const
export type StudioTab = (typeof STUDIO_TABS)[number]

/** 알 수 없는 값(삭제·이름 바뀐 탭의 옛 링크·저장값)은 null — 호출하는 쪽이 기본 화면으로 되돌린다 */
export function parseStudioTab(v: string | null | undefined): StudioTab | null {
  return (STUDIO_TABS as readonly string[]).includes(v ?? '') ? (v as StudioTab) : null
}

/** 듣기용 하단 재생 바가 필요 없는 작업 화면 — 마스터링·플레이리스트 영상·내 곡 올리기·수익 보기 */
export const TABS_WITHOUT_PLAYER_BAR: readonly StudioTab[] = ['mastering', 'cinema', 'upload', 'earnings']
