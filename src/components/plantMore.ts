/*
 * 화분이 더하기 (12/12): 나무 종류 · 화분 모양 · 장식 · 새 표정 · 새 몸짓 · 입체 옆면.
 * plant.ts 가 이어 붙여 쓴다 (여기선 plant.ts 의 타입만 빌린다). 칸은 plant.ts 와 같은 24×30:
 *   흙 23줄 · 화분 테 24줄 · 화분 몸 25~28줄 (얼굴 눈은 8·15칸 25~26줄) · 줄기 밑동 11~12칸
 */
import { FONT, back, ease, hop, seg } from './motionKit'
import { shadeOf } from './clawdLooks'

const W = 24
const H = 30
export type Grid = Map<number, string>
const put = (g: Grid, x: number, y: number, c: string) => {
  if (x >= 0 && x < W && y >= 0 && y < H) g.set(y * W + x, c)
}
const has = (g: Grid, x: number, y: number) => g.has(y * W + x)
function line(g: Grid, x0: number, y0: number, x1: number, y1: number, c: string) {
  const n = Math.max(1, Math.abs(x1 - x0), Math.abs(y1 - y0))
  for (let i = 0; i <= n; i++) put(g, Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), c)
}
/** 잎 뭉치 (타원): 빛은 왼쪽 위, holes = 시들어 빠진 비율 */
function pad(g: Grid, cx: number, cy: number, rx: number, ry: number, pal: string[], holes = 0, back2 = false) {
  for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++)
    for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
      const dx = (x - cx) / rx
      const dy = (y - cy) / ry
      if (dx * dx + dy * dy > 1.12) continue
      if (holes && ((Math.floor(x / 2) * 37 + Math.floor(y / 2) * 91 + Math.floor(x / 2) * Math.floor(y / 2) * 13) % 100) / 100 < holes) continue
      const s = dx * 0.6 + dy
      let t = s < -0.5 ? 0 : s < 0.3 ? 1 : s < 0.85 ? 2 : 3
      if (back2) t = Math.min(3, t + 1)
      put(g, x, y, pal[t])
    }
}

const BARK = ['#A77452', '#8A5A3B', '#6B4430']
const SHINE = '#FFF8EA'
const FACE = '#3a2420'
const PINK = '#FF8FB1'
const RED = '#E2504C'
const YELLOW = '#FFD66B'
const SKY = '#8CC4F2'

/* ---------- 나무 종류 ---------- */

export type PlantKind = 'round' | 'cherry' | 'pine' | 'xmas' | 'palm' | 'willow' | 'bonsai' | 'citrus' | 'apple' | 'bamboo' | 'sunflower' | 'monstera'
export const PLANT_KIND_NAME: Record<PlantKind, string> = {
  round: '둥근 나무',
  cherry: '벚나무',
  pine: '전나무',
  xmas: '크리스마스 트리',
  palm: '야자수',
  willow: '버드나무',
  bonsai: '분재',
  citrus: '귤나무',
  apple: '사과나무',
  bamboo: '대나무',
  sunflower: '해바라기',
  monstera: '몬스테라',
}
const PAL: Partial<Record<PlantKind, string[]>> = {
  cherry: ['#FFE3EE', '#F9B8D0', '#F08FB5', '#D96A98'],
  pine: ['#8FD08A', '#57AD63', '#3C8A4E', '#2A6A3D'],
  xmas: ['#7FCF86', '#3FA35C', '#2C8049', '#1F6138'],
  palm: ['#B5E08A', '#7CC96B', '#4FA35A', '#357A45'],
  willow: ['#C8E68A', '#9CCB5E', '#6FA746', '#4E8236'],
  bonsai: ['#9AD68A', '#62B868', '#40924F', '#2C6E3E'],
  citrus: ['#8FD08A', '#4FAE63', '#2F8A4C', '#1F6A3C'],
  apple: ['#9FD98A', '#5FB868', '#3A9150', '#276B3C'],
  bamboo: ['#B8E68A', '#7CCB6B', '#4E9E52', '#357A45'],
  monstera: ['#8FD08A', '#4FAE63', '#2F8A4C', '#1F6A3C'],
}
/** 늘푸른 나무는 가을에도 제 색 */
const EVERGREEN = new Set<PlantKind>(['pine', 'xmas', 'palm', 'bamboo', 'monstera', 'citrus', 'apple', 'sunflower'])
/** 건강할 때 잎 색: base = 둥근 나무의 색(계절 반영) — 종류에 제 색이 있으면 그걸 쓴다 */
export function kindPal(kind: PlantKind, stage: number, base: string[], autumn: boolean): string[] {
  const own = PAL[kind]
  if (!own) return base
  if (kind === 'cherry' && stage < 4) return base
  if (autumn && !EVERGREEN.has(kind)) return base
  return own
}
/** 이 종류는 plant.ts 의 둥근 나무 모양을 그대로 쓰고 색·열매만 다르다 */
export const usesRoundCrown = (kind: PlantKind) => kind === 'round' || kind === 'cherry' || kind === 'citrus' || kind === 'apple'

const FRUIT: Partial<Record<PlantKind, string[]>> = {
  citrus: ['#FFD08A', '#FF9E3D', '#E07A1F'],
  apple: ['#FF9A9A', '#E8413C', '#B82E2E'],
}
/** 둥근 나무 꼴의 꽃 자리에 대신 다는 것: 귤·사과 (2×2, 왼쪽 위가 빛) · 벚꽃은 흰 꽃 */
export function roundBloom(g: Grid, kind: PlantKind, x: number, y: number, BL: string[]) {
  const fr = FRUIT[kind]
  if (fr) {
    put(g, x, y - 1, fr[0])
    put(g, x + 1, y - 1, fr[1])
    put(g, x, y, fr[1])
    put(g, x + 1, y, fr[2])
    return
  }
  const C = kind === 'cherry' ? ['#FFFFFF', '#FFF1F6'] : BL
  put(g, x, y, C[1])
  put(g, x + 1, y, C[1])
  put(g, x, y - 1, C[0])
}

type CrownOpt = { pal: string[]; holes: number; BL: string[]; ok: boolean; n: number }
/** 종류별 나무 (3단계 「첫 가지」부터). n = 핀 꽃·열매 수 (꽃 핀 나무에서, 0~9) */
export function crown(g: Grid, kind: PlantKind, stage: number, o: CrownOpt) {
  switch (kind) {
    case 'pine':
      return pine(g, stage, o)
    case 'xmas':
      return xmas(g, stage, o)
    case 'palm':
      return palm(g, stage, o)
    case 'willow':
      return willow(g, stage, o)
    case 'bonsai':
      return bonsai(g, stage, o)
    case 'bamboo':
      return bamboo(g, stage, o)
    case 'sunflower':
      return sunflower(g, stage, o)
    case 'monstera':
      return monstera(g, stage, o)
  }
}

/** 전나무: 층층이 삼각 (층마다 아랫줄은 그늘) + 꽃 핀 나무엔 솔방울 */
function pine(g: Grid, stage: number, o: CrownOpt) {
  const tiers: [number, number, number][] =
    stage === 3 ? [[11, 7, 3]] : stage === 4 ? [[9, 6, 4], [14, 5, 5]] : stage === 5 ? [[8, 5, 4], [12, 5, 5], [16, 4, 6]] : [[2, 5, 3], [6, 5, 5], [10, 5, 6], [14, 5, 7]]
  const bottom = tiers[tiers.length - 1][0] + tiers[tiers.length - 1][1]
  for (let y = bottom; y <= 22; y++) {
    put(g, 11, y, BARK[0])
    put(g, 12, y, BARK[2])
  }
  for (const [top, h, hw] of tiers)
    for (let i = 0; i < h; i++) {
      const half = Math.max(1, Math.round((hw * (i + 1)) / h))
      for (let x = 12 - half; x <= 11 + half; x++) {
        if (o.holes && ((x * 37 + (top + i) * 91) % 100) / 100 < o.holes) continue
        const s = (x - 11.5) / half
        let t = s < -0.35 ? 0 : s < 0.25 ? 1 : s < 0.7 ? 2 : 3
        if (i === h - 1) t = Math.min(3, t + 1)
        put(g, x, top + i, o.pal[t])
      }
    }
  if (stage === 7 && o.ok)
    for (const [x, y] of [[9, 9], [14, 13], [8, 17], [15, 17], [12, 5], [6, 18], [17, 18], [11, 12], [13, 8]].slice(0, o.n)) {
      put(g, x, y, '#C9925E')
      put(g, x, y + 1, '#8A5A3B')
    }
}

