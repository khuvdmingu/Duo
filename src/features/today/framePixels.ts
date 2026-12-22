/*
 * 「몇 년 전 오늘」 틀을 칸으로 그린다. 규칙은 docs/handoff/on-this-day.md 「픽셀 틀 규칙」.
 * 단위는 반 칸(홈 친구 한 칸의 절반): 큰 모양은 두 반 칸씩, 손잡이나 톱니 같은 작은 것만 반 칸으로 (12/23)
 * - 방송과 미디어: 그 일이 있던 때의 텔레비전 (나무 → 색 브라운관 → 얇은 화면)
 * - 역사적 사건: 기념우표. 색은 날마다 다르고 그날 날짜의 소인이 찍힌다
 */

/** 반 칸의 크기. 두 반 칸이 홈 무대의 Clawd 한 칸(3.5px)이고, 폰 화면 점에 딱 맞게 맞춘다 (칸마다 굵기가 달라지지 않게) */
export const halfPx = (dpr: number, size = 1.75) => Math.max(1, Math.round(size * dpr)) / dpr

export interface Ink {
  fill: string
  d: string
  opacity?: number
}
export interface Frame {
  w: number
  h: number
  /** 사진 자리 */
  hole: { x: number; y: number; w: number; h: number }
  /** 칸마다 색. '' 은 아무것도 없는 곳, ' ' 는 사진이 보이는 구멍 */
  cells: string[][]
  /** 사진이 없거나 못 받았을 때 구멍의 바탕 */
  back: string
  ink: Ink[]
  /** 유리에 비친 빛과 그늘 (텔레비전만) */
  glass: Ink[]
  /** 소인 (우표만): 따로 그려서 나중에 찍힌다 */
  mark?: Ink[]
}

const HOLE = ' '

/* ---------- 칸 판 ---------- */
function board(w: number, h: number) {
  const a: string[][] = Array.from({ length: h }, () => Array<string>(w).fill(''))
  const set = (x: number, y: number, c: string) => {
    if (y >= 0 && y < h && x >= 0 && x < w) a[y][x] = c
  }
  const rect = (x: number, y: number, bw: number, bh: number, c: string) => {
    for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) set(x + i, y + j, c)
  }
  /** 모서리를 계단으로 깎은 네모. cut[i] = 위아래 끝에서 i째 줄이 안으로 들어간 칸 */
  const box = (x: number, y: number, bw: number, bh: number, cut: readonly number[], c: string) => {
    for (let j = 0; j < bh; j++) {
      const k = cut[Math.min(j, bh - 1 - j)] ?? 0
      rect(x + k, y + j, bw - k * 2, 1, c)
    }
  }
  /** 색 계단으로 두께를 준 네모: 윤곽을 따라 위와 왼쪽은 밝게, 오른쪽과 아래는 어둡게. ramp[4] 가 바탕 */
  const solid = (x: number, y: number, bw: number, bh: number, cut: readonly number[], ramp: readonly string[]) => {
    const inside = (i: number, j: number) => {
      const k = cut[Math.min(j, bh - 1 - j)] ?? 0
      return j >= 0 && j < bh && i >= k && i < bw - k
    }
    for (let j = 0; j < bh; j++) {
      for (let i = 0; i < bw; i++) {
        if (!inside(i, j)) continue
        const level = !inside(i, j + 1) ? 2 : !inside(i, j + 3) ? 3 : !inside(i, j - 1) ? 6 : !inside(i + 1, j) || !inside(i + 2, j) ? 3 : !inside(i, j - 2) || !inside(i - 1, j) ? 5 : 4
        set(x + i, y + j, ramp[level])
      }
    }
  }
  return { a, set, rect, box, solid }
}
type Board = ReturnType<typeof board>

/** 같은 색 칸을 가로로 이어 색마다 path 하나로 */
function paths(cells: string[][]): Ink[] {
  const d = new Map<string, string>()
  cells.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      let n = 1
      while (row[x + n] === row[x]) n++
      if (row[x] && row[x] !== HOLE) d.set(row[x], (d.get(row[x]) ?? '') + `M${x} ${y}h${n}v1h-${n}z`)
      x += n
    }
  })
  return [...d].map(([fill, path]) => ({ fill, d: path }))
}
const run = (x: number, y: number, w: number) => `M${x} ${y}h${w}v1h-${w}z`

