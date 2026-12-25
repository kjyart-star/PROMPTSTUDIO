import { describe, it, expect } from 'vitest'
import { isProfileSong, isProfileList, songPlays, songLikes } from './profileContent'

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
    expect(songLikes({ like_count: 3 })).toBe(3)
    expect(songLikes({})).toBe(0)
  })
})