/** 크리스마스 트리 (12/22): 전나무 꼴 + 금빛 구슬 줄 + 방울. 자랄수록 방울이 늘고, 꽃 핀 나무에선 큰 방울 아홉 (꽃 색을 섞는다). 꼭대기 별은 plant.ts 가 단다 */
const BAUBLES: [number, number][] = [[9, 9], [13, 8], [8, 14], [14, 13], [11, 12], [6, 17], [16, 17], [11, 17], [12, 5]]
function xmas(g: Grid, stage: number, o: CrownOpt) {
  pine(g, stage, { ...o, ok: false })
  if (!o.ok) return
  const leaf = new Set(o.pal)
  const onLeaf = (x: number, y: number) => leaf.has(g.get(y * W + x) ?? '')
  // 구슬 줄: 층마다 비스듬히 늘어진 금빛 점
  if (stage >= 4)
    for (let x = 3; x <= 20; x++)
      for (const y0 of stage >= 6 ? [7, 11, 15] : stage === 5 ? [11, 15] : [15]) {
        const y = y0 + Math.round(Math.sin((x - 3) * 0.55) * 1.2)
        if (x % 2 && onLeaf(x, y)) put(g, x, y, '#FFE39A')
      }
  const cols: [string, string][] = [['#FF8A80', RED], ['#FFF1C9', YELLOW], ['#CBE6FF', SKY], [o.BL[0], o.BL[1]]]
  const n = stage === 7 ? o.n : stage === 6 ? 7 : stage === 5 ? 5 : stage === 4 ? 3 : 0
  // 아래에서 위로 찬다 (어린 나무엔 아래쪽에만 잎이 있다)
  let hung = 0
  for (const [i, [x, y]] of BAUBLES.entries()) {
    if (hung >= n) break
    if (!leaf.has(g.get(y * W + x) ?? '') && !onLeaf(x + 1, y)) continue
    const [hi, c] = cols[i % cols.length]
    put(g, x, y, hi)
    put(g, x + 1, y, c)
    if (stage === 7) {
      put(g, x, y + 1, c)
      put(g, x + 1, y + 1, shadeOf(c, 0.8))
    }
    hung++
  }
}

/** 야자수: 휜 줄기(마디) + 늘어진 잎 다섯, 꽃 핀 나무엔 코코넛 */
const FROND_DROOP: [number, number][] = [[1, -1], [2, -2], [3, -2], [4, -2], [5, -1], [6, 0], [7, 1], [8, 3]]
const FROND_UP: [number, number][] = [[1, -2], [2, -3], [3, -4], [4, -5], [5, -5], [6, -4]]
const FROND_TOP: [number, number][] = [[0, -1], [0, -2], [0, -3], [0, -4], [1, -5]]
function palm(g: Grid, stage: number, o: CrownOpt) {
  const ty = stage === 3 ? 15 : stage === 4 ? 14 : stage === 5 ? 11 : 9
  const k = stage === 3 ? 0.4 : stage === 4 ? 0.65 : stage === 5 ? 0.8 : 1
  const xAt = (y: number) => 12 - Math.round(Math.sin(((22 - y) / (22 - ty)) * (Math.PI / 2)) * 2)
  for (let y = ty; y <= 22; y++) {
    const x = xAt(y)
    put(g, x, y, y % 2 ? BARK[0] : BARK[1])
    if (stage >= 4) put(g, x + 1, y, y % 2 ? BARK[1] : BARK[2])
  }
  const tx = xAt(ty)
  /** 잎 한 장: 윗면은 밝게, 아래로 잎살이 한두 칸 늘어진다 */
  const frond = (pts: [number, number][], dir: -1 | 1, hang: number) => {
    const n = Math.max(2, Math.round(pts.length * k))
    pts.slice(0, n).forEach(([dx, dy], i) => {
      const x = tx + (dir > 0 ? 1 : 0) + dir * dx
      const y = ty + dy
      if (o.holes && i % 3 === 2) return
      put(g, x, y, i === n - 1 ? o.pal[0] : o.pal[1])
      if (i < n - 1) put(g, x, y + 1, o.pal[2])
      if (hang > 1 && i > 0 && i < n - 1 && i % 2 === 1) put(g, x, y + 2, o.pal[3])
    })
  }
  frond(FROND_DROOP, -1, 2)
  frond(FROND_DROOP, 1, 2)
  frond(FROND_UP, -1, 1)
  frond(FROND_UP, 1, 1)
  frond(FROND_TOP, 1, 1)
  put(g, tx, ty, o.pal[2])
  put(g, tx + 1, ty, o.pal[2])
  if (stage === 7 && o.ok)
    for (const [dx, dy] of [[-1, 1], [2, 1], [0, 2], [1, 2]].slice(0, Math.min(o.n, 4))) {
      put(g, tx + dx, ty + dy, '#8A5A3B')
      put(g, tx + dx, ty + dy + 1, '#6B4430')
    }
}

/** 버드나무: 위쪽 둥근 잎 뭉치에서 발처럼 늘어진 가지 */
function willow(g: Grid, stage: number, o: CrownOpt) {
  const k = stage === 3 ? 0.6 : stage === 4 ? 0.72 : stage === 5 ? 0.86 : 1
  const top = Math.round(22 - 15 * k)
  for (let y = top + 2; y <= 22; y++) {
    put(g, 11, y, BARK[0])
    put(g, 12, y, y > 16 ? BARK[2] : BARK[1])
  }
  if (stage >= 5) {
    line(g, 11, top + 6, 8, top + 3, BARK[1])
    line(g, 12, top + 5, 15, top + 2, BARK[1])
  }
  const leaf = new Set(o.pal)
  pad(g, 12, top + 1.5, 4.5 * k + 1, 2.6 * k + 0.8, o.pal, o.holes)
  if (stage >= 5) {
    pad(g, 7.5, top + 3.5, 3.4 * k, 2.2 * k, o.pal, o.holes, true)
    pad(g, 16.5, top + 3, 3.4 * k, 2.2 * k, o.pal, o.holes, true)
  }
  // 늘어진 가지: 잎 뭉치가 있는 칸마다 아래로 (길이는 칸마다 다르게, 줄기 앞은 짧게)
  for (let x = 2; x < 22; x++) {
    let y = -1
    for (let yy = 22; yy >= 0; yy--)
      if (leaf.has(g.get(yy * W + x) ?? '')) {
        y = yy
        break
      }
    if (y < 0) continue
    const len = Math.round((2 + ((x * 7 + 3) % 6)) * k * (x === 11 || x === 12 ? 0.4 : 1.3))
    for (let i = 1; i <= len && y + i < 22; i++) {
      if (o.holes && (x + i) % 3 === 0) continue
      put(g, x, y + i, i === len ? o.pal[0] : (x + i) % 2 ? o.pal[1] : o.pal[2])
    }
    if (stage === 7 && o.ok && x % 3 === 1 && x / 3 < o.n) put(g, x, Math.min(21, y + len), '#F6E27A')
  }
}

