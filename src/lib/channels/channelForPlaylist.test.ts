import { describe, expect, it } from 'vitest'
import { channelForPlaylist } from './channelForPlaylist'

const ch = (id: string, owner: string, day: number) => ({
  id,
  owner_user_id: owner,
  created_at: `2026-01-0${day}T00:00:00+00:00`,
})
const old = ch('b-old', 'me', 1)
const recent = ch('a-new', 'me', 5)
const other = ch('other', 'you', 1)

describe('channelForPlaylist', () => {
  it('지정한 채널이 있으면 그 채널', () => {
    expect(channelForPlaylist([old, recent], 'a-new', 'me')).toBe(recent)
  })

  it('배열 순서와 무관', () => {
    for (const list of [[old, recent], [recent, old]]) {
      expect(channelForPlaylist(list, 'a-new', 'me')).toBe(recent)
      expect(channelForPlaylist(list, null, 'me')).toBe(old)
    }
  })

  it('미지정·없는 채널이면 가장 오래된 채널', () => {
    expect(channelForPlaylist([recent, old], undefined, 'me')).toBe(old)
    expect(channelForPlaylist([recent, old], 'deleted', 'me')).toBe(old)
  })

  it('만든 시각이 같으면 id 순', () => {
    expect(channelForPlaylist([ch('b', 'me', 1), ch('a', 'me', 1)], null, 'me')?.id).toBe('a')
  })

  it('남의 채널은 무시', () => {
    expect(channelForPlaylist([other, recent, old], 'other', 'me')).toBe(old)
  })

  it('주인에게 채널이 없으면 undefined', () => {
    expect(channelForPlaylist([other], 'other', 'me')).toBeUndefined()
    expect(channelForPlaylist([], null, 'me')).toBeUndefined()
  })
})
