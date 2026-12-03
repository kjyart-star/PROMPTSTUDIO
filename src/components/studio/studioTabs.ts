/** 스튜디오 왼쪽 메뉴의 탭 id — URL `?tab=` 이 가리킬 수 있는 값 전부 */
export const STUDIO_TABS = ['easy', 'studio', 'suno', 'library', 'cover', 'mastering', 'cinema', 'upload', 'earnings'] as const
export type StudioTab = (typeof STUDIO_TABS)[number]

/** 알 수 없는 값(삭제·이름 바뀐 탭의 옛 링크·저장값)은 null — 호출하는 쪽이 기본 화면으로 되돌린다 */
export function parseStudioTab(v: string | null | undefined): StudioTab | null {
  return (STUDIO_TABS as readonly string[]).includes(v ?? '') ? (v as StudioTab) : null
}