/* ---------- 색 ---------- */
/** 재료마다 어두운 색에서 밝은 색까지 일곱 계단: 어두울수록 보라 쪽, 밝을수록 노랑 쪽 */
export const RAMPS = {
  wood: ['#2a1a26', '#4e2a2e', '#7a4032', '#a5603a', '#cd8a4c', '#ecbd78', '#fbe6b4'],
  coral: ['#3c0425', '#6c0433', '#9c1b38', '#c8443a', '#e8734b', '#faa572', '#fed5b3'],
  mint: ['#002335', '#00414e', '#066365', '#178a77', '#5bac90', '#95cbac', '#cbe6cf'],
  sky: ['#1d193c', '#28346a', '#2b5695', '#2d7db9', '#4ca4d4', '#7dc8e6', '#b8e7f3'],
  mustard: ['#3c0b10', '#661c02', '#854100', '#a36900', '#c3902a', '#d8b86e', '#eadeb2'],
} as const
const SLATE = ['#15151f', '#252530', '#393945', '#545460', '#737380', '#9797a5']
const LED = '#ff6a55'

/* ---------- 텔레비전 ---------- */
export type TvStyle = 'wood' | 'color' | 'thin'
/** 그 일이 있던 때의 텔레비전. 텔레비전이 없던 때는 가장 오래된 것으로 */
export const tvStyle = (year: number): TvStyle => (year < 1970 ? 'wood' : year < 2000 ? 'color' : 'thin')

const TV_COLORS = ['coral', 'mint', 'sky', 'mustard'] as const
/** 날마다 다르게, 같은 날은 늘 같게 */
const pick = <T,>(list: readonly T[], day: string, year: number): T => {
  let n = year
  for (const c of day) n = (n * 31 + c.charCodeAt(0)) % 9973
  return list[n % list.length]
}

/** 동그란 손잡이: 8 반 칸. 가리키는 금은 두 칸 굵기 */
function knob(g: Board, x: number, y: number, rim: string, face: readonly [string, string, string]) {
  g.box(x, y + 1, 8, 8, [2, 1], rim)
  g.box(x, y, 8, 8, [2, 1], face[1])
  g.box(x, y, 8, 5, [2, 1], face[2])
  g.box(x + 1, y + 1, 7, 7, [2, 1], face[1])
  g.rect(x + 3, y + 1, 2, 4, face[0])
}

/** 브라운관 유리: 안쪽 그늘, 가는 가로줄, 왼쪽 위에 비친 빛 */
function tube(cells: string[][], hole: Frame['hole']): Ink[] {
  const on = (x: number, y: number) => cells[y]?.[x] === HOLE
  let [shade, lines, glare] = ['', '', '']
  for (let y = hole.y; y < hole.y + hole.h; y++) {
    for (let x = hole.x; x < hole.x + hole.w; x++) {
      if (!on(x, y)) continue
      if (!on(x - 1, y) || !on(x, y - 1) || !on(x - 2, y) || !on(x, y - 2)) shade += run(x, y, 1)
      if (y % 2) lines += run(x, y, 1)
      // 비스듬한 빛 두 줄
      const k = Math.floor((x - hole.x) / 2) + Math.floor((y - hole.y) / 2)
      const near = y - hole.y > 2 && y - hole.y < 17 && x - hole.x > 2
      if (near && ((k >= 7 && k <= 9) || k === 11)) glare += run(x, y, 1)
    }
  }
  return [
    { fill: '#000', opacity: 0.1, d: lines },
    { fill: '#0b0713', opacity: 0.42, d: shade },
    { fill: '#fff', opacity: 0.2, d: glare },
  ]
}

function woodTv(): Frame {
  const W = RAMPS.wood
  const g = board(70, 54)
  // 벌어진 다리
  for (let j = 0; j < 9; j++) {
    const out = Math.floor(j / 3)
    const w = 5 - Math.floor(j / 4)
    g.rect(10 - out, 45 + j, w, 1, W[2])
    g.rect(10 - out, 45 + j, 2, 1, W[3])
    g.rect(60 + out - w, 45 + j, w, 1, W[1])
    g.rect(60 + out - w, 45 + j, 2, 1, W[2])
  }
  g.solid(0, 0, 70, 47, [2, 1], W)
  // 나뭇결
  for (const [x, y, w] of [[8, 2, 14], [30, 3, 18], [54, 2, 10], [4, 43, 20], [34, 42, 12], [50, 43, 14]]) g.rect(x, y, w, 1, W[3])
  // 놋쇠 테두리와 둥근 화면
  g.box(3, 4, 50, 39, [5, 4, 3, 2, 1], W[1])
  g.box(3, 4, 49, 38, [5, 4, 3, 2, 1], W[6])
  g.box(4, 5, 48, 37, [5, 4, 3, 2, 1], W[5])
  g.box(5, 6, 46, 35, [5, 4, 3, 2, 1], W[0])
  g.box(6, 7, 44, 33, [5, 4, 3, 2, 1], HOLE)
  // 손잡이 둘과 천을 씌운 스피커
  g.box(55, 4, 12, 39, [1], W[2])
  g.box(56, 5, 11, 38, [1], W[3])
  knob(g, 57, 6, W[0], [W[1], W[5], W[6]])
  knob(g, 57, 17, W[0], [W[1], W[5], W[6]])
  g.rect(57, 28, 8, 13, W[1])
  for (let x = 58; x < 65; x += 2) g.rect(x, 28, 1, 13, W[4])
  const hole = { x: 6, y: 7, w: 44, h: 33 }
  return { w: 70, h: 54, hole, cells: g.a, back: '#5b6b70', ink: paths(g.a), glass: tube(g.a, hole) }
}

