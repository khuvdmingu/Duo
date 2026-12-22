/*
 * 연말 트리 (12/23): 12월 1일부터 1월 7일까지 홈 무대 오른쪽 구석에 서는 큰 트리.
 * 친구들이 옆까지 걸어와 장식을 던져 달고(trim), 올려다보고(treegaze), 선물과 종을 만진다 (KiwiStage).
 * 방울을 다 달면 전구가 한꺼번에 번쩍인다. 1월 1일부터는 선물 더미 자리에 새해 숫자판이 선다.
 * 칸 자리: 21칸 × 25줄, 맨 아래 줄(24)이 땅. 그림은 fillRect 만 쓴다 (시안 판 scripts/char-sheet.mjs 도 같은 코드)
 */
export const TREE_W = 21
export const TREE_H = 25

/** 오늘 트리가 서는 날인지. 1월 1~7일은 'newyear'(새해 숫자판) */
export function yearTree(d = new Date()): 'xmas' | 'newyear' | null {
  // 시험용: 주소 뒤에 ?tree=xmas|newyear|off
  const forced = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('tree') : null
  if (forced === 'xmas' || forced === 'newyear') return forced
  if (forced === 'off') return null
  const m = d.getMonth() + 1
  if (m === 12) return 'xmas'
  return m === 1 && d.getDate() <= 7 ? 'newyear' : null
}

/** 방울 자리 (왼쪽 위 칸, 2×2) · 아래부터 찬다 */
export const BAUBLES: readonly (readonly [number, number])[] = [[3, 16], [15, 16], [9, 16], [5, 11], [14, 11], [12, 13], [6, 14], [9, 11], [7, 7], [11, 6]]
/** [밝은 칸, 본색, 그늘] */
export const BAUBLE_COLS: readonly (readonly [string, string, string])[] = [
  ['#FF9A8F', '#EF5350', '#B83C39'],
  ['#FFF1C9', '#FFD66B', '#E0A93A'],
  ['#D5ECFF', '#8CC4F2', '#5B97C9'],
  ['#FFD3E0', '#FF8FB1', '#D9688F'],
]
/** 처음부터 달려 있는 방울 수 (나머지는 친구들이 단다) */
export const TREE_START = 4

/** 장식 달기 시간표(초): 손에서 던짐 → 가지에 걸림 */
export const TRIM_THROW = 1.35
export const TRIM_LAND = 1.95

export interface TreeState {
  /** 달린 방울 수 */
  hung: number
  /** 전구가 한꺼번에 번쩍이는 남은 시간(초) */
  flash: number
  /** 방금 달린 자리에서 반짝 (남은 초) */
  pop: number
  /** 방울을 다 단 뒤 다시 비우기까지 남은 시간(초) */
  full: number
}
export const newTree = (): TreeState => ({ hung: TREE_START, flash: 0, pop: 0, full: 0 })

const LEAF = '#3FA35C'
const LEAF_L = '#73CB80'
const LEAF_D = '#2C8049'
const LEAF_DD = '#1F6138'
const SNOW = '#F4F8FF'
const GOLD = '#FFD66B'
const GOLD_D = '#E0A93A'
const RED = '#E2504C'
const RED_D = '#B83C39'