/** 분재: 굽은 굵은 줄기 + 납작한 잎 구름, 꽃 핀 나무엔 꽃 */
function bonsai(g: Grid, stage: number, o: CrownOpt) {
  const top = stage === 3 ? 14 : stage === 4 ? 12 : stage === 5 ? 10 : 7
  const xAt = (y: number) => 12 + Math.round(Math.sin(((22 - y) / 15) * Math.PI * 1.6) * 2.2)
  for (let y = top; y <= 22; y++) {
    const x = xAt(y)
    put(g, x, y, BARK[0])
    put(g, x + 1, y, y > 14 ? BARK[2] : BARK[1])
    if (y > 19) put(g, x - 1, y, BARK[1])
  }
  const pads: [number, number, number, number][] =
    stage === 3
      ? [[xAt(top) + 1, top - 1, 3, 1.5]]
      : stage === 4
        ? [[xAt(top) + 1, top - 1, 3.6, 1.7], [7, 16, 2.4, 1.2]]
        : stage === 5
          ? [[xAt(top) + 1, top - 1, 4.2, 2], [6.5, 14, 3, 1.5], [18, 15, 2.4, 1.2]]
          : [[xAt(top) + 1, top - 2, 5, 2.4], [5.5, 12, 3.6, 1.8], [18.5, 13, 3, 1.6], [9, 3.5, 3, 1.5]]
  pads.forEach(([cx, cy], i) => {
    if (i > 0) line(g, xAt(Math.round(cy + 2)), Math.round(cy + 2), Math.round(cx), Math.round(cy + 1), BARK[1])
  })
  pads.forEach(([cx, cy, rx, ry], i) => pad(g, cx, cy, rx, ry, o.pal, o.holes, i === 3))
  if (stage === 7 && o.ok)
    for (const [x, y] of [[13, 5], [5, 11], [18, 12], [9, 3], [16, 6], [7, 13], [11, 6], [20, 13], [4, 12]].slice(0, o.n)) {
      put(g, x, y, o.BL[1])
      put(g, x + 1, y, o.BL[1])
      put(g, x, y - 1, o.BL[0])
    }
}

/** 대나무: 마디 있는 대 여러 개 + 마디마다 잎, 꽃 핀 나무엔 소원 쪽지 */
function bamboo(g: Grid, stage: number, o: CrownOpt) {
  const stalks: [number, number][] =
    stage === 3 ? [[12, 15]] : stage === 4 ? [[10, 13], [14, 16]] : stage === 5 ? [[9, 10], [12, 14], [15, 8]] : [[8, 6], [12, 2], [15, 9], [18, 13]]
  stalks.forEach(([x, top], si) => {
    for (let y = top; y <= 22; y++) {
      const node = (22 - y) % 4 === 3
      put(g, x, y, node ? o.pal[3] : o.pal[1])
      if (stage >= 5 && si === 1) put(g, x + 1, y, node ? o.pal[3] : o.pal[2])
      if (node && y < 20) {
        // 마디에서 잎이 번갈아 양쪽으로
        const d = ((22 - y) / 4 + si) % 2 ? 1 : -1
        if (o.holes && y % 2) continue
        put(g, x + d, y - 1, o.pal[0])
        put(g, x + d * 2, y - 2, o.pal[1])
        put(g, x + d * 3, y - 2, o.pal[0])
        put(g, x + d * 2, y - 1, o.pal[2])
      }
    }
    put(g, x, top - 1, o.pal[0])
    put(g, x - 1, top - 2, o.pal[1])
    put(g, x + 1, top - 2, o.pal[0])
  })
  if (stage === 7 && o.ok)
    [[9, 10], [14, 12], [11, 6], [17, 15], [7, 9], [13, 16], [16, 11], [10, 14], [19, 16]].slice(0, o.n).forEach(([x, y], i) => {
      const c = [PINK, YELLOW, SKY, SHINE][i % 4]
      put(g, x, y, c)
      put(g, x, y + 1, c)
    })
}

/** 해바라기: 줄기 + 잎 → 봉오리 → 작은 꽃 → 큰 꽃 (꽃잎은 꽃 색 설정을 따른다) */
function sunflower(g: Grid, stage: number, o: CrownOpt) {
  const top = stage === 3 ? 13 : stage === 4 ? 11 : stage === 5 ? 9 : 8
  for (let y = top; y <= 22; y++) put(g, 12, y, o.pal[2])
  for (let y = 20, i = 0; y > top + 1; y -= 4, i++) {
    // 잎: 번갈아 양쪽 (세 칸 + 아래 두 칸)
    const d = i % 2 ? 1 : -1
    if (o.holes && i % 2) continue
    put(g, 12 + d, y, o.pal[1])
    put(g, 12 + d * 2, y - 1, o.pal[0])
    put(g, 12 + d * 3, y - 1, o.pal[1])
    put(g, 12 + d * 2, y, o.pal[2])
  }
  const petal = o.ok ? (o.BL[1] === '#F59CBE' ? ['#FFE98A', '#F6C445'] : o.BL) : [o.pal[0], o.pal[1]]
  if (stage <= 4) {
    put(g, 11, top - 1, o.pal[0])
    put(g, 12, top - 1, o.pal[1])
  } else if (stage === 5) pad(g, 11.5, top - 2, 2, 2, o.pal, 0)
  else {
    const R = stage === 6 ? 3 : 4.6
    const cy = top - R + 0.5
    const total = stage === 7 ? o.n / 9 : 1
    for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R); y++)
      for (let x = Math.floor(11.5 - R); x <= Math.ceil(11.5 + R); x++) {
        const d = Math.hypot(x - 11.5, y - cy)
        if (d > R + 0.2) continue
        const core = d <= R * 0.5
        if (core) put(g, x, y, (x + y) % 2 ? '#8A5A3B' : '#6B4430')
        else {
          // 꽃잎: 사이사이 한 칸씩 비워 낱장처럼. 피는 중엔 각도 순서대로
          const a = (Math.atan2(y - cy, x - 11.5) + Math.PI * 1.5) % (Math.PI * 2)
          if (a / (Math.PI * 2) > total) continue
          if (d > R - 0.9 && Math.round((a * 8) / Math.PI) % 2) continue
          put(g, x, y, d > R * 0.78 ? petal[0] : petal[1])
        }
      }
  }
}

/** 몬스테라: 흙에서 뻗은 줄기 끝마다 큰 잎 (가장자리가 두 군데씩 갈라지고 구멍이 하나) */
function monstera(g: Grid, stage: number, o: CrownOpt) {
  const all: [number, number, number][] = [[6.5, 13, 3.2], [17.5, 11, 3.4], [12, 5.5, 3.8], [4, 19, 2.3], [20, 18, 2.4], [14.5, 16.5, 2.2]]
  const n = Math.min(all.length, stage - 1)
  const k = stage === 3 ? 0.7 : stage === 4 ? 0.82 : stage === 5 ? 0.92 : 1
  const leaves = all.slice(0, n)
  for (const [cx, cy, r] of leaves) line(g, 12, 22, Math.round(cx), Math.round(cy + r * k), o.pal[3])
  leaves.forEach(([cx, cy, r0], i) => {
    const r = r0 * k
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        const dx = x - cx
        const dy = y - cy
        // 위는 둥글고 아래로 갈수록 좁아지는 잎
        const wide = dy > 0 ? 1 - (dy / r) * 0.45 : 1
        if ((dx * dx) / (wide * wide) + dy * dy > r * r + r * 0.4) continue
        // 가장자리 갈라짐: 양쪽 두 군데씩 (큰 잎만) + 잎맥 옆 구멍 하나
        const ry = Math.round(dy)
        if (r > 2.6 && Math.abs(dx) >= r * 0.55 && (ry === -1 || ry === 1)) continue
        if (r > 3 && Math.round(dx) === 1 && ry === 0) continue
        if (o.holes && (x + y) % 3 === 0) continue
        const s = (dx * 0.6 + dy) / r
        put(g, x, y, Math.abs(dx) < 0.6 && dy > -r * 0.7 ? o.pal[1] : s < -0.35 ? o.pal[0] : s < 0.3 ? o.pal[1] : s < 0.75 ? o.pal[2] : o.pal[3])
      }
    if (stage === 7 && o.ok && i < o.n) put(g, Math.round(cx - 1), Math.round(cy - 2), SHINE)
  })
}

