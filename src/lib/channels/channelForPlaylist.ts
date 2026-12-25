type OwnedChannel = {
  id: string
  owner_user_id: string | null
  created_at: string
}

/**
 * 앨범·플레이리스트가 속한 채널. 지정한 채널(channelId)이 주인의 것이면 그것,
 * 아니면(미지정·없는 채널·남의 채널) 주인의 가장 오래된 채널. 주인에게 채널이 없으면 undefined.
 */
export function channelForPlaylist<T extends OwnedChannel>(
  channels: readonly T[],
  channelId: string | null | undefined,
  ownerId: string | null | undefined
): T | undefined {
  if (!ownerId) return undefined
  const owned = channels.filter((c) => c.owner_user_id === ownerId)
  return (
    owned.find((c) => c.id === channelId) ??
    owned.sort(
      (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id)
    )[0]
  )
}
