import type { CinemaTemplate } from '../types'
import { albumBlur } from './album-blur'
import { photoStage } from './photo-stage'
import { vinylLounge } from './vinyl-lounge'
import { paperPlayer } from './paper-player'
import { cinemaFlow } from './cinema-flow'
import { soundGallery } from './sound-gallery'
import { cassette } from './cassette'
import { retroTv } from './retro-tv'
import { corkboard } from './corkboard'
import { rainWindow } from './rain-window'
import { nightDrive } from './night-drive'
import { cafeTable } from './cafe-table'
import { lofiDesk } from './lofi-desk'
import { glassCard } from './glass-card'
import { typeGrid } from './type-grid'
import { filmStrip } from './film-strip'
import { realCassette } from './retro-cassette'
import { turntable } from './turntable'
import { hifiStack } from './hifi-stack'
import { boombox } from './boombox'
import { tubeRadio } from './tube-radio'
import { makeLyricStyle } from './lyric-style'
import { LYRIC_STYLE_SPECS } from './lyric-styles-data'
import { PLAYER_TEMPLATES } from './players'

/** 새 템플릿 = 파일 하나 + 이 배열에 한 줄 */
export const TEMPLATES: CinemaTemplate[] = [
  albumBlur, photoStage, vinylLounge, paperPlayer, cinemaFlow, soundGallery, cassette, retroTv, corkboard,
  // 실사 장면(배경 사진·서체를 prepareScene 으로 미리 불러 둔다)
  rainWindow, nightDrive, cafeTable, lofiDesk, glassCard, typeGrid, filmStrip,
  // 실물 레트로 기기(움직이는 부품은 코드로 실시간)
  realCassette, turntable, hifiStack, boombox, tubeRadio,
  // 커버 플레이어(곡 하나·쇼츠에도 어울리는 「지금 재생 중」 카드)
  ...PLAYER_TEMPLATES,
  // 가사 스타일(서체·색·등장 모션이 제각각, 단어 하이라이트)
  ...LYRIC_STYLE_SPECS.map(makeLyricStyle),
]

export const SCENE_TEMPLATES = TEMPLATES.filter(t => (t.group ?? 'scene') === 'scene')
export const PLAYER_GROUP = TEMPLATES.filter(t => t.group === 'player')
export const LYRIC_GROUP = TEMPLATES.filter(t => t.group === 'lyric')

export const getTemplate = (id: string): CinemaTemplate => TEMPLATES.find(t => t.id === id) ?? TEMPLATES[0]
