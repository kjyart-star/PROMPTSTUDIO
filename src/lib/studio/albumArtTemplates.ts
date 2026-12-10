/**
 * 앨범아트 AI 템플릿 — 장르 12 × 분위기 4 = 48개.
 * 각 템플릿은 영어 프롬프트 조각이다(한국 배경·인물이 기본, 글자는 넣지 않는다).
 * 글자(제목·아티스트)는 AI 가 그리지 않고 「직접 만들기」에서 올린다 — 글자 오타를 막는다.
 * 이름은 우리가 지은 것이다(다른 서비스의 템플릿·상표 이름을 쓰지 않는다).
 */

export interface ArtMood { id: string; name: string; en: string }
export interface ArtGenre { id: string; label: string; base: string; moods: ArtMood[] }

export const ART_GENRES: ArtGenre[] = [
  { id: 'kpop', label: '케이팝', base: 'Glossy K-pop album cover, a young Korean idol in a styled editorial pose, polished studio fashion photography.', moods: [
    { id: 'pastel', name: '파스텔 데뷔', en: 'Soft pastel backdrop, dreamy bright lighting, sweet fresh mood.' },
    { id: 'neon', name: '네온 컴백', en: 'Neon magenta and cyan rim lighting, dark futuristic set, bold confident mood.' },
    { id: 'retro', name: '레트로 아이돌', en: 'Retro 2000s idol styling, film grain, warm flash photography, playful mood.' },
    { id: 'dark', name: '다크 콘셉트', en: 'Dramatic low-key lighting, black and silver palette, intense cinematic mood.' },
  ] },
  { id: 'ost', label: 'OST', base: 'Cinematic drama soundtrack cover, a lone figure in a Korean cityscape, film still composition.', moods: [
    { id: 'rain', name: '비 오는 골목', en: 'Rainy Seoul alley at night, reflections on wet asphalt, melancholic mood.' },
    { id: 'han', name: '한강 노을', en: 'Han River bank at golden hour, long shadows, warm nostalgic mood.' },
    { id: 'snow', name: '첫눈 정류장', en: 'First snow at a bus stop, soft street lamps, quiet romantic mood.' },
    { id: 'hanok', name: '고궁 사계', en: 'Traditional Korean palace courtyard, falling leaves, graceful solemn mood.' },
  ] },
  { id: 'latin', label: '라틴', base: 'Vibrant Latin pop album cover, sun-drenched street party feel, dancing couple silhouettes.', moods: [
    { id: 'summer', name: '한여름 파티', en: 'Saturated tropical colors, palm shadows, hot summer evening energy.' },
    { id: 'night', name: '밤의 살사', en: 'Warm string lights over a rooftop dance floor, deep reds and golds, sensual mood.' },
    { id: 'beach', name: '해변 리듬', en: 'Beach at sunset in turquoise and orange, relaxed carefree mood.' },
    { id: 'tile', name: '타일 골목', en: 'Colorful painted tile walls and balconies, bright midday light, joyful mood.' },
  ] },
  { id: 'hiphop', label: '힙합', base: 'Urban hip hop album cover, a Korean rapper in streetwear, gritty documentary photography.', moods: [
    { id: 'concrete', name: '콘크리트 새벽', en: 'Concrete underpass at dawn, cold blue light, raw determined mood.' },
    { id: 'gold', name: '골드 체인', en: 'Luxury gold accents, hard flash, black background, confident swagger.' },
    { id: 'graffiti', name: '그래피티 벽', en: 'Spray-painted wall in colorful abstract shapes (no letters), daytime grit, energetic mood.' },
    { id: 'night', name: '심야 편의점', en: 'Neon-lit 24-hour convenience store at night, wide lens, lonely cool mood.' },
  ] },
  { id: 'rnb', label: 'R&B', base: 'Smooth R&B album cover, intimate portrait of a Korean singer, soft cinematic bokeh.', moods: [
    { id: 'velvet', name: '벨벳 라운지', en: 'Velvet curtains, amber lamp glow, warm sensual mood.' },
    { id: 'midnight', name: '한밤의 창가', en: 'City lights through a window at midnight, deep blue tones, introspective mood.' },
    { id: 'silk', name: '실크 아침', en: 'White silk sheets and morning haze, pale golden light, tender mood.' },
    { id: 'purple', name: '보랏빛 도시', en: 'Violet and rose gradient sky over skyscrapers, dreamy slow mood.' },
  ] },
  { id: 'metal', label: '메탈', base: 'Heavy metal album cover, epic dark illustration style, dramatic scale and symmetry.', moods: [
    { id: 'storm', name: '폭풍 산정', en: 'Jagged mountain peak under a lightning storm, a lone warrior silhouette, apocalyptic mood.' },
    { id: 'ruin', name: '폐허의 성', en: 'Ruined gothic fortress wrapped in fog, cold steel palette, ominous mood.' },
    { id: 'fire', name: '불꽃의 의식', en: 'Ring of fire in a dark forest, embers rising, fierce ritual mood.' },
    { id: 'chrome', name: '크롬 기계', en: 'Chrome mechanical skull with cables, industrial reflections, cold menacing mood.' },
  ] },
  { id: 'rock', label: '록', base: 'Rock band album cover, raw live-photography look, Korean band members on stage or in a rehearsal room.', moods: [
    { id: 'garage', name: '차고 합주', en: 'Cluttered garage rehearsal, hanging bulb light, scrappy energetic mood.' },
    { id: 'stage', name: '무대 위 연기', en: 'Smoke and spotlights on a stage, silhouettes with guitars, powerful mood.' },
    { id: 'road', name: '국도 질주', en: 'Empty rural road at dusk, vintage car, free and restless mood.' },
    { id: 'film', name: '필름 인디', en: 'Grainy 35mm film look, faded colors, casual candid mood.' },
  ] },
  { id: 'electronic', label: '일렉트로닉', base: 'Electronic music album cover, abstract futuristic visual, clean geometric composition.', moods: [
    { id: 'wave', name: '파형의 바다', en: 'Flowing glowing sound-wave ribbons over deep blue, hypnotic mood.' },
    { id: 'laser', name: '레이저 클럽', en: 'Laser beams cutting through club haze, magenta and green, high energy.' },
    { id: 'grid', name: '네온 격자', en: 'Retro-futuristic neon grid horizon with a large sun, synthwave mood.' },
    { id: 'glass', name: '유리 입체', en: 'Translucent glass shapes with iridescent refraction, minimal calm mood.' },
  ] },
  { id: 'jazz', label: '재즈', base: 'Classic jazz album cover, elegant minimal composition, mid-century photographic look.', moods: [
    { id: 'club', name: '지하 재즈바', en: 'Dim underground jazz bar with a saxophonist silhouette, smoky amber light.' },
    { id: 'blue', name: '블루 아워', en: 'Piano by a window at blue hour, cool tones, contemplative mood.' },
    { id: 'cafe', name: '오후의 카페', en: 'Sunlit Seoul cafe table with coffee and vinyl records, relaxed mood.' },
    { id: 'bw', name: '흑백 사진첩', en: 'High-contrast black and white portrait of a musician, timeless mood.' },
  ] },
  { id: 'indie', label: '인디', base: 'Indie album cover, quiet personal moment captured on film, natural Korean everyday scenery.', moods: [
    { id: 'rooftop', name: '옥상 오후', en: 'Rooftop with laundry and distant apartments in soft afternoon light, wistful mood.' },
    { id: 'train', name: '완행열차', en: 'Window seat of a slow train passing green fields, drifting mood.' },
    { id: 'room', name: '작은 자취방', en: 'Small cozy studio room with fairy lights and a guitar, warm intimate mood.' },
    { id: 'sea', name: '겨울 바다', en: 'Empty winter beach in East Sea gray-blue tones, solitary quiet mood.' },
  ] },
  { id: 'folk', label: '포크', base: 'Folk and acoustic album cover, hand-crafted warm photography, natural textures.', moods: [
    { id: 'field', name: '들판의 기타', en: 'Acoustic guitar resting in a wildflower meadow, soft morning light.' },
    { id: 'autumn', name: '가을 산책', en: 'Ginkgo-lined Korean road in autumn, golden leaves, gentle nostalgic mood.' },
    { id: 'campfire', name: '모닥불 곁', en: 'Campfire gathering under stars, warm orange glow, friendly mood.' },
    { id: 'paper', name: '손그림 질감', en: 'Watercolor and crayon on textured paper, a small house and a tree, tender mood.' },
  ] },
  { id: 'pop', label: '팝', base: 'Modern pop album cover, bright expressive portrait of a young Korean artist, clean graphic styling.', moods: [
    { id: 'candy', name: '캔디 컬러', en: 'Bold candy-colored studio background, glossy highlights, playful mood.' },
    { id: 'sunset', name: '선셋 드라이브', en: 'Convertible on a coastal road at sunset, pink and orange sky, breezy mood.' },
    { id: 'mirror', name: '거울 속의 나', en: 'Surreal mirror reflections and soft shadows, stylish mysterious mood.' },
    { id: 'flower', name: '꽃다발 고백', en: 'Large bouquet of fresh flowers framing the face, soft natural light, romantic mood.' },
  ] },
]

export interface ArtTemplate { id: string; genreId: string; genreLabel: string; name: string; prompt: string }

export const NO_TEXT_TAIL = 'Square 1:1 composition. No text, no lettering, no logos, no watermark.'

export function buildTemplatePrompt(genre: ArtGenre, mood: ArtMood) {
  return `${genre.base} ${mood.en} ${NO_TEXT_TAIL}`
}

export const ART_TEMPLATES: ArtTemplate[] = ART_GENRES.flatMap((g) =>
  g.moods.map((m) => ({ id: `${g.id}-${m.id}`, genreId: g.id, genreLabel: g.label, name: m.name, prompt: buildTemplatePrompt(g, m) })),
)