/** 잎: [줄, 왼 칸, 너비]. 세 층이고 층마다 아래로 갈수록 넓다 */
const LEAVES: readonly (readonly [number, number, number])[] = [
  [4, 10, 1], [5, 9, 3], [6, 8, 5], [7, 7, 7], [8, 6, 9],
  [9, 8, 5], [10, 7, 7], [11, 5, 11], [12, 4, 13],
  [13, 6, 9], [14, 5, 11], [15, 4, 13], [16, 3, 15], [17, 2, 17], [18, 1, 19],
]
/** 꼭대기 별 (잎과 같은 [줄, 왼 칸, 너비]) */
const STAR: readonly (readonly [number, number, number])[] = [[0, 10, 1], [1, 9, 3], [2, 7, 7], [3, 8, 5]]
/** 층 끝에 쌓인 눈 [칸, 줄, 너비] */
const SNOWS: readonly (readonly [number, number, number])[] = [[6, 8, 2], [13, 8, 1], [4, 12, 2], [15, 12, 2], [1, 18, 3], [18, 18, 2], [10, 18, 2]]
/** 꼬마전구 */
const LIGHTS: readonly (readonly [number, number])[] = [[9, 6], [10, 8], [13, 8], [8, 10], [12, 10], [7, 12], [12, 12], [10, 14], [15, 14], [5, 15], [13, 16], [7, 17], [17, 17], [4, 18], [13, 18]]
const LIGHT_COLS = ['#FFE98A', '#FF7B72', '#8FD3FF', '#FFB0E0'] as const
const LIGHT_OFF = ['#8C7A3A', '#8A4440', '#4C7590', '#8A5C7A'] as const

/** 3×5 숫자 */
const DIGIT_ROWS: readonly (readonly number[])[] = [
  [7, 5, 5, 5, 7], [2, 6, 2, 2, 7], [7, 1, 7, 4, 7], [7, 1, 7, 1, 7], [5, 5, 7, 1, 1],
  [7, 4, 7, 1, 7], [7, 4, 7, 5, 7], [7, 1, 1, 2, 2], [7, 5, 7, 5, 7], [7, 5, 7, 1, 7],
]

/** 트리 한 그루. (cx, ground) = 트리 가운데와 땅, cell = 한 칸 크기(px), t = 초, year = 새해 숫자판 (없으면 선물 더미) */
export function drawTree(c: CanvasRenderingContext2D, cx: number, ground: number, cell: number, s: TreeState, t: number, year?: number) {
  const x0 = Math.round(cx - (TREE_W / 2) * cell)
  const y0 = Math.round(ground) - TREE_H * cell
  const put = (col: number, row: number, w: number, h: number, color: string) => {
    c.fillStyle = color
    c.fillRect(x0 + Math.round(col * cell), y0 + Math.round(row * cell), Math.round(w * cell), Math.round(h * cell))
  }
  const flash = s.flash > 0
  // 은은한 빛: 잎 둘레로 두 겹 (번쩍일 땐 더 밝게, 평소엔 천천히 숨 쉰다)
  const glow = flash ? 0.17 : 0.075 + Math.sin(t * 1.6) * 0.02
  for (const pad of [3, 1]) for (const [r, l, w] of [...STAR, ...LEAVES]) put(l - pad, r, w + pad * 2, 1, `rgba(255,220,130,${glow.toFixed(3)})`)
  // 그루터기와 빨간 화분
  put(9, 19, 3, 2, '#8A5A3B')
  put(11, 19, 1, 2, '#6B4229')
  put(5, 20, 11, 1, GOLD)
  put(14, 20, 2, 1, GOLD_D)
  put(6, 21, 9, 4, RED)
  put(13, 21, 2, 4, RED_D)
  put(6, 24, 9, 1, RED_D)
  // 잎: 왼쪽 위는 밝게, 오른쪽과 층 바로 아래는 어둡게
  for (const [r, l, w] of LEAVES) {
    put(l, r, w, 1, LEAF)
    if (w >= 5) {
      put(l + 1, r, Math.floor(w / 4), 1, LEAF_L)
      put(l + w - Math.ceil(w / 4), r, Math.ceil(w / 4), 1, LEAF_D)
    }
    if (r === 9 || r === 13) put(l, r, w, 1, LEAF_DD)
  }
  for (const [col, r, w] of SNOWS) put(col, r, w, 1, SNOW)
  // 꼬마전구: 평소엔 셋 중 하나씩 쉬고, 번쩍일 땐 위에서 아래로 물결친다
  const beat = Math.floor(t * (flash ? 9 : 1.8))
  LIGHTS.forEach(([col, r], i) => {
    const on = flash ? (r + beat) % 4 !== 0 : (i + beat) % 3 !== 0
    const k = (i + (flash ? beat : 0)) % LIGHT_COLS.length
    if (on && flash) put(col - 1, r - 1, 3, 3, 'rgba(255,236,170,0.22)')
    put(col, r, 1, 1, on ? LIGHT_COLS[k] : LIGHT_OFF[k])
  })
  // 방울
  for (let i = 0; i < Math.min(s.hung, BAUBLES.length); i++) {
    const [col, r] = BAUBLES[i]
    bauble(put, col, r, i)
  }
  if (s.pop > 0 && s.hung > 0) {
    const [col, r] = BAUBLES[Math.min(s.hung, BAUBLES.length) - 1]
    const d = 2 + Math.floor((0.7 - s.pop) * 4)
    for (const [dc, dr] of [[-d, 0], [d + 1, 0], [0, -d], [1, d + 1], [-d + 1, -d + 1], [d, d]]) put(col + dc, r + dr, 1, 1, '#FFF6D0')
  }
  // 꼭대기 별
  for (const [r, l, w] of STAR) put(l, r, w, 1, GOLD)
  put(7, 4, 2, 1, GOLD_D)
  put(12, 4, 2, 1, GOLD_D)
  put(10, 1, 1, 2, '#FFF6D0')
  if (flash || Math.sin(t * 2.3) > 0.55) for (const [col, r] of flash && beat % 2 ? [[6, 0], [14, 0], [5, 3], [15, 3]] : [[5, 2], [15, 2], [7, 0], [13, 0]]) put(col, r, 1, 1, '#FFF6D0')
  if (year) return board(put, year)
  // 선물 더미
  put(15, 21, 6, 4, '#8CC4F2')
  put(15, 21, 6, 1, '#6AA5CF')
  put(17, 21, 2, 4, '#FFF8EA')
  put(16, 20, 2, 1, '#FFF8EA')
  put(18, 20, 2, 1, '#FFF8EA')
  put(1, 22, 5, 3, '#FF8FB1')
  put(1, 22, 5, 1, '#D9688F')
  put(3, 21, 1, 4, GOLD)
}

