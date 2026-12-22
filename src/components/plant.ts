/*
 * 화분이 (12/8): 공부할수록 자라는 화분. 그림 파일 없이 칸(24×30)을 칠한다 (clawd.ts 와 같은 픽셀 방식).
 * - 가지부터 자란다: 씨앗 → 새싹 → 줄기 → 첫 가지 → 가지 뻗기 → 잎 차오름 → 풍성한 나무 → 꽃 핀 나무
 * - 잎은 둥근 뭉치를 겹치고 빛은 왼쪽 위에서 (명암 4단계), 줄기는 위로 갈수록 가늘다
 * - 화분에 얼굴: 눈은 세로 막대 그대로, 기분은 입으로 (사용자 12/8 「눈은 웃지 말고 입으로 웃게」)
 * - 목마름(2~3일)·시듦(4~6일)은 잎 색과 빠짐으로. 자라는 규칙은 srs/plant.ts
 * 앱(KiwiStage)과 시안 그림(scripts/plant-preview.mjs)이 같은 칸을 쓴다.
 * 12/12: 나무 종류 · 화분 모양 · 유약 무늬 · 장식 · 새 표정 · 새 몸짓 · 입체 옆면은 plantMore.ts 에 (여기선 이어 붙이기만)
 */
import {
  PLANT_ACT_NAME2,
  PLANT_ACT_SEC2,
  crown,
  deco,
  drawPlantAct2,
  extrude,
  faceEyes,
  kindPal,
  plantActPose2,
  potGlaze,
  potShape,
  roundBloom,
  usesRoundCrown,
  type PlantAct2,
  type PlantDeco,
  type PlantFace,
  type PlantKind,
  type PlantPose,
  type PotGlaze,
  type PotShape,
} from './plantMore'
export const PLANT_W = 24
export const PLANT_H = 30
export type PlantStage = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7
export const PLANT_STAGE_NAME = ['씨앗', '새싹', '줄기', '첫 가지', '가지 뻗기', '잎 차오름', '풍성한 나무', '꽃 핀 나무'] as const
export type PlantHealth = 'ok' | 'thirsty' | 'wilting'
export type PlantMood = 'sleep' | 'smile' | 'grin' | 'worried' | 'sad' | 'fired'

const LEAF = ['#9BDB86', '#62BF68', '#43994E', '#2F7540']
const THIRSTY = ['#C3D39A', '#9DB878', '#7A9A5C', '#5C7A45']
const DRY = ['#E6C77A', '#C9A45A', '#A07F3E', '#7E6230']
const BARK = ['#A77452', '#8A5A3B', '#6B4430']
const POT = ['#EE9563', '#D9774A', '#B85C33']
const SOIL = ['#7A5640', '#5C3F2E']
const BLOS = ['#FFE3EE', '#F59CBE']
const FACE = '#3a2420'
const SHINE = '#FFF8EA'
const SWEAT = '#8FD8FF'

