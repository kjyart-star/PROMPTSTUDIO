import { usePlayerStore } from '@/stores/playerStore'
import type { Track } from '@/types/music'

/** 섞어 재생: 셔플을 켜고 아무 곡에서나 시작한다. 나머지 순서는 플레이어 스토어(playTrack)가 섞는다. */
export function shufflePlay(tracks: Track[], play: (track: Track) => void) {
  const { isShuffle, toggleShuffle, currentTrack } = usePlayerStore.getState()
  // 지금 곡을 다시 고르면 재생 함수가 일시정지로 받아들이므로 뺀다
  const pool = tracks.filter((t) => t.id !== currentTrack?.id)
  if (pool.length === 0) return
  if (!isShuffle) toggleShuffle()
  play(pool[Math.floor(Math.random() * pool.length)])
}