/* ---------- 화분 모양 · 유약 무늬 ---------- */

export type PotShape = 'classic' | 'round' | 'box' | 'mug' | 'can' | 'basket' | 'cup' | 'stone' | 'gift'
export const POT_SHAPE_NAME: Record<PotShape, string> = {
  classic: '기본 화분',
  round: '둥근 항아리',
  box: '나무 상자',
  mug: '머그컵',
  can: '깡통',
  basket: '바구니',
  cup: '찻잔',
  stone: '돌 화분',
  gift: '선물 상자',
}
export type PotGlaze = 'plain' | 'band' | 'dotrim' | 'check' | 'drip' | 'candy'
export const POT_GLAZE_NAME: Record<PotGlaze, string> = { plain: '민무늬', band: '띠', dotrim: '점 테', check: '체크', drip: '흘러내린 유약', candy: '지팡이 사탕' }
const SOIL = ['#7A5640', '#5C3F2E']
const STONE = ['#C9CED8', '#A7AEBB', '#858C9B']

/** 줄마다 [줄, 왼 칸, 오른 칸]. 왼쪽 끝은 빛, 오른쪽 끝은 그늘 */
const SPANS: Record<Exclude<PotShape, 'classic'>, [number, number, number][]> = {
  round: [[24, 8, 15], [25, 6, 17], [26, 5, 18], [27, 5, 18], [28, 7, 16]],
  box: [[24, 6, 17], [25, 6, 17], [26, 6, 17], [27, 6, 17], [28, 6, 17]],
  mug: [[24, 7, 16], [25, 7, 16], [26, 7, 16], [27, 7, 16], [28, 7, 16]],
  can: [[24, 7, 16], [25, 7, 16], [26, 7, 16], [27, 7, 16], [28, 7, 16]],
  basket: [[24, 6, 17], [25, 7, 16], [26, 7, 16], [27, 7, 16], [28, 8, 15]],
  cup: [[24, 5, 18], [25, 5, 18], [26, 6, 17], [27, 7, 16], [28, 9, 14]],
  stone: [[24, 7, 16], [25, 6, 17], [26, 6, 17], [27, 6, 17], [28, 7, 16]],
  gift: [[24, 5, 18], [25, 6, 17], [26, 6, 17], [27, 6, 17], [28, 6, 17]],
}
/** 기본 화분이 아닌 모양을 그린다 (P = 화분 색 세 단계) */
export function potShape(g: Grid, shape: Exclude<PotShape, 'classic'>, P0: string[]) {
  const P = shape === 'stone' ? STONE : P0
  const spans = SPANS[shape]
  const [, sl, sr] = spans[0]
  for (let x = sl + (shape === 'round' || shape === 'stone' ? 0 : 1); x <= sr - (shape === 'round' || shape === 'stone' ? 0 : 1); x++) put(g, x, 23, (x * 7) % 5 ? SOIL[0] : SOIL[1])
  for (const [y, l, r] of spans)
    for (let x = l; x <= r; x++) {
      let c = x === l ? P[0] : x === r ? P[2] : P[1]
      if (x === l + 1 && y > 24 && y < 28) c = P[0]
      if (shape === 'box' && (y === 24 || y === 26)) c = x === r ? P[2] : y === 24 ? P[0] : P[1]
      if (shape === 'box' && y === 28) c = P[2]
      if (shape === 'can' && (y === 24 || y === 28)) c = x === r ? P[2] : P[0]
      if (shape === 'can' && y > 24 && y < 28 && x > l && x < r) c = '#FFF8EA'
      if (shape === 'basket' && y > 24 && (x + y) % 2 === 0 && x > l && x < r) c = P[2]
      if (shape === 'basket' && y === 24) c = x % 2 ? P[2] : P[0]
      put(g, x, y, c)
    }
  if (shape === 'mug' || shape === 'cup') {
    const x = shape === 'mug' ? 17 : 19
    put(g, x, 25, P[1])
    put(g, x + 1, 25, P[2])
    put(g, x + 1, 26, P[2])
    if (shape === 'mug') put(g, x + 1, 27, P[2])
    put(g, x, shape === 'mug' ? 27 : 26, P[2])
  }
  if (shape === 'gift') {
    // 뚜껑 아래 그늘 한 줄은 없이, 가운데 세로 리본과 앞에 묶은 매듭 (눈은 8·15칸이라 안 가린다)
    const R = P0[1] === '#F6DC6B' ? [RED, '#B83C39'] : ['#FFE39A', '#F0B940']
    for (let y = 24; y <= 28; y++) {
      put(g, 11, y, R[0])
      put(g, 12, y, R[1])
    }
    for (const [x, y] of [[9, 23], [10, 23], [13, 23], [14, 23], [9, 24], [14, 24]]) put(g, x, y, R[x < 12 ? 0 : 1])
  }
  if (shape === 'stone') {
    put(g, 7, 25, '#7FC96B')
    put(g, 6, 26, '#62BF68')
    put(g, 15, 24, '#7FC96B')
  }
}
/** 유약 무늬: 얼굴(25~27줄 가운데)을 가리지 않게 테와 맨 아랫줄·가장자리에만 */
export function potGlaze(g: Grid, glaze: PotGlaze, accent: string) {
  if (glaze === 'plain') return
  const pot = (x: number, y: number) => y >= 24 && has(g, x, y)
  for (let x = 0; x < W; x++) {
    if (glaze === 'band' && pot(x, 28)) put(g, x, 28, accent)
    // 지팡이 사탕: 테와 맨 아랫줄이 빨강과 흰색 빗금
    if (glaze === 'candy') for (const y of [24, 28]) if (pot(x, y)) put(g, x, y, (x + (y === 28 ? 2 : 0)) % 4 < 2 ? SHINE : RED)
    if (glaze === 'dotrim' && pot(x, 24) && x % 2 === 0) put(g, x, 24, accent)
    if (glaze === 'check') {
      if (pot(x, 24) && x % 2 === 0) put(g, x, 24, accent)
      if (pot(x, 28) && x % 2 === 1) put(g, x, 28, accent)
    }
    if (glaze === 'drip' && pot(x, 24)) {
      put(g, x, 24, accent)
      const len = [0, 2, 0, 0, 1, 0, 0, 2, 1, 0, 0, 1][x % 12]
      for (let i = 1; i <= len; i++) if (pot(x, 24 + i) && x !== 8 && x !== 15) put(g, x, 24 + i, accent)
    }
  }
}

/* ---------- 새 표정 ---------- */

export type PlantFace = 'wink' | 'heart' | 'wide' | 'dizzy' | 'star' | 'left' | 'right' | 'shy'
/** 화분 얼굴 눈을 이 표정으로 (눈은 8·15칸). 그렸으면 true */
export function faceEyes(g: Grid, f: PlantFace): boolean {
  const F = (x: number, y: number, c = FACE) => put(g, x, y, c)
  const both = (cells: [number, number][], c = FACE) => {
    for (const ex of [8, 15]) for (const [dx, dy] of cells) F(ex + dx, 25 + dy, c)
  }
  switch (f) {
    case 'wink':
      F(8, 25)
      F(8, 26)
      F(14, 26)
      F(15, 25)
      F(16, 26)
      break
    case 'heart':
      both([[-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1], [0, 2]])
      break
    case 'wide':
      both([[0, 0], [0, 1], [0, 2]])
      break
    case 'dizzy':
      both([[-1, 0], [1, 0], [0, 1], [-1, 2], [1, 2]])
      break
    case 'star':
      both([[0, 0], [-1, 1], [1, 1], [0, 2]])
      both([[0, 1]], SHINE)
      break
    case 'left':
      both([[-1, 0], [-1, 1]])
      break
    case 'right':
      both([[1, 0], [1, 1]])
      break
    case 'shy':
      both([[-1, 1], [0, 0], [1, 1]])
      for (const x of [10, 11, 12, 13]) if (x !== 11 && x !== 12) F(x, 27, PINK)
      F(6, 27, PINK)
      F(17, 27, PINK)
      break
  }
  return true
}

