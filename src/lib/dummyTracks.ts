// 더미(시드·목업) 곡 판별 — 한 곳에서만 정한다. 공개 목록은 실제 곡을 먼저, 더미는 뒤로 보낸다(데이터는 건드리지 않는다).
// DUMMY_SONG_IDS 는 대표 확인을 거친 song_history id 만 넣는다(「테스트」 이름만으로 판단 금지). 지금은 비어 있다.
export const DUMMY_SONG_IDS: ReadonlySet<string> = new Set<string>([])

const DUMMY_ID_PREFIXES = ['dummy-', 'mock-', 'sample-']

export function isDummyTrack(t: { id?: unknown; is_dummy?: unknown } | null | undefined): boolean {
  if (!t) return false
  const id = String(t.id ?? '').toLowerCase()
  return !!t.is_dummy || DUMMY_SONG_IDS.has(id) || DUMMY_ID_PREFIXES.some((p) => id.startsWith(p))
}

/** 실제 곡 먼저, 더미는 뒤로. 같은 쪽끼리는 원래 순서 유지. */
export function realFirst<T extends { id?: unknown; is_dummy?: unknown }>(rows: readonly T[]): T[] {
  return [...rows.filter((r) => !isDummyTrack(r)), ...rows.filter((r) => isDummyTrack(r))]
}
