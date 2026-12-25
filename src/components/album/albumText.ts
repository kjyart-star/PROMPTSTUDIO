/** 앨범 머리·곡 목록 부품의 문구. 언어 전환이 없는 화면은 기본값(KO)만 쓴다. */
export type AlbumLang = 'KO' | 'EN' | 'JA'
export type AlbumKind = 'album' | 'single' | 'ep' | 'playlist'

const TEXT = {
  KO: {
    kind: { album: '앨범', single: '싱글', ep: 'EP', playlist: '플레이리스트' },
    playAll: '전체 재생', pause: '일시정지', shuffle: '섞어 재생', like: '좋아요', unlike: '좋아요 취소', share: '공유',
    title: '제목', album: '앨범', added: '추가한 날', published: '공개한 날', plays: '재생', likes: '좋아요', duration: '길이',
    more: '더 보기', less: '접기', lyrics: '가사 보기',
    year: (y: number) => `${y}년`,
    songs: (n: number) => `${n}곡`,
    playCount: (n: string) => `재생 ${n}회`,
    playSong: (t: string) => `${t} 재생`,
    pauseSong: (t: string) => `${t} 일시정지`,
  },
  EN: {
    kind: { album: 'Album', single: 'Single', ep: 'EP', playlist: 'Playlist' },
    playAll: 'Play all', pause: 'Pause', shuffle: 'Shuffle', like: 'Like', unlike: 'Unlike', share: 'Share',
    title: 'Title', album: 'Album', added: 'Date added', published: 'Release date', plays: 'Plays', likes: 'Likes', duration: 'Length',
    more: 'More', less: 'Less', lyrics: 'Lyrics',
    year: (y: number) => String(y),
    songs: (n: number) => (n === 1 ? '1 song' : `${n} songs`),
    playCount: (n: string) => `${n} plays`,
    playSong: (t: string) => `Play ${t}`,
    pauseSong: (t: string) => `Pause ${t}`,
  },
  JA: {
    kind: { album: 'アルバム', single: 'シングル', ep: 'EP', playlist: 'プレイリスト' },
    playAll: 'すべて再生', pause: '一時停止', shuffle: 'シャッフル再生', like: 'いいね', unlike: 'いいねを解除', share: '共有',
    title: 'タイトル', album: 'アルバム', added: '追加日', published: '公開日', plays: '再生', likes: 'いいね', duration: '長さ',
    more: 'もっと見る', less: '閉じる', lyrics: '歌詞を見る',
    year: (y: number) => `${y}年`,
    songs: (n: number) => `${n}曲`,
    playCount: (n: string) => `再生 ${n}回`,
    playSong: (t: string) => `${t} を再生`,
    pauseSong: (t: string) => `${t} を一時停止`,
  },
} as const

export const LOCALE: Record<AlbumLang, string> = { KO: 'ko-KR', EN: 'en-US', JA: 'ja-JP' }

/** 화면 언어 값(uiLanguage)을 그대로 받아도 되게 모르는 값은 한국어로 */
export const asAlbumLang = (v: string | null | undefined): AlbumLang => (v === 'EN' || v === 'JA' ? v : 'KO')

export const albumText = (lang: AlbumLang) => TEXT[lang]

/** 총 재생 시간: 1시간 12분 / 48분 / 45초 */
export function formatTotalTime(sec: number, lang: AlbumLang): string {
  const total = Math.round(sec)
  const units = { KO: ['시간', '분', '초', ''], EN: ['hr', 'min', 'sec', ' '], JA: ['時間', '分', '秒', ''] }[lang]
  if (total < 60) return `${total}${units[3]}${units[2]}`
  const minutes = Math.round(total / 60)
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return [h > 0 && `${h}${units[3]}${units[0]}`, m > 0 && `${m}${units[3]}${units[1]}`].filter(Boolean).join(' ')
}