/* ---------- 장식 ---------- */

export type PlantDeco = 'lights' | 'star' | 'ribbon' | 'tag' | 'scarf' | 'glasses' | 'bird' | 'snail' | 'mushrooms' | 'santa' | 'gifts' | 'candycane'
export const PLANT_DECO_NAME: Record<PlantDeco, string> = {
  lights: '꼬마전구',
  star: '꼭대기 별',
  ribbon: '화분 리본',
  tag: '이름표',
  scarf: '화분 목도리',
  glasses: '화분 안경',
  bird: '작은 새',
  snail: '달팽이',
  mushrooms: '곁 버섯',
  santa: '산타 모자',
  gifts: '선물 더미',
  candycane: '지팡이 사탕',
}
/** 장식 하나를 얹는다. leaf = 잎 색 모음 (전구는 잎 위에만), tick = 0·1 (전구 깜빡임) */
export function deco(g: Grid, d: PlantDeco, leaf: Set<string>, tick: number) {
  // 나무 꼭대기 (가운데 네 칸에서 가장 높은 줄). 나무가 없으면 흙 위
  let top = 23
  for (let x = 10; x <= 13; x++) for (let y = 0; y < 23; y++) if (has(g, x, y) && y < top) top = y
  switch (d) {
    case 'lights': {
      const cols = [RED, YELLOW, SKY, PINK]
      const cellsNow = [...g.entries()]
      for (const [k, c] of cellsNow) {
        const x = k % W
        const y = Math.floor(k / W)
        if (y >= 22 || !leaf.has(c) || (x * 7 + y * 13) % 9 !== 0) continue
        const col = cols[(x + y) % 4]
        put(g, x, y, (x + y + tick) % 2 ? col : shadeOf(col, 0.6))
      }
      break
    }
    case 'star': {
      const t = Math.max(2, top)
      for (const [dx, dy] of [[0, -2], [-1, -1], [1, -1], [0, 0], [0, -1]]) put(g, 12 + dx, t + dy, dy === -1 && dx === 0 ? SHINE : YELLOW)
      break
    }
    case 'santa': {
      const t = Math.max(3, top)
      for (let x = 10; x <= 14; x++) put(g, x, t, SHINE)
      for (let x = 10; x <= 14; x++) put(g, x, t - 1, '#D9363E')
      for (let x = 11; x <= 14; x++) put(g, x, t - 2, '#D9363E')
      put(g, 13, t - 3, '#D9363E')
      put(g, 14, t - 3, '#D9363E')
      put(g, 15, t - 3, SHINE)
      break
    }
    case 'gifts': {
      // 화분 양옆에 놓인 선물 상자 둘 (리본은 가운데)
      const box = (x0: number, y0: number, w: number, c: string, r: string) => {
        for (let y = y0; y <= 28; y++) for (let x = x0; x < x0 + w; x++) if (!has(g, x, y)) put(g, x, y, y === y0 ? shadeOf(c, 1) : x === x0 + w - 1 ? shadeOf(c, 0.8) : c)
        const m = x0 + Math.floor(w / 2)
        for (let y = y0; y <= 28; y++) put(g, m, y, r)
        put(g, m - 1, y0 - 1, r)
        put(g, m + 1, y0 - 1, r)
      }
      box(0, 25, 5, SKY, YELLOW)
      box(20, 26, 3, '#4FA35A', RED)
      break
    }
    case 'candycane': {
      // 흙에 꽂은 지팡이 사탕 (오른쪽)
      const cane: [number, number][] = [[16, 22], [16, 21], [16, 20], [16, 19], [16, 18], [16, 17], [17, 16], [18, 16], [19, 17], [19, 18]]
      cane.forEach(([x, y], i) => put(g, x, y, i % 3 === 2 ? RED : i % 3 === 1 ? RED : SHINE))
      break
    }
    case 'ribbon':
      for (let x = 0; x < W; x++) if (has(g, x, 24)) put(g, x, 24, PINK)
      put(g, 16, 24, '#E2678F')
      put(g, 15, 23, PINK)
      put(g, 17, 23, PINK)
      put(g, 17, 25, '#E2678F')
      put(g, 18, 26, '#E2678F')
      break
    case 'scarf':
      for (let x = 0; x < W; x++) if (has(g, x, 24)) put(g, x, 24, x % 3 ? RED : '#B83C39')
      put(g, 17, 25, RED)
      put(g, 17, 26, '#B83C39')
      break
    case 'glasses':
      for (const ex of [8, 15]) for (const [dx, dy] of [[-1, 0], [-1, 1], [1, 0], [1, 1], [0, 2], [0, -1]]) put(g, ex + dx, 25 + dy, '#FFF1C9')
      for (let x = 10; x <= 13; x++) put(g, x, 25, '#FFF1C9')
      break
    case 'tag':
      for (let y = 20; y <= 22; y++) put(g, 7, y, BARK[1])
      for (let y = 17; y <= 19; y++) for (let x = 5; x <= 9; x++) put(g, x, y, SHINE)
      for (let x = 6; x <= 8; x++) put(g, x, 18, '#7F93D6')
      break
    case 'bird': {
      // 오른쪽 위 가지에 앉은 새
      let ty = 23
      for (let y = 0; y < 23; y++)
        if (has(g, 16, y)) {
          ty = y
          break
        }
      ty = Math.max(2, ty)
      put(g, 15, ty - 1, '#6AA5CF')
      put(g, 16, ty - 1, SHINE)
      put(g, 17, ty - 1, SKY)
      put(g, 16, ty - 2, SKY)
      put(g, 17, ty - 2, SKY)
      put(g, 18, ty - 2, '#FFB35C')
      break
    }
    case 'snail':
      for (let x = 1; x <= 4; x++) put(g, x, 28, '#F2E6CF')
      put(g, 4, 27, '#F2E6CF')
      put(g, 2, 27, '#C9925E')
      put(g, 3, 27, '#8A5A3B')
      put(g, 2, 26, '#C9925E')
      put(g, 3, 26, '#C9925E')
      break
    case 'mushrooms':
      put(g, 20, 28, '#F2E6CF')
      put(g, 20, 27, '#F2E6CF')
      for (let x = 19; x <= 21; x++) put(g, x, 26, RED)
      put(g, 20, 26, SHINE)
      put(g, 22, 28, '#F2E6CF')
      put(g, 22, 27, RED)
      put(g, 23, 27, RED)
      break
  }
}

/* ---------- 입체 옆면 ---------- */

/** 입체: 화분은 오른쪽으로 두 칸, 나무는 한 칸 그늘 면을 붙인다 (빛이 왼쪽 위라 그늘은 오른쪽) */
export function extrude(g: Grid) {
  for (const [k, c] of [...g.entries()]) {
    const x = k % W
    const y = Math.floor(k / W)
    const n = y >= 24 ? 2 : 1
    for (let i = 1; i <= n; i++) if (!has(g, x + i, y)) put(g, x + i, y, shadeOf(c, y >= 24 ? 0.78 : 0.7))
  }
}

/* ---------- 새 몸짓 ---------- */

export type PlantAct2 =
  | 'wave' | 'hop' | 'spin' | 'rain' | 'snow' | 'bird' | 'bee' | 'ladybug' | 'fruit' | 'sneeze' | 'grow' | 'twinkle' | 'wind'
  | 'hearts' | 'rainbow' | 'firefly' | 'squirrel' | 'letters' | 'shy' | 'surprise' | 'dance' | 'cheer' | 'petalfall' | 'leaffall' | 'yawn'