/** 꾸미기 (12/8 시안): 화분 색 · 꽃 색 · 계절 */
export type PlantLook = {
  pot?: PlantPot
  flower?: PlantFlower
  season?: PlantSeason
  /** 12/12: 나무 종류 · 화분 모양 · 유약 무늬 · 장식(여럿) · 표정 덮어쓰기 · 입체 옆면 */
  kind?: PlantKind
  shape?: PotShape
  glaze?: PotGlaze
  deco?: PlantDeco[]
  face?: PlantFace
  depth?: boolean
  /** 깜빡임 박자 0·1 (꼬마전구) · 핀 꽃 수 0~9 (꽃이 퐁퐁) */
  tick?: number
  bloomN?: number
}
export type PlantPot = 'terra' | 'sky' | 'cream' | 'mint' | 'lavender' | 'lemon' | 'navy' | 'rose' | 'red'
export type PlantFlower = 'pink' | 'yellow' | 'sky' | 'white' | 'purple' | 'red' | 'orange'
export type PlantSeason = 'none' | 'spring' | 'summer' | 'autumn' | 'winter'
export const PLANT_POT_NAME: Record<PlantPot, string> = {
  terra: '테라코타',
  sky: '하늘 도자기',
  cream: '흰 도자기 줄무늬',
  mint: '민트',
  lavender: '라벤더',
  lemon: '레몬',
  navy: '남색 유약',
  rose: '장밋빛',
  red: '크리스마스 빨강',
}
export const PLANT_FLOWER_NAME: Record<PlantFlower, string> = { pink: '분홍 꽃', yellow: '노란 꽃', sky: '하늘 꽃', white: '흰 꽃', purple: '보라 꽃', red: '빨간 꽃', orange: '주황 꽃' }
export const PLANT_SEASON_NAME: Record<PlantSeason, string> = { none: '그대로', spring: '봄 꽃잎', summer: '여름 열매', autumn: '가을 단풍', winter: '겨울 눈' }
const POTS: Record<PlantPot, string[]> = {
  terra: POT,
  sky: ['#B5DDF5', '#8CC4E8', '#6AA5CF'],
  cream: ['#FFF8EA', '#F1E7D2', '#D9CBB0'],
  mint: ['#B8EBD3', '#8ED8B8', '#68BC9A'],
  lavender: ['#DDD0FF', '#B9A6F2', '#9482D6'],
  lemon: ['#FFF4B8', '#F6DC6B', '#D9B94A'],
  navy: ['#6F84D6', '#4C5FB8', '#36458F'],
  rose: ['#FFC9D6', '#F59CB4', '#D97792'],
  red: ['#F47C74', '#DB4540', '#AE302F'],
}
/** 유약 무늬에 쓰는 색 (화분 색마다 잘 보이는 것) */
const GLAZE: Record<PlantPot, string> = { terra: '#FFF3E0', sky: '#FFFFFF', cream: '#7F93D6', mint: '#FFFFFF', lavender: '#FFF8EA', lemon: '#E8913A', navy: '#F6C445', rose: '#FFF8EA', red: '#FFF8EA' }
const FLOWERS: Record<PlantFlower, string[]> = {
  pink: BLOS,
  yellow: ['#FFF4C2', '#F6C445'],
  sky: ['#E3F2FF', '#8CC4F2'],
  white: ['#FFFFFF', '#E9E3F0'],
  purple: ['#E9DDFB', '#B49AE8'],
  red: ['#FFB3B3', '#E8413C'],
  orange: ['#FFE0B3', '#FF9E3D'],
}
const AUTUMN = ['#F6C25B', '#E8913A', '#C9642E', '#9A4526']
const SNOW = ['#FFFFFF', '#E3EEF8']
const PETAL = '#FFD0E0'
const BERRY = ['#FF6B6B', '#D63E4A']

export type PlantCell = { x: number; y: number; c: string }
type Grid = Map<number, string>
const put = (g: Grid, x: number, y: number, c: string) => {
  if (x >= 0 && x < PLANT_W && y >= 0 && y < PLANT_H) g.set(y * PLANT_W + x, c)
}

function pot(g: Grid, kind: PlantPot = 'terra', shape: PotShape = 'classic', glaze: PotGlaze = 'plain') {
  const P = POTS[kind]
  if (shape !== 'classic') potShape(g, shape, P)
  else {
    for (let x = 7; x < 17; x++) put(g, x, 23, (x * 7) % 5 ? SOIL[0] : SOIL[1])
    for (let x = 6; x < 18; x++) put(g, x, 24, x <= 7 ? P[0] : x >= 17 ? P[2] : P[1])
    for (let y = 25; y < 29; y++) for (let x = 7; x < 17; x++) put(g, x, y, x === 8 && y < 28 ? P[0] : x === 16 ? P[2] : P[1])
    // 흰 도자기는 파란 줄 하나
    if (kind === 'cream' && glaze === 'plain') for (let x = 7; x < 17; x++) put(g, x, 28, '#7F93D6')
  }
  potGlaze(g, glaze, GLAZE[kind])
}

/** 줄기·가지: (x0,y0) 에서 (x1,y1) 까지 한 칸 굵기 선 */
function line(g: Grid, x0: number, y0: number, x1: number, y1: number, c = BARK[1]) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))
  for (let i = 0; i <= n; i++) put(g, Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), c)
}