function colorTv(ramp: readonly string[]): Frame {
  const g = board(70, 52)
  // 발
  for (const x of [9, 47]) {
    g.rect(x, 46, 14, 3, ramp[2])
    g.rect(x + 2, 49, 10, 2, ramp[1])
    g.rect(x + 2, 51, 10, 1, ramp[0])
  }
  g.solid(0, 0, 70, 48, [5, 3, 2, 1], ramp)
  // 안으로 들어간 화면 자리
  g.box(2, 3, 54, 42, [4, 3, 2, 1], ramp[6])
  g.box(2, 3, 53, 41, [4, 3, 2, 1], ramp[2])
  g.box(3, 4, 52, 40, [4, 3, 2, 1], SLATE[2])
  g.box(3, 4, 51, 39, [4, 3, 2, 1], SLATE[1])
  g.box(6, 6, 46, 34, [5, 3, 2, 1, 1], HOLE)
  // 화면 아래: 세 가지 색 띠와 켜짐 불
  g.rect(9, 41, 4, 1, '#f2675a')
  g.rect(13, 41, 4, 1, '#f4c651')
  g.rect(17, 41, 4, 1, '#58b9a8')
  g.rect(47, 41, 3, 1, LED)
  // 손잡이 둘과 스피커
  knob(g, 59, 6, ramp[1], [ramp[1], '#ece0c4', '#fff8e4'])
  knob(g, 59, 17, ramp[1], [ramp[1], '#ece0c4', '#fff8e4'])
  for (let i = 0; i < 5; i++) {
    g.rect(59, 29 + i * 3, 8, 1, ramp[1])
    g.rect(59, 30 + i * 3, 8, 1, ramp[5])
  }
  const hole = { x: 6, y: 6, w: 46, h: 34 }
  return { w: 70, h: 52, hole, cells: g.a, back: '#3f4f86', ink: paths(g.a), glass: tube(g.a, hole) }
}

function thinTv(): Frame {
  const g = board(70, 51)
  // 받침
  g.rect(31, 44, 8, 4, SLATE[2])
  g.rect(31, 44, 2, 4, SLATE[3])
  g.box(20, 48, 30, 3, [1], SLATE[2])
  g.box(20, 48, 30, 1, [1], SLATE[4])
  // 얇은 테두리
  g.box(0, 0, 70, 45, [2, 1], SLATE[0])
  g.box(0, 0, 70, 44, [2, 1], SLATE[4])
  g.box(1, 1, 69, 43, [2, 1], SLATE[1])
  g.rect(2, 2, 66, 39, HOLE)
  g.rect(33, 42, 4, 1, '#8ea2ff')
  const hole = { x: 2, y: 2, w: 66, h: 39 }
  // 넓은 유리에 비스듬히 비친 옅은 빛
  let sheen = ''
  for (let y = 0; y < hole.h; y++) {
    const x = 60 - Math.floor(y / 2) * 2
    if (x > 0) sheen += run(hole.x + x - 16, hole.y + y, 12) + run(hole.x + x, hole.y + y, 4)
  }
  return { w: 70, h: 51, hole, cells: g.a, back: '#2c3566', ink: paths(g.a), glass: [{ fill: '#fff', opacity: 0.09, d: sheen }] }
}

export function tvFrame(year: number, day: string): Frame {
  const s = tvStyle(year)
  return s === 'wood' ? woodTv() : s === 'thin' ? thinTv() : colorTv(RAMPS[pick(TV_COLORS, day, year)])
}

