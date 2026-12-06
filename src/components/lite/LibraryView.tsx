'use client'

import { useEffect, useState } from 'react'
import { readRecentTracks } from '@/stores/playerStore'
import { goLogin, goLogout } from './LiteContext'
import { Empty, Section } from './Section'
import { TrackList } from './TrackList'
import type { Track } from '@/types/music'

export function LibraryView({ signedIn, liked }: { signedIn: boolean; liked: Track[] }) {
  const [recent, setRecent] = useState<Track[]>([])
  useEffect(() => setRecent(readRecentTracks()), [])
  return (
    <>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-[22px] font-extrabold text-on-surface">내 음악</h1>
        {signedIn && (
          <button type="button" onClick={() => void goLogout()} className="inline-flex items-center min-h-11 px-3 rounded-[8px] text-[13px] font-semibold text-on-surface-variant hover:bg-surface-container-high">로그아웃</button>
        )}
      </div>
      <Section title="좋아요한 곡">
        {signedIn ? (
          liked.length ? <TrackList listenAll items={liked.map((track) => ({ track }))} /> : <Empty>하트를 누른 곡이 여기에 모여요</Empty>
        ) : (
          <div className="py-8 text-center">
            <p className="text-[14px] text-on-surface-variant mb-4">로그인하면 좋아요한 곡을 모아 볼 수 있어요</p>
            <button type="button" onClick={goLogin} className="inline-flex items-center justify-center min-h-11 px-6 rounded-[8px] bg-primary text-on-primary text-[14px] font-semibold">로그인</button>
          </div>
        )}
      </Section>
      <Section title="최근 들은 곡">
        {recent.length ? <TrackList items={recent.map((track) => ({ track }))} /> : <Empty>아직 들은 곡이 없어요</Empty>}
      </Section>
    </>
  )
}