/** 줄기: 아래는 두 칸(왼쪽 빛·오른쪽 그늘), 위로 가면 한 칸 */
function trunk(g: Grid, top: number, wideFrom: number) {
  for (let y = top; y <= 22; y++) {
    if (y >= wideFrom) {
      put(g, 11, y, BARK[0])
      put(g, 12, y, BARK[2])
    } else put(g, 12, y, BARK[1])
  }
  if (wideFrom <= 22) {
    put(g, 10, 22, BARK[1])
    put(g, 13, 22, BARK[2])
  }
}

/** 잎 뭉치: 원을 칸으로, 빛은 왼쪽 위. back 이면 한 단계 어둡게, holes 는 시들어 빠진 비율 */
function blob(g: Grid, cx: number, cy: number, r: number, pal: string[], back = false, holes = 0) {
  for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++)
    for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
      const dx = x - cx
      const dy = y - cy
      if (dx * dx + dy * dy > r * r + r * 0.6) continue
      if (holes && ((Math.floor(x / 2) * 37 + Math.floor(y / 2) * 91 + Math.floor(x / 2) * Math.floor(y / 2) * 13) % 100) / 100 < holes) continue
      const s = (dx * 0.6 + dy) / Math.max(1, r)
      let t = s < -0.5 ? 0 : s < 0.3 ? 1 : s < 0.85 ? 2 : 3
      if (back) t = Math.min(3, t + 1)
      put(g, x, y, pal[t])
    }
}

// 단계별 가지 (끝점) 와 잎 뭉치 — 가지가 먼저 뻗고, 그 끝에서 잎이 차오른다
const BR3: [number, number, number, number][] = [
  [12, 17, 9, 13],
  [12, 15, 15, 11],
]
const BR4: [number, number, number, number][] = [
  [11, 18, 7, 13],
  [8, 15, 6, 11],
  [12, 16, 16, 11],
  [15, 13, 18, 10],
  [12, 12, 10, 8],
  [12, 12, 14, 7],
]
const TIPS4: [number, number][] = [
  [7, 12],
  [6, 10],
  [16, 10],
  [18, 9],
  [10, 7],
  [14, 6],
  [12, 8],
]
const BIG: [number, number, number][] = [
  [6.5, 8, 4.0],
  [17.5, 7.5, 4.2],
  [12, 2.5, 4.2],
  [8.5, 4, 4.4],
  [15.5, 3.5, 4.4],
  [12, 7, 5.6],
  [9, 9.5, 3.6],
  [15, 9.5, 3.6],
]

/**
 * 화분 그림의 칸. sway 는 바람·춤에 흔들리는 정도(칸, 위로 갈수록 크게 기운다).
 */