const bauble = (put: (c: number, r: number, w: number, h: number, color: string) => void, col: number, r: number, i: number) => {
  const [hi, mid, lo] = BAUBLE_COLS[i % BAUBLE_COLS.length]
  put(col, r, 2, 2, mid)
  put(col, r, 1, 1, hi)
  put(col + 1, r + 1, 1, 1, lo)
}

/** 새해 숫자판: 화분 앞에 선 빨간 판에 금빛 숫자 */
function board(put: (c: number, r: number, w: number, h: number, color: string) => void, year: number) {
  put(1, 17, 19, 8, GOLD_D)
  put(1, 17, 19, 7, RED)
  String(year).slice(-4).split('').forEach((d, i) => {
    DIGIT_ROWS[Number(d)].forEach((bits, r) => {
      for (let b = 0; b < 3; b++) if (bits & (4 >> b)) put(3 + i * 4 + b, 18 + r, 1, 1, '#FFE98A')
    })
  })
}

/** 던진 방울이 날아가는 중 (k = 0 손 → 1 가지). from = 손 자리(px) */
export function drawFlyingBauble(c: CanvasRenderingContext2D, cx: number, ground: number, cell: number, from: readonly [number, number], slot: number, k: number) {
  const [col, r] = BAUBLES[slot]
  const x1 = Math.round(cx - (TREE_W / 2) * cell) + col * cell
  const y1 = Math.round(ground) - (TREE_H - r) * cell
  const x = Math.round(from[0] + (x1 - from[0]) * k)
  const y = Math.round(from[1] + (y1 - from[1]) * k - Math.sin(k * Math.PI) * 4 * cell)
  bauble((a, b, w, h, color) => {
    c.fillStyle = color
    c.fillRect(x + a * cell, y + b * cell, w * cell, h * cell)
  }, 0, 0, slot)
}
