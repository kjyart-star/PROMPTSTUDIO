import { describe, it, expect } from 'vitest'
import { isProfileSong, isProfileList, songPlays, songLikes, songDuration, toProfileTrack } from './profileContent'

const song = { is_published: true, channel_id: null, status: 'completed', audio_url: 'a.mp3' }

describe('개인 채널에 보이는 것', () => {
  it('채널이 없는 공개 곡만', () => {
    expect(isProfileSong(song)).toBe(true)
    expect(isProfileSong({ ...song, channel_id: 'duex' })).toBe(false)
    expect(isProfileSong({ ...song, is_published: false })).toBe(false)
    expect(isProfileSong({ ...song, status: 'pending' })).toBe(false)
    expect(isProfileSong({ ...song, audio_url: '' })).toBe(false)
  })

  it('채널을 지정한 앨범·플레이리스트는 빠진다', () => {
    expect(isProfileList({ description: '[album]설명' })).toBe(true)
    expect(isProfileList({ description: null })).toBe(true)
    expect(isProfileList({ description: '[album]{"text":"","channel_id":"duex"}' })).toBe(false)
    expect(isProfileList({ description: '[playlist]{"text":"","channel_id":"duex"}' })).toBe(false)
    expect(isProfileList({ description: '[playlist]{"text":"","parent_id":"f1"}' })).toBe(true)
  })

  it('숫자는 기록된 값만, 없으면 0', () => {
    expect(songPlays({ form: { play_count: 7 } })).toBe(7)
    expect(songPlays({ form: null })).toBe(0)
    expect(songLikes({ form: { like_count: '3' } })).toBe(3)
    expect(songLikes({ liked: true })).toBe(1)
    expect(songLikes({})).toBe(0)
  })

  it('길이는 form 의 문자열도 숫자로, 모르면 null', () => {
    expect(songDuration({ form: { duration_sec: '90' } })).toBe(90)
    expect(songDuration({})).toBeNull()
  })

  it('곡 기록을 목록 모양으로 — 앨범이 없으면 싱글', () => {
    const base = { id: '1', title: 't', created_at: '2026-01-01', playlist_id: 'p1' }
    expect(toProfileTrack(base, '앨범', '/d.png').album).toMatchObject({ slug: 'p1', title: '앨범', cover_url: '/d.png' })
    expect(toProfileTrack(base, undefined, '/d.png').album).toMatchObject({ slug: 'loose', title: 'Single' })
  })
})