export function plantCells(stage: PlantStage, health: PlantHealth, mood: PlantMood, blink = false, look: PlantLook = {}): PlantCell[] {
  const g: Grid = new Map()
  const kind = look.kind ?? 'round'
  const season = health === 'ok' ? (look.season ?? 'none') : 'none'
  const pal = health === 'wilting' ? DRY : health === 'thirsty' ? THIRSTY : kindPal(kind, stage, season === 'autumn' ? AUTUMN : LEAF, season === 'autumn')
  const BL = FLOWERS[look.flower ?? 'pink']
  const holes = health === 'wilting' ? 0.38 : 0
  const bloomN = look.bloomN ?? 9
  pot(g, look.pot, look.shape, look.glaze)
  if (stage === 0) {
    put(g, 11, 22, '#F3D9A4')
    put(g, 12, 22, '#E0B877')
    put(g, 11, 21, '#F3D9A4')
    put(g, 12, 21, '#C99A5B')
  } else if (stage === 1) {
    for (let y = 19; y <= 22; y++) put(g, 12, y, pal[1])
    for (const [x, y, t] of [[10, 18, 1], [11, 18, 0], [11, 19, 1], [13, 17, 0], [14, 17, 1], [13, 18, 1]] as const) put(g, x, y, pal[t])
  } else if (stage === 2) {
    // 줄기가 자라며 잎이 번갈아 난다
    for (let y = 14; y <= 22; y++) put(g, 12, y, y > 19 ? BARK[1] : pal[2])
    for (const [x, y, t] of [[13, 20, 1], [14, 19, 0], [11, 18, 1], [10, 17, 0], [13, 16, 1], [14, 15, 0], [11, 14, 1], [12, 13, 0], [13, 13, 1]] as const)
      put(g, x, y, pal[t])
  } else if (!usesRoundCrown(kind)) {
    // 12/12 다른 나무 (전나무·야자수·버드나무·분재·대나무·해바라기·몬스테라)
    crown(g, kind, stage, { pal, holes, BL, ok: health === 'ok', n: bloomN })
  } else if (stage === 3) {
    // 첫 가지: 줄기에서 가지 둘이 뻗고 끝에 잎 몇 장
    trunk(g, 11, 23)
    for (const [a, b, c2, d] of BR3) line(g, a, b, c2, d)
    blob(g, 9, 12, 1.4, pal, false, holes)
    blob(g, 15, 10, 1.4, pal, false, holes)
    blob(g, 12, 9.5, 1.6, pal, false, holes)
  } else if (stage === 4 || stage === 5) {
    // 가지 뻗기: 가지가 갈라진다. 잎 차오름: 같은 가지 끝에 잎 뭉치가 커진다 (가지는 사이로 보인다)
    trunk(g, 8, 17)
    for (const [a, b, c2, d] of BR4) line(g, a, b, c2, d)
    const r = stage === 4 ? 1.5 : 2.7
    TIPS4.forEach(([x, y], i) => blob(g, x, y, r, pal, stage === 5 && i % 3 === 0, holes))
  } else {
    // 풍성한 나무 (+꽃): 큰 뭉치 여덟, 뒤 셋은 어둡게. 아래쪽에 가지가 살짝 보인다
    trunk(g, 9, 14)
    line(g, 11, 13, 8, 10)
    line(g, 12, 12, 15, 9)
    BIG.forEach(([x, y, r], i) => blob(g, x, y, r, pal, i < 3, holes))
    // 꽃 (귤나무·사과나무는 열매, 벚나무는 흰 꽃). bloomN = 지금까지 핀 수
    if (stage === 7 && health === 'ok') for (const [x, y] of BLOOM_SPOTS.slice(0, bloomN)) roundBloom(g, kind, x, y, BL)
  }
  // 계절 (잎이 있는 단계부터): 봄 꽃잎 · 여름 열매 · 겨울 눈 (가을은 잎 색으로)
  if (stage >= 4 && season !== 'none' && season !== 'autumn') {
    const leaf = new Set(pal)
    if (season === 'winter') {
      // 잎 뭉치 맨 윗칸마다 눈
      for (let x = 0; x < PLANT_W; x++)
        for (let y = 0; y < 23; y++) {
          const c = g.get(y * PLANT_W + x)
          if (!c) continue
          if (leaf.has(c)) {
            put(g, x, y, SNOW[(x + y) % 3 ? 0 : 1])
            if (y + 1 < 23 && leaf.has(g.get((y + 1) * PLANT_W + x) ?? '') && x % 2) put(g, x, y + 1, SNOW[1])
          }
          break
        }
    } else {
      const spots = season === 'spring' ? [[6, 7], [15, 4], [10, 2], [17, 9], [8, 11], [13, 8], [11, 5], [19, 6]] : [[7, 9], [16, 8], [11, 6], [14, 11], [9, 4], [18, 5]]
      for (const [x, y] of spots) {
        if (!leaf.has(g.get(y * PLANT_W + x) ?? '')) continue
        if (season === 'spring') put(g, x, y, PETAL)
        else {
          put(g, x, y, BERRY[0])
          put(g, x, y + 1, BERRY[1])
        }
      }
    }
  }
  if (health === 'wilting' && stage >= 2)
    for (const [x, y, t] of [[4, 18, 1], [19, 20, 2], [5, 22, 0], [18, 14, 1]] as const) put(g, x, y, DRY[t])
  // 12/12: 입체 옆면 → 장식 → 얼굴
  if (look.depth) extrude(g)
  if (look.deco?.length) {
    const leaf = new Set(pal)
    // 전구·별·산타 모자·새는 잎이 차오른 뒤에만 (새싹에 별이 뜨지 않게)
    for (const d of look.deco) if (stage >= 4 || !(d === 'lights' || d === 'star' || d === 'santa' || d === 'bird')) deco(g, d, leaf, look.tick ?? 0)
  }
  // 크리스마스 트리는 꼭대기 별이 늘 있다 (장식에 별이나 산타 모자를 골랐으면 그것만)
  if (kind === 'xmas' && stage >= 4 && health === 'ok' && !look.deco?.some((d) => d === 'star' || d === 'santa')) deco(g, 'star', new Set(pal), look.tick ?? 0)
  face(g, mood, blink, look.face)
  const out: PlantCells = []
  g.forEach((c, k) => out.push({ x: k % PLANT_W, y: Math.floor(k / PLANT_W), c }))
  out.src = { stage, health, mood, blink, look }
  return out
}
/** 꽃 자리 아홉 (둥근 나무 꼴) */
const BLOOM_SPOTS: [number, number][] = [[7, 6], [16, 5], [12, 3], [9, 10], [15, 9], [18, 8], [5, 9], [11, 7], [13, 0]]
/** 그린 칸 + 무엇으로 그렸는지 (꽃이 퐁퐁 필 때 같은 모습을 꽃 수만 바꿔 다시 그린다) */
type PlantCells = PlantCell[] & { src?: { stage: PlantStage; health: PlantHealth; mood: PlantMood; blink: boolean; look: PlantLook } }