export const PLANT_ACT_NAME2: Record<PlantAct2, string> = {
  wave: '가지 흔들어 인사',
  hop: '깡총깡총',
  spin: '빙글',
  rain: '비 맞기',
  snow: '눈 맞기',
  bird: '새가 놀러 옴',
  bee: '꿀벌 윙윙',
  ladybug: '무당벌레 산책',
  fruit: '열매 톡',
  sneeze: '에취!',
  grow: '쑥쑥',
  twinkle: '반짝반짝',
  wind: '바람에 휘청',
  hearts: '하트 뿅뿅',
  rainbow: '무지개',
  firefly: '반딧불',
  squirrel: '다람쥐 빼꼼',
  letters: '단어가 열려요',
  shy: '부끄부끄',
  surprise: '깜짝',
  dance: '둠칫둠칫',
  cheer: '만세',
  petalfall: '꽃잎 흩날림',
  leaffall: '낙엽 우수수',
  yawn: '하품',
}
export const PLANT_ACT_SEC2: Record<PlantAct2, number> = {
  wave: 2.4, hop: 2.6, spin: 1.6, rain: 3.6, snow: 3.6, bird: 5.0, bee: 4.4, ladybug: 4.4, fruit: 3.0, sneeze: 2.4, grow: 2.6, twinkle: 3.0, wind: 3.0,
  hearts: 2.6, rainbow: 4.0, firefly: 4.4, squirrel: 4.0, letters: 3.4, shy: 2.4, surprise: 1.6, dance: 3.2, cheer: 2.6, petalfall: 3.6, leaffall: 3.6, yawn: 2.4,
}

type Mood = 'sleep' | 'smile' | 'grin' | 'worried' | 'sad' | 'fired'
export type PlantPose = { sway: number; lift: number; sy: number; mood: Mood; blink: boolean; bloomN?: number; dx?: number; sx?: number; face?: PlantFace }

/** 새 몸짓의 t초 째: 흔들림·뜸·눌림 + 옆으로 옮김(dx, 칸) · 빙글(sx) · 표정(face) */
export function plantActPose2(a: PlantAct2, t: number): PlantPose {
  const T = PLANT_ACT_SEC2[a]
  const u = Math.min(1, t / T)
  const base: PlantPose = { sway: Math.sin(t * 1.3) * 0.4, lift: 0, sy: 1, mood: 'smile', blink: false }
  switch (a) {
    case 'wave': {
      // 잠깐 뒤로 젖혔다(예비) 가지를 크게 흔든다
      const env = Math.sin(seg(u, 0.12, 1) * Math.PI)
      return { ...base, sway: u < 0.12 ? -ease(u / 0.12) : Math.sin(t * Math.PI * 3.2) * 1.9 * env, mood: 'grin', face: u > 0.3 && u < 0.7 ? 'wink' : undefined }
    }
    case 'hop': {
      // 왼쪽으로 깡총, 다시 제자리로 깡총 (움츠림 → 뜸 → 착지 눌림)
      const k = (u * 2) % 1
      const h = hop(k, 0.16)
      const went = u < 0.5 ? ease(seg(k, 0.16, 0.74)) : 1 - ease(seg(k, 0.16, 0.74))
      return { ...base, sway: -h.lift * 6 * (u < 0.5 ? 1 : -1), lift: h.lift / 0.075, sy: h.sy, dx: -3 * went, mood: 'grin' }
    }
    case 'spin':
      return { ...base, sway: 0, sx: Math.cos(u * Math.PI * 2), lift: Math.sin(u * Math.PI) * 2.2, mood: 'grin' }
    case 'rain':
      return { ...base, sway: Math.sin(t * 2) * 0.3, sy: 1 + Math.max(0, Math.sin(t * 3)) * 0.02, mood: u > 0.25 ? 'grin' : 'smile', blink: u < 0.25 }
    case 'snow': {
      const shiver = u > 0.62 && u < 0.8
      return { ...base, sway: shiver ? (Math.floor(t * 18) % 2 ? 1.2 : -1.2) : Math.sin(t) * 0.2, sy: shiver ? 0.97 : 1, face: shiver ? undefined : u < 0.6 ? 'wide' : undefined, blink: shiver, mood: u > 0.8 ? 'grin' : 'smile' }
    }
    case 'bird':
      return { ...base, sway: Math.sin(t * 1.1) * 0.4, face: u > 0.1 && u < 0.8 ? 'right' : u >= 0.8 ? 'left' : undefined, mood: 'smile', blink: (t % 2.6) < 0.12 }
    case 'bee':
      return { ...base, face: Math.cos(t * 1.5) > 0 ? 'right' : 'left', sy: 1 }
    case 'ladybug':
      return { ...base, sway: 0, face: u < 0.45 ? 'left' : u < 0.85 ? 'right' : undefined, mood: u >= 0.85 ? 'grin' : 'smile' }
    case 'fruit': {
      const drop = u > 0.2 && u < 0.5
      return { ...base, sway: u > 0.16 && u < 0.26 ? 1.2 : Math.sin(t * 1.3) * 0.3, face: drop ? 'wide' : undefined, mood: u >= 0.5 ? 'grin' : 'smile' }
    }
    case 'sneeze': {
      // 에… (부풀며 뒤로) 취! (확 숙이며 눌림) — 잠깐 어질, 그리고 머쓱
      if (u < 0.45) return { ...base, sway: -ease(u / 0.45) * 1.4, sy: 1 + ease(u / 0.45) * 0.08, blink: true }
      if (u < 0.6) return { ...base, sway: 2.4, sy: 0.9, blink: true }
      return { ...base, sway: Math.sin(t * 6) * 0.5 * (1 - seg(u, 0.6, 1)), face: u < 0.8 ? 'dizzy' : 'shy' }
    }
    case 'grow': {
      // 쑥, 쑥, 쑥 — 세 번 늘어났다 돌아온다 (지나쳤다 돌아옴)
      const k = (u * 3) % 1
      return { ...base, sway: 0, sy: 1 + 0.1 * (k < 0.5 ? back(k / 0.5, 2.4) * (1 - k) : 1 - k) * 0.9, mood: 'fired' }
    }
    case 'twinkle':
      return { ...base, mood: 'grin', face: Math.floor(t * 1.2) % 2 ? 'star' : undefined }
    case 'wind': {
      const env = Math.sin(u * Math.PI)
      return { ...base, sway: env * (2.4 + Math.sin(t * 9) * 0.5), sy: 1 - env * 0.03, mood: 'worried' }
    }
    case 'hearts':
      return { ...base, face: 'heart', lift: Math.abs(Math.sin(t * Math.PI * 2)) * 0.8, sy: 1 }
    case 'rainbow':
      return { ...base, mood: u > 0.35 ? 'grin' : 'smile', face: u > 0.2 && u < 0.35 ? 'left' : undefined }
    case 'firefly':
      return { ...base, sway: Math.sin(t * 0.8) * 0.3, face: Math.sin(t * 0.9) > 0.3 ? 'left' : Math.sin(t * 0.9) < -0.3 ? 'right' : undefined, blink: (t % 3) < 0.15 }
    case 'squirrel':
      return { ...base, face: u > 0.2 && u < 0.85 ? 'right' : undefined, sway: u > 0.15 && u < 0.25 ? 0.8 : Math.sin(t * 1.3) * 0.3, mood: u >= 0.85 ? 'grin' : 'smile' }
    case 'letters':
      return { ...base, mood: 'grin', sy: 1 + Math.max(0, Math.sin(t * Math.PI * 1.8)) * 0.03, lift: 0 }
    case 'shy':
      return { ...base, sway: Math.sin(t * Math.PI * 1.2) * 0.6, sy: 0.98, face: 'shy' }
    case 'surprise': {
      const k = seg(u, 0, 0.35)
      return { ...base, sway: 0, lift: Math.sin(k * Math.PI) * 2, sy: k < 1 ? 1.05 : 1, face: u < 0.75 ? 'wide' : undefined }
    }
    case 'dance': {
      // 박자마다 옆으로 한 발, 몸은 반대로 기울고 콩
      const beat = Math.floor(t * 2.5)
      const k = (t * 2.5) % 1
      const side = beat % 2 ? 1 : -1
      return { ...base, dx: side * 1.5 * (k < 0.25 ? ease(k / 0.25) : 1), sway: -side * 1.4, lift: k < 0.3 ? Math.sin((k / 0.3) * Math.PI) * 0.8 : 0, sy: k > 0.3 && k < 0.42 ? 0.95 : 1, mood: 'grin' }
    }
    case 'cheer': {
      const k = seg(u, 0.12, 0.3)
      return { ...base, sway: Math.sin(t * 8) * 0.5 * seg(u, 0.3, 0.5), sy: u < 0.12 ? 1 - 0.06 * ease(u / 0.12) : 0.94 + 0.14 * back(k) * (1 - 0.5 * seg(u, 0.7, 1)), lift: u > 0.4 ? Math.abs(Math.sin(seg(u, 0.4, 1) * Math.PI * 2)) * 1.2 : 0, mood: 'grin' }
    }
    case 'petalfall':
    case 'leaffall':
      return { ...base, sway: Math.sin(t * 1.3) * 0.7, mood: 'smile', blink: a === 'petalfall' && (t % 2.4) < 0.9 }
    case 'yawn': {
      const open = u < 0.3 ? ease(u / 0.3) : u < 0.7 ? 1 : 1 - ease((u - 0.7) / 0.3)
      return { ...base, sway: -open * 0.6, sy: 1 + open * 0.07, blink: open > 0.3 }
    }
  }
}

