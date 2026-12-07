/*
 * 화분이 (12/8): 공부할수록 자라는 화분. 그림 파일 없이 칸(24×30)을 칠한다 (clawd.ts 와 같은 픽셀 방식).
 * - 가지부터 자란다: 씨앗 → 새싹 → 줄기 → 첫 가지 → 가지 뻗기 → 잎 차오름 → 풍성한 나무 → 꽃 핀 나무
 * - 잎은 둥근 뭉치를 겹치고 빛은 왼쪽 위에서 (명암 4단계), 줄기는 위로 갈수록 가늘다
 * - 화분에 얼굴: 눈은 세로 막대 그대로, 기분은 입으로 (사용자 12/8 「눈은 웃지 말고 입으로 웃게」)
 * - 목마름(2~3일)·시듦(4~6일)은 잎 색과 빠짐으로. 자라는 규칙은 srs/plant.ts
 * 앱(KiwiStage)과 시안 그림(scripts/plant-preview.mjs)이 같은 칸을 쓴다.
 */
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

export type PlantCell = { x: number; y: number; c: string }
type Grid = Map<number, string>
const put = (g: Grid, x: number, y: number, c: string) => {
  if (x >= 0 && x < PLANT_W && y >= 0 && y < PLANT_H) g.set(y * PLANT_W + x, c)
}

function pot(g: Grid) {
  for (let x = 7; x < 17; x++) put(g, x, 23, (x * 7) % 5 ? SOIL[0] : SOIL[1])
  for (let x = 6; x < 18; x++) put(g, x, 24, x <= 7 ? POT[0] : x >= 17 ? POT[2] : POT[1])
  for (let y = 25; y < 29; y++) for (let x = 7; x < 17; x++) put(g, x, y, x === 8 && y < 28 ? POT[0] : x === 16 ? POT[2] : POT[1])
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
export function plantCells(stage: PlantStage, health: PlantHealth, mood: PlantMood, blink = false): PlantCell[] {
  const g: Grid = new Map()
  const pal = health === 'wilting' ? DRY : health === 'thirsty' ? THIRSTY : LEAF
  const holes = health === 'wilting' ? 0.38 : 0
  pot(g)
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
    if (stage === 7 && health === 'ok')
      for (const [x, y] of [[7, 6], [16, 5], [12, 3], [9, 10], [15, 9], [18, 8], [5, 9], [11, 7], [13, 0]] as const) {
        put(g, x, y, BLOS[1])
        put(g, x + 1, y, BLOS[1])
        put(g, x, y - 1, BLOS[0])
      }
  }
  if (health === 'wilting' && stage >= 2)
    for (const [x, y, t] of [[4, 18, 1], [19, 20, 2], [5, 22, 0], [18, 14, 1]] as const) put(g, x, y, DRY[t])
  face(g, mood, blink)
  const out: PlantCell[] = []
  g.forEach((c, k) => out.push({ x: k % PLANT_W, y: Math.floor(k / PLANT_W), c }))
  return out
}

/**
 * 화분 얼굴: 입 없이 눈만 (Clawd 처럼). 기분은 눈 모양과 무대의 움직임(plantMotion)으로 나타낸다 (사용자 12/8)
 *   잠 = 감은 눈 + z · 평소 = 세로 막대(가끔 깜빡) · 기쁨 = Clawd 처럼 웃는 눈 ^ ^ · 지침(목마름) = 가늘게 뜬 눈
 *   시무룩(시듦) = 아래로 처진 눈 + 식은땀 · 의욕(되찾기) = 반짝 눈
 */
function face(g: Grid, mood: PlantMood, blink: boolean) {
  const F = (x: number, y: number, c = FACE) => put(g, x, y, c)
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
export function drawPlant(c: CanvasRenderingContext2D, cells: PlantCell[], cx: number, ground: number, cell: number, m: { sway?: number; lift?: number; sy?: number; sparkle?: boolean; t?: number } = {}) {
  const sway = m.sway ?? 0
  const sy = m.sy ?? 1
  const base = ground - Math.round((m.lift ?? 0) * cell)
  const x0 = Math.round(cx - (PLANT_W / 2) * cell)
  const h = Math.max(1, Math.round(cell * sy))
  for (const p of cells) {
    const lean = p.y < 23 ? Math.round((sway * (23 - p.y)) / 23) : 0
    c.fillStyle = p.c
    c.fillRect(x0 + (p.x + lean) * cell, base - (PLANT_H - 1 - p.y) * h - h, cell, h)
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