/**
 * 화분 얼굴: 입 없이 눈만 (Clawd 처럼). 기분은 눈 모양과 무대의 움직임(plantMotion)으로 나타낸다 (사용자 12/8)
 *   잠 = 감은 눈 + z · 평소 = 세로 막대(가끔 깜빡) · 기쁨 = Clawd 처럼 웃는 눈 ^ ^ · 지침(목마름) = 가늘게 뜬 눈
 *   시무룩(시듦) = 아래로 처진 눈 + 식은땀 · 의욕(되찾기) = 반짝 눈
 */
function face(g: Grid, mood: PlantMood, blink: boolean, over?: PlantFace) {
  const F = (x: number, y: number, c = FACE) => put(g, x, y, c)
  // 12/12 몸짓이 정한 표정 (잠·시무룩일 땐 그 얼굴 그대로)
  if (over && mood !== 'sleep' && mood !== 'sad' && !blink && faceEyes(g, over)) return
  if (mood === 'grin') {
    // Clawd 의 웃는 눈 (가운데가 한 칸 올라간 ^)
    for (const [x, y] of [[7, 26], [8, 25], [9, 26], [14, 26], [15, 25], [16, 26]] as const) F(x, y)
  } else if (blink && mood !== 'sleep' && mood !== 'sad') {
    for (const x of [7, 8, 9, 14, 15, 16]) F(x, 26)
  } else if (mood === 'sleep') {
    for (const x of [8, 9, 14, 15]) F(x, 26)
    for (const [x, y] of [[18, 20], [19, 20], [19, 21], [18, 22], [19, 22]] as const) put(g, x, y, SHINE)
  } else if (mood === 'worried') {
    F(8, 26)
    F(15, 26)
  } else if (mood === 'sad') {
    F(8, 26)
    F(8, 27)
    F(15, 26)
    F(15, 27)
    put(g, 17, 21, SWEAT)
    put(g, 17, 22, SWEAT)
    put(g, 18, 22, SWEAT)
  } else {
    // 눈은 바깥쪽(8·15칸)에 넓게
    F(8, 25)
    F(8, 26)
    F(15, 25)
    F(15, 26)
    if (mood === 'fired') {
      put(g, 8, 25, SHINE)
      put(g, 15, 25, SHINE)
    }
  }
}

/** 그림 맨 윗줄 (대사 자리 잡기) */
export function plantTop(cells: PlantCell[]): number {
  return cells.reduce((m, p) => Math.min(m, p.y), PLANT_H)
}