type Dot = (x: number, y: number, col: string, w?: number, h?: number) => void
/** 새 몸짓의 덧그림. dot(칸, 줄, 색, 너비, 높이) 는 plant.ts 가 넘겨준다 · top = 나무 맨 윗줄 */
export function drawPlantAct2(dot: Dot, a: PlantAct2, t: number, top: number) {
  const T = PLANT_ACT_SEC2[a]
  const u = Math.min(1, t / T)
  const heart = (x: number, y: number, c: string) => {
    dot(x, y, c)
    dot(x + 2, y, c)
    dot(x, y + 1, c, 3, 1)
    dot(x + 1, y + 2, c)
  }
  const spark = (x: number, y: number, k: number, c = YELLOW) => {
    if (k < 0 || k >= 1) return
    const d = k < 0.5 ? 1 : 2
    if (k < 0.5) dot(x, y, SHINE)
    dot(x - d, y, c)
    dot(x + d, y, c)
    dot(x, y - d, c)
    dot(x, y + d, c)
  }
  switch (a) {
    case 'wave':
      if (u > 0.2 && u < 0.8) spark(21, top + 2, (t * 1.6) % 1, SHINE)
      break
    case 'hop': {
      // 착지 먼지 (화분 양옆)
      const k = (u * 2) % 1
      if (k > 0.74 && k < 0.92) {
        const d = Math.round(((k - 0.74) / 0.18) * 2)
        const cx = u < 0.5 ? -3 : 0
        dot(5 + cx - d, 28 - (d > 1 ? 1 : 0), 'rgba(255,248,234,0.75)', 2, 1)
        dot(17 + cx + d, 28 - (d > 1 ? 1 : 0), 'rgba(255,248,234,0.75)', 2, 1)
      }
      break
    }
    case 'rain':
    case 'snow': {
      const rain = a === 'rain'
      if (rain) {
        dot(6, top - 8, '#AEB6C6', 9, 1)
        dot(4, top - 7, '#AEB6C6', 14, 2)
        dot(5, top - 5, '#8D96A8', 12, 1)
      }
      const until = rain ? 0.8 : 0.62
      if (u < until)
        for (let i = 0; i < 7; i++) {
          const k = (t * (rain ? 1.4 : 0.6) + i / 7) % 1
          const x = 3 + ((i * 5) % 18) + (rain ? 0 : Math.round(Math.sin(t * 2 + i) * 1.2))
          const y = top - (rain ? 4 : 9) + k * (rain ? 7 : 12)
          dot(x, y, rain ? '#9FD0FF' : SHINE, 1, rain ? 2 : 1)
        }
      // 눈이 소복 → 털면 양옆으로 흩어진다
      if (!rain && u > 0.3 && u < 0.62) for (let x = 7; x <= 16; x++) dot(x, top + (x % 3 === 0 ? 1 : 0) - 1, SHINE)
      if (!rain && u >= 0.62 && u < 0.85) {
        const k = (u - 0.62) / 0.23
        for (let i = 0; i < 6; i++) dot(12 + (i % 2 ? 1 : -1) * (4 + k * (5 + i)), top + k * (4 + i * 2), SHINE)
      }
      if (rain && u > 0.8) for (const [x, y] of [[7, 3], [15, 2], [11, 6]]) spark(x, top + y, ((u - 0.8) / 0.2 + x * 0.13) % 1, SHINE)
      break
    }
    case 'bird': {
      // 오른쪽 위에서 날아와 앉아 지저귀고 왼쪽으로 날아간다
      const perch: [number, number] = [17, top + 1]
      let bx = perch[0]
      let by = perch[1]
      const fly = u < 0.2 || u > 0.8
      if (u < 0.2) {
        const k = ease(u / 0.2)
        bx = 26 - (26 - perch[0]) * k
        by = top - 8 + (perch[1] - top + 8) * k + Math.sin(k * Math.PI) * -2
      } else if (u > 0.8) {
        const k = ease((u - 0.8) / 0.2)
        bx = perch[0] - k * 20
        by = perch[1] - k * 9
      }
      const dir = u > 0.8 ? -1 : 1
      dot(bx - 1, by - 1, SKY, 3, 2)
      dot(bx + (dir > 0 ? -1 : 1), by, SHINE)
      dot(bx - dir * 2, by - 1, '#FFB35C')
      dot(bx + dir * 2, by, '#6AA5CF')
      if (fly && Math.floor(t * 9) % 2) dot(bx - 1, by - 3, '#6AA5CF', 3, 1)
      else if (fly) dot(bx - 1, by + 1, '#6AA5CF', 3, 1)
      if (!fly)
        for (let i = 0; i < 2; i++) {
          const k = (t / 1.4 + i / 2) % 1
          const x = bx - 4 - i * 2
          const y = by - 3 - k * 5
          dot(x + 1, y, SHINE, 1, 3)
          dot(x + 2, y, SHINE)
          dot(x, y + 2, SHINE, 2, 1)
        }
      break
    }
    case 'bee': {
      const ax = t * 1.5
      const bx = 12 + Math.cos(ax) * 10
      const by = top + 5 + Math.sin(ax * 2) * 4
      for (let i = 1; i <= 3; i++) dot(12 + Math.cos(ax - i * 0.22) * 10, top + 5 + Math.sin((ax - i * 0.22) * 2) * 4, 'rgba(255,255,255,0.35)')
      dot(bx - 1, by, YELLOW, 3, 2)
      dot(bx, by, FACE, 1, 2)
      dot(bx + (Math.sin(ax) < 0 ? 2 : -2), by, FACE)
      if (Math.floor(t * 14) % 2) dot(bx - 1, by - 1, SHINE, 2, 1)
      else dot(bx, by - 2, SHINE, 2, 1)
      break
    }
    case 'ladybug': {
      // 화분 테를 따라 걷다가 끝에서 날아간다
      const k = seg(u, 0.05, 0.85)
      const fly = seg(u, 0.85, 1)
      const x = 5 + k * 13 + fly * 5
      const y = 22 - fly * 8 - (Math.floor(t * 8) % 2 && !fly ? 0 : 0)
      dot(x, y, RED, 2, 2)
      dot(x + (Math.floor(t * 6) % 2), y + 1, FACE)
      dot(x + 2, y + 1, FACE)
      if (fly > 0) dot(x, y - 1, SHINE, 2, 1)
      break
    }
    case 'fruit': {
      // 톡 떨어져 두 번 튀고 화분 옆에 멈춘다 (닿는 순간 납작)
      if (u < 0.2) break
      const k = seg(u, 0.2, 0.62)
      const fall = Math.min(1, k / 0.45)
      const ground = 27
      let y = top + 6 + (ground - top - 6) * fall * fall
      let x = 16 + k * 4
      if (k > 0.45) {
        const b = (k - 0.45) / 0.55
        y = ground - Math.abs(Math.sin(b * Math.PI * 2)) * (1 - b) * 5
        x = 16 + 0.45 * 4 + b * 2.4
      }
      const flat = k > 0.45 && y > ground - 0.6 && k < 1
      dot(x, y + (flat ? 1 : 0), '#FF9E3D', 2, flat ? 1 : 2)
      if (!flat) dot(x, y, '#FFD08A')
      break
    }
    case 'sneeze':
      if (u > 0.45 && u < 0.9) {
        const k = (u - 0.45) / 0.45
        for (let i = 0; i < 5; i++) dot(16 + k * (6 + i * 2), top + 3 + i * 2 + k * k * (5 + i), i % 2 ? '#62BF68' : '#9BDB86', 2, 1)
      }
      break
    case 'grow':
      // 양옆에서 위로 올라가는 화살표 둘 + 반짝
      for (let i = 0; i < 2; i++) {
        const k = (u * 3 + i * 0.5) % 1
        const x = i ? 21 : 2
        const y = 20 - k * 12
        dot(x, y, SHINE, 1, 4)
        dot(x - 1, y + 1, SHINE)
        dot(x + 1, y + 1, SHINE)
        dot(x - 2, y + 2, SHINE)
        dot(x + 2, y + 2, SHINE)
      }
      spark(12, Math.max(1, top - 2), (u * 3) % 1)
      break
    case 'twinkle':
      for (const [x, y, ph] of [[4, 3, 0], [20, 6, 0.3], [12, -2, 0.55], [6, 12, 0.8], [19, 14, 0.15], [15, 0, 0.45]]) spark(x, top + y, (t * 1.1 + ph) % 1.3)
      break
    case 'wind': {
      // 바람 줄 셋이 스쳐 지나가고 잎 하나가 날린다
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.9 + i / 3) % 1
        dot(-4 + k * 30, top + 3 + i * 6, 'rgba(255,255,255,0.5)', 4 - i, 1)
      }
      const k = seg(u, 0.3, 0.9)
      if (k > 0 && k < 1) dot(16 + k * 10, top + 4 + Math.sin(k * 8) * 2 + k * 6, '#62BF68', 2, 1)
      break
    }
    case 'hearts':
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.6 + i / 3) % 1
        if (k < 0.85) heart(5 + i * 6, top - 1 - k * 7, '#ff6b81')
      }
      break
    case 'rainbow': {
      // 왼쪽 위에 작은 무지개가 왼쪽부터 그려졌다가 사라진다
      const cols = ['#FF6B6B', '#FFB35C', '#FFD66B', '#8FD86B', '#6F9BEB']
      const show = seg(u, 0.12, 0.5)
      const hide = seg(u, 0.8, 1)
      cols.forEach((c, i) => {
        const r = 9 - i
        for (let deg = 180; deg <= 360; deg += 6) {
          const k = (deg - 180) / 180
          if (k > show || k < hide) continue
          const rad = (deg * Math.PI) / 180
          dot(Math.round(2 + Math.cos(rad) * r), Math.round(top + 6 + Math.sin(rad) * r), c)
        }
      })
      break
    }
    case 'firefly':
      for (let i = 0; i < 5; i++) {
        const x = 12 + Math.cos(t * 0.5 + i * 1.7) * (8 + i)
        const y = top + 8 + Math.sin(t * 0.7 + i * 2.3) * 7
        const on = Math.sin(t * 2.4 + i * 1.9) > -0.2
        if (!on) continue
        dot(x, y, '#E9FF8A')
        dot(x - 1, y, 'rgba(233,255,138,0.3)')
        dot(x + 1, y, 'rgba(233,255,138,0.3)')
        dot(x, y - 1, 'rgba(233,255,138,0.3)')
        dot(x, y + 1, 'rgba(233,255,138,0.3)')
      }
      break
    case 'squirrel': {
      // 나무 오른쪽 위에서 고개를 빼꼼 (귀 둘 · 눈 · 도토리)
      const up = u < 0.25 ? ease(seg(u, 0.12, 0.25)) : u > 0.85 ? 1 - ease(seg(u, 0.85, 0.96)) : 1
      if (up <= 0) break
      const x = 17
      const y = top + 5 - up * 4
      dot(x, y, '#C9925E', 4, Math.max(1, Math.round(up * 3)))
      dot(x, y - 1, '#A87545')
      dot(x + 3, y - 1, '#A87545')
      if (up > 0.6) {
        dot(x + 1, y + 1, FACE)
        dot(x + 3, y + 1, FACE)
        if (u > 0.45 && u < 0.8) dot(x + 4, y + 2 - (Math.floor(t * 6) % 2), '#8A5A3B', 2, 2)
      }
      break
    }
    case 'letters':
      // 글자 A · B · C 가 나무에서 차례로 열려 떠오른다
      ;['A', 'B', 'C'].forEach((ch, i) => {
        const k = seg(u, 0.08 + i * 0.22, 0.5 + i * 0.22)
        if (k <= 0 || k >= 1) return
        const x = 4 + i * 7
        const y = top + 3 - back(Math.min(1, k * 1.6), 1.4) * 7
        FONT[ch].forEach((row, r) => [...row].forEach((v, c) => v === '#' && dot(x + c, y + r, i === 1 ? YELLOW : SHINE)))
      })
      break
    case 'surprise':
      if (u < 0.7) {
        dot(12, top - 6, SHINE, 1, 3)
        dot(12, top - 2, SHINE)
      }
      break
    case 'dance':
      for (let i = 0; i < 2; i++) {
        const k = (t / 1.6 + i / 2) % 1
        const x = i ? 20 : 2
        const y = top + 4 - k * 6
        dot(x + 1, y, SHINE, 1, 3)
        dot(x + 2, y, SHINE)
        dot(x, y + 2, SHINE, 2, 1)
      }
      break
    case 'cheer': {
      const cols = ['#ff6b81', YELLOW, '#FFB35C', '#7FC96B', SHINE]
      if (u > 0.25)
        for (let i = 0; i < 9; i++) {
          const fall = ((t - T * 0.25) * 5 + i * 2.1) % 22
          dot(((i * 7) % 24) + Math.sin(t * 3 + i) * 0.8, top - 6 + fall, cols[i % 5], Math.floor(t * 4 + i) % 2 ? 2 : 1, Math.floor(t * 4 + i) % 2 ? 1 : 2)
        }
      break
    }
    case 'petalfall':
    case 'leaffall': {
      const cols = a === 'petalfall' ? ['#FFD0E0', PINK, SHINE] : ['#F6C25B', '#E8913A', '#C9642E']
      for (let i = 0; i < 8; i++) {
        const k = (t * 0.45 + i / 8) % 1
        dot(4 + ((i * 5) % 17) + Math.sin(k * 7 + i) * 2 + k * 3, top + 3 + k * (25 - top), cols[i % 3], Math.floor(t * 3 + i) % 2 ? 2 : 1, 1)
      }
      break
    }
    case 'yawn':
      // 하암 — 작은 숨 방울이 하나 떠오른다
      if (u > 0.3 && u < 0.8) {
        const k = seg(u, 0.3, 0.8)
        dot(19, 22 - k * 5, 'rgba(255,248,234,0.8)')
        if (k > 0.4) dot(20, 23 - k * 5, 'rgba(255,248,234,0.5)')
      }
      break
  }
}