/* ---------- 숫자 ---------- */
/** 3 x 5 칸 숫자 (우표의 연도와 소인의 날짜) */
const GLYPH: Record<string, string[]> = {
  0: ['###', '# #', '# #', '# #', '###'],
  1: ['## ', ' # ', ' # ', ' # ', '###'],
  2: ['###', '  #', '###', '#  ', '###'],
  3: ['###', '  #', '###', '  #', '###'],
  4: ['# #', '# #', '###', '  #', '  #'],
  5: ['###', '#  ', '###', '  #', '###'],
  6: ['###', '#  ', '###', '# #', '###'],
  7: ['###', '  #', '  #', '  #', '  #'],
  8: ['###', '# #', '###', '# #', '###'],
  9: ['###', '# #', '###', '  #', '###'],
}
/** 숫자를 칸 그림으로. n = 한 칸의 크기(반 칸 수). 숫자 하나는 3칸, 사이는 1칸 */
export const digitsW = (s: string, n: number) => (s.length * 4 - 1) * n
export function digits(s: string, x: number, y: number, n: number): string {
  let d = ''
  ;[...s].forEach((c, i) =>
    GLYPH[c].forEach((row, r) => {
      for (const m of row.matchAll(/#+/g)) d += `M${x + (i * 4 + m.index) * n} ${y + r * n}h${m[0].length * n}v${n}h-${m[0].length * n}z`
    }),
  )
  return d
}

/* ---------- 우표 ---------- */
/** 우표 잉크: [진한 색, 가운데, 옅은 색]. 날마다 하나 */
export const STAMP_INKS = [
  ['#27407f', '#3f62ad', '#b9cbe8'],
  ['#0f5a57', '#23827a', '#b5dbd0'],
  ['#96342f', '#c4533f', '#f0c3a8'],
  ['#5f3468', '#8a5293', '#dcc2df'],
  ['#4c5a1f', '#74852f', '#d5dba8'],
] as const
const PAPER = ['#a2938c', '#d9cbb4', '#fbf5e6', '#fffdf6']
/** 연도의 왼쪽 위와 숫자 한 칸 (반 칸 수) */
export const YEAR_AT = { x: 6, y: 47, n: 2 }
/** 소인의 가운데와 반지름 */
export const MARK = { x: 53, y: 50, r: 9 }

export function stampFrame(year: number, day: string): Frame {
  const [dark, mid, pale] = pick(STAMP_INKS, day, year)
  // 가장자리는 여섯 반 칸마다 반원 구멍 하나: 톱니 3, 구멍 3
  const [w, h] = [69, 63]
  const g = board(w, h)
  g.rect(0, 0, w, h, PAPER[2])
  g.rect(0, 0, w, 3, PAPER[3])
  g.rect(0, 0, 3, h, PAPER[3])
  g.rect(w - 3, 1, 3, h - 1, PAPER[1])
  g.rect(1, h - 3, w - 1, 3, PAPER[1])
  g.rect(w - 1, 1, 1, h - 1, PAPER[0])
  g.rect(1, h - 1, w - 1, 1, PAPER[0])
  for (let k = 3; k < w; k += 6) {
    for (const [y, n] of [[0, 0], [h - 1, 0], [1, 1], [h - 2, 1]] as const) g.rect(k + n, y, 3 - n * 2, 1, '')
  }
  for (let k = 3; k < h; k += 6) {
    for (const [x, n] of [[0, 0], [w - 1, 0], [1, 1], [w - 2, 1]] as const) g.rect(x, k + n, 1, 3 - n * 2, '')
  }
  // 그림 칸: 잉크 테두리
  g.rect(5, 5, 59, 38, dark)
  g.rect(5, 5, 59, 1, mid)
  g.rect(5, 5, 1, 38, mid)
  const hole = { x: 6, y: 6, w: 57, h: 36 }
  g.rect(hole.x, hole.y, hole.w, hole.h, HOLE)
  const ink = paths(g.a)
  // 연도: 한 반 칸 아래에 옅은 그림자
  const y = String(year)
  ink.push({ fill: pale, d: digits(y, YEAR_AT.x + 1, YEAR_AT.y + 1, YEAR_AT.n) }, { fill: dark, d: digits(y, YEAR_AT.x, YEAR_AT.y, YEAR_AT.n) })

  // 소인: 동그라미 안에 달과 날. 사진 아랫단에 조금 걸치게 찍되 날짜는 종이 위에 온다
  const { x: cx, y: cy, r } = MARK
  let ring = ''
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      const q = Math.hypot(i, j)
      if (q <= r + 0.3 && q > r - 0.75) ring += run(cx + i, cy + j, 1)
    }
  }
  const [m, dd] = day.split('-')
  const stamp = digits(m, cx - 3, cy - 6, 1) + digits(dd, cx - 3, cy + 1, 1)
  return { w, h, hole, cells: g.a, back: pale, ink, glass: [], mark: [{ fill: '#2b2440', opacity: 0.86, d: ring + stamp }] }
}