/** 기분에 따른 움직임 (t = 초). 입 대신 몸으로 감정을 보인다 */
export function plantMotion(mood: PlantMood, t: number): { sway: number; lift: number; sy: number; sparkle: boolean } {
  const breeze = Math.sin(t * 1.3) * 0.6
  switch (mood) {
    case 'grin': {
      // 신나서 폴짝: 1.6초마다 두 번 뛴다
      const u = (t % 1.6) / 1.6
      const hop = u < 0.5 ? Math.abs(Math.sin(u * 2 * Math.PI * 2)) : 0
      return { sway: breeze + Math.sin(t * 6) * 0.4 * hop, lift: hop * 2.2, sy: hop < 0.1 && u < 0.5 ? 0.93 : 1, sparkle: false }
    }
    case 'fired': {
      // 의욕: 통통 튀며 반짝
      const hop = Math.abs(Math.sin(t * Math.PI * 2.2))
      return { sway: Math.sin(t * 4.4) * 0.8, lift: hop * 1.4, sy: hop < 0.15 ? 0.94 : 1, sparkle: true }
    }
    case 'worried':
      // 지침: 축 처져서 느리게 흔들
      return { sway: Math.sin(t * 0.7) * 0.4, lift: 0, sy: 0.97, sparkle: false }
    case 'sad':
      // 시무룩: 움츠러들고 가끔 몸을 떤다
      return { sway: (t % 4) < 0.4 ? (Math.floor(t * 20) % 2 ? 0.5 : -0.5) : 0, lift: 0, sy: 0.94, sparkle: false }
    case 'sleep':
      // 숨: 천천히 부풀었다 줄었다
      return { sway: 0, lift: 0, sy: 1 + Math.sin(t * 1.6) * 0.025, sparkle: false }
    default:
      // 평소: 바람에 살랑, 가끔 한 번 폴짝
      return { sway: breeze, lift: (t % 5) < 0.35 ? Math.sin(((t % 5) / 0.35) * Math.PI) * 1.2 : 0, sy: 1, sparkle: false }
  }
}

/**
 * 무대에 그리기. (cx, ground) = 화분 바닥 가운데, cell = 한 칸 크기(px).
 * sway = 기울기(칸): 위로 갈수록 그만큼 옆으로 (화분은 그대로) · lift = 뜬 높이(칸) · sy = 세로로 눌림
 */
export function drawPlant(
  c: CanvasRenderingContext2D,
  cells: PlantCell[],
  cx: number,
  ground: number,
  cell: number,
  m: { sway?: number; lift?: number; sy?: number; sparkle?: boolean; t?: number; dx?: number; sx?: number } = {},
) {
  const sway = m.sway ?? 0
  const sy = m.sy ?? 1
  const base = ground - Math.round((m.lift ?? 0) * cell)
  // 12/12: 옆으로 옮김(dx, 칸) · 빙글(sx: 가로 배율, 0 을 지나면 뒤집힌다)
  const mid = Math.round(cx + (m.dx ?? 0) * cell)
  const x0 = Math.round(mid - (PLANT_W / 2) * cell)
  const h = Math.max(1, Math.round(cell * sy))
  const sx = m.sx ?? 1
  for (const p of cells) {
    const lean = p.y < 23 ? Math.round((sway * (23 - p.y)) / 23) : 0
    c.fillStyle = p.c
    if (sx === 1) c.fillRect(x0 + (p.x + lean) * cell, base - (PLANT_H - 1 - p.y) * h - h, cell, h)
    else {
      const a = (p.x + lean - PLANT_W / 2) * cell * sx
      const b = (p.x + lean + 1 - PLANT_W / 2) * cell * sx
      const xa = Math.round(mid + Math.min(a, b))
      c.fillRect(xa, base - (PLANT_H - 1 - p.y) * h - h, Math.max(1, Math.round(mid + Math.max(a, b)) - xa), h)
    }
  }
  if (m.sparkle) {
    // 되찾기 반짝이: 화분 둘레에서 깜빡
    const t = m.t ?? 0
    c.fillStyle = SHINE
    for (const [x, y, ph] of [[4, 20, 0], [20, 16, 1.3], [3, 12, 2.1], [21, 24, 0.7]] as const) {
      if (Math.sin(t * 5 + ph) < 0.3) continue
      const px = x0 + x * cell
      const py = base - (PLANT_H - 1 - y) * h - h
      c.fillRect(px, py, cell, cell)
      c.fillRect(px - cell, py, cell, cell)
      c.fillRect(px + cell, py, cell, cell)
      c.fillRect(px, py - cell, cell, cell)
      c.fillRect(px, py + cell, cell, cell)
    }
  }
}

/* ---------- 화분이 몸짓 시안 (12/8) ---------- */

export type PlantAct = 'stretch' | 'water' | 'butterfly' | 'groove' | 'shake' | 'sun' | 'doze' | 'bloom' | PlantAct2
export const PLANT_ACT_NAME: Record<PlantAct, string> = {
  stretch: '기지개',
  water: '물 받기',
  butterfly: '나비가 놀러 옴',
  groove: '음악에 까딱까딱',
  shake: '잎 털기 (잎 하나 떨어짐)',
  sun: '햇볕 쬐기',
  doze: '꾸벅꾸벅 졸기',
  bloom: '꽃이 퐁퐁 피기',
  ...PLANT_ACT_NAME2,
}
export const PLANT_ACT_SEC: Record<PlantAct, number> = { stretch: 2, water: 3, butterfly: 5, groove: 3.2, shake: 2.2, sun: 4, doze: 4, bloom: 3, ...PLANT_ACT_SEC2 }

/** 몸짓의 t초 째: 흔들림·뜸·눌림과 얼굴(mood·눈 감기), 덧그림 */
export function plantActPose(a: PlantAct, t: number): PlantPose {
  const T = PLANT_ACT_SEC[a]
  const u = Math.min(1, t / T)
  switch (a) {
    case 'stretch': {
      const k = Math.sin(u * Math.PI)
      return { sway: 0, lift: 0, sy: 1 + k * 0.1, mood: 'smile', blink: k > 0.4 }
    }
    case 'water':
      return { sway: Math.sin(t * 2) * 0.3, lift: 0, sy: 1 + Math.max(0, Math.sin(t * 3)) * 0.02, mood: u > 0.3 ? 'grin' : 'smile', blink: false }
    case 'butterfly':
      return { sway: Math.sin(t * 1.3) * 0.6, lift: 0, sy: 1, mood: 'smile', blink: (t % 2.5) < 0.12 }
    case 'groove': {
      const beat = Math.sin(t * Math.PI * 2.4)
      return { sway: beat * 1.6, lift: Math.max(0, beat) * 0.3, sy: 1 - Math.abs(beat) * 0.02, mood: 'grin', blink: false }
    }
    case 'shake':
      return { sway: u < 0.5 ? (Math.floor(t * 18) % 2 ? 1.4 : -1.4) : Math.sin(t * 2) * 0.4, lift: 0, sy: 1, mood: 'smile', blink: u < 0.5 }
    case 'sun':
      return { sway: Math.sin(t * 0.9) * 0.4 - 0.6, lift: 0, sy: 1.02, mood: 'smile', blink: true }
    case 'doze': {
      const nod = (t % 2) < 0.3 ? Math.sin(((t % 2) / 0.3) * Math.PI) : 0
      return { sway: -nod * 1.2, lift: 0, sy: 1 - nod * 0.04, mood: 'sleep', blink: true }
    }
    case 'bloom':
      return { sway: Math.sin(t * 1.3) * 0.4, lift: 0, sy: 1, mood: u > 0.85 ? 'grin' : 'smile', blink: false, bloomN: Math.floor(u * 10) }
    default:
      // 12/12 새 몸짓 (plantMore.ts)
      return plantActPose2(a, t)
  }
}

/** 덧그림: 물방울·나비·떨어지는 잎·해·z·음표. (cx, ground, cell) 은 drawPlant 와 같게 */
export function drawPlantAct(c: CanvasRenderingContext2D, a: PlantAct, t: number, cx: number, ground: number, cell: number, top = 0) {
  const x0 = Math.round(cx - (PLANT_W / 2) * cell)
  const Y = (y: number) => ground - (PLANT_H - y) * cell
  const dot = (x: number, y: number, col: string, w = 1, h = 1) => {
    c.fillStyle = col
    c.fillRect(Math.round(x0 + x * cell), Math.round(Y(y)), w * cell, h * cell)
  }
  switch (a) {
    case 'water':
      // 위에서 물방울이 떨어져 잎에 닿으면 반짝
      for (let i = 0; i < 5; i++) {
        const k = (t * 0.9 + i / 5) % 1
        const x = 6 + ((i * 7) % 13)
        const y = top - 4 + k * 8
        dot(x, y, SWEAT)
        if (k > 0.85) dot(x - 1, top + 1, SHINE)
      }
      break
    case 'butterfly': {
      const bx = 12 + Math.cos(t * 0.9) * 11
      const by = top + 2 + Math.sin(t * 1.8) * 4
      // 날개 2×2 둘이 접혔다 폈다 (몸은 세로 3칸)
      const flap = Math.floor(t * 7) % 2
      dot(bx, by - 1, '#3a2420', 1, 3)
      if (flap) {
        dot(bx - 2, by - 2, '#FFB347', 2, 2)
        dot(bx + 1, by - 2, '#FFB347', 2, 2)
        dot(bx - 1, by, '#F6C445')
        dot(bx + 1, by, '#F6C445')
      } else {
        dot(bx - 1, by - 2, '#FFB347', 1, 3)
        dot(bx + 1, by - 2, '#FFB347', 1, 3)
      }
      break
    }
    case 'shake': {
      const k = Math.min(1, Math.max(0, (t - 0.6) / 1.6))
      if (k > 0 && k < 1) dot(16 + Math.sin(k * 9) * 2, top + 4 + k * (22 - top - 4), LEAF[1], 2, 1)
      break
    }
    case 'sun': {
      dot(1, top - 3, '#F6C445', 3, 3)
      if (Math.floor(t * 2) % 2) {
        dot(0, top - 5, '#F6C445')
        dot(4, top - 4, '#F6C445')
        dot(-1, top - 1, '#F6C445')
      }
      break
    }
    case 'doze':
      for (let i = 0; i < 2; i++) {
        const k = (t / 2.4 + i / 2) % 1
        const x = 18 + i
        const y = 20 - k * 8
        if (k > 0.8) continue
        dot(x, y, SHINE, 3, 1)
        dot(x + 1, y + 1, SHINE)
        dot(x, y + 2, SHINE, 3, 1)
      }
      break
    case 'groove':
      for (let i = 0; i < 2; i++) {
        const k = (t / 1.6 + i / 2) % 1
        const x = i ? 19 : 3
        const y = top + 4 - k * 6
        dot(x + 1, y, SHINE, 1, 3)
        dot(x + 2, y, SHINE)
        dot(x, y + 2, SHINE, 2, 1)
      }
      break
    case 'stretch':
    case 'bloom':
      break
    default:
      // 12/12 새 몸짓의 덧그림 (plantMore.ts)
      drawPlantAct2(dot, a, t, top)
  }
}

/** 꽃이 퐁퐁: 꽃 핀 나무의 꽃(열매)을 n 개까지만 (0~9). 같은 모습을 꽃 수만 바꿔 다시 그린다 */
export function plantBloomCells(cells: PlantCell[], n: number, look: PlantLook = {}): PlantCell[] {
  const src = (cells as PlantCells).src
  if (src) return plantCells(src.stage, src.health, src.mood, src.blink, { ...src.look, bloomN: n })
  const BL = FLOWERS[look.flower ?? 'pink']
  const flower = new Set(BL)
  const spots = [[7, 6], [16, 5], [12, 3], [9, 10], [15, 9], [18, 8], [5, 9], [11, 7], [13, 0]]
  const hide = new Set(spots.slice(n).flatMap(([x, y]) => [`${x},${y}`, `${x + 1},${y}`, `${x},${y - 1}`]))
  const leaf = cells.find((p) => LEAF.includes(p.c))?.c ?? LEAF[1]
  return cells.map((p) => (flower.has(p.c) && hide.has(`${p.x},${p.y}`) ? { ...p, c: leaf } : p))
}
