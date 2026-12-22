/*
 * 풍부한 몸짓 (12/23): 몸은 큰 칸 그대로, 소품은 반 칸으로 촘촘히. 몸 전체가 기울고 다리가 따로 뻗고 뒷모습까지 돈다.
 * 사용자가 준 레퍼런스에서 가져온 원리 (그림은 새로 그렸다):
 *   1) 두 가지 크기: 몸 = 한 칸, 모자 · 스케이트 · 눈덩이 = 반 칸에 명암 세 단계
 *   2) 몸짓 하나에 장면이 여럿: 웅크림 → 밀기 → 뻗은 채 오래 미끄러짐 → 거두기 → 뛰어 돌기 → 착지
 *   3) 따라오는 것: 모자 방울은 한 박자 늦게, 날이 긁은 자리에 얼음 가루와 자국
 * 그리는 법: 몸 칸(clawdCells)을 반 칸짜리 판(Raster)에 돌려 찍고, 소품을 얹은 뒤 한 번에 칠한다.
 *   좌표는 칸 단위, x = 몸 가운데에서 앞으로, y = 땅에서 위로. 땅에 놓이는 것(자국 · 눈덩이)은 몸을 따라 움직이지 않는다
 * 새 몸짓을 더하려면 RICH 에 장면 함수 하나를 쓰고 CLAWD_MOVES 에 길이를 적는다 (docs/char-motion-kit.md)
 */
import { clawdCells, type ClawdPose, type PixelKind } from './clawd'
import { back as overshoot, clamp01, ease, seg } from './motionKit'

/* ---------- 반 칸 판 ---------- */
const X0 = -30
const Y0 = -1
const GW = 128
const GH = 46

/** 자리 바꾸기: 돌리고(시계 방향 °) 늘인 뒤 옮긴다. 가운데 (px, py) 를 축으로 */
interface Xf { cos: number; sin: number; sx: number; sy: number; px: number; py: number; dx: number; dy: number }
const xf = (deg = 0, px = 0, py = 0, dx = 0, dy = 0, sx = 1, sy = 1): Xf => {
  const a = (deg * Math.PI) / 180
  return { cos: Math.cos(a), sin: Math.sin(a), sx, sy, px, py, dx, dy }
}
const apply = (m: Xf, x: number, y: number): [number, number] => {
  const u = (x - m.px) * m.sx
  const v = (y - m.py) * m.sy
  return [m.px + m.dx + u * m.cos + v * m.sin, m.py + m.dy - u * m.sin + v * m.cos]
}

class Raster {
  buf: (string | undefined)[] = new Array<string | undefined>(GW * GH)
  clear() {
    this.buf.fill(undefined)
    return this
  }
  /** 한 점 (반 칸) */
  dot(x: number, y: number, color: string) {
    const i = Math.floor((x - X0) * 2)
    const j = Math.floor((y - Y0) * 2)
    if (i >= 0 && i < GW && j >= 0 && j < GH) this.buf[j * GW + i] = color
  }
  /** 왼쪽 아래 (x, y) 에서 w × h 칸 */
  rect(x: number, y: number, w: number, h: number, color: string, m?: Xf) {
    if (!m) {
      for (let v = y + 0.25; v < y + h; v += 0.5) for (let u = x + 0.25; u < x + w; u += 0.5) this.dot(u, v, color)
      return
    }
    const pts = [apply(m, x, y), apply(m, x + w, y), apply(m, x, y + h), apply(m, x + w, y + h)]
    const lo = (k: 0 | 1) => Math.floor(Math.min(...pts.map((p) => p[k])) * 2) / 2
    const hi = (k: 0 | 1) => Math.max(...pts.map((p) => p[k]))
    for (let v = lo(1) + 0.25; v < hi(1); v += 0.5)
      for (let u = lo(0) + 0.25; u < hi(0); u += 0.5) {
        // 거꾸로 돌려 원래 네모 안인지 본다
        const a = u - m.px - m.dx
        const b = v - m.py - m.dy
        const s = (a * m.cos - b * m.sin) / m.sx + m.px
        const t = (a * m.sin + b * m.cos) / m.sy + m.py
        if (s >= x && s < x + w && t >= y && t < y + h) this.dot(u, v, color)
      }
  }
  /** 글자 그림: 한 글자 = 반 칸, 빈칸과 . 은 비움. (x, y) = 왼쪽 아래 */
  art(rows: readonly string[], pal: Record<string, string>, x: number, y: number, m?: Xf) {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; ) {
        const ch = row[i]
        let n = 1
        while (row[i + n] === ch) n++
        if (pal[ch]) this.rect(x + i / 2, y + (rows.length - 1 - j) / 2, n / 2, 0.5, pal[ch], m)
        i += n
      }
    })
  }
  /** 눈덩이: 왼쪽 위가 밝고 오른쪽 아래가 그늘. spin = 구른 각도(라디안), 붙은 눈 자국이 따라 돈다 */
  ball(cx: number, cy: number, r: number, spin = 0, sq = 1) {
    for (let v = -r - 0.5; v <= r + 0.5; v += 0.5)
      for (let u = -r - 0.5; u <= r + 0.5; u += 0.5) {
        const d = Math.hypot(u, v / sq)
        if (d > r) continue
        const lit = (-u * 0.55 + v * 0.85) / r
        this.dot(cx + u, cy + v, lit > 0.28 ? '#FFFFFF' : lit > -0.38 ? '#DCE9F8' : '#A9C4E4')
      }
    for (const [a, k] of [[0, 0.55], [2.2, 0.7], [4.1, 0.45]]) this.dot(cx + Math.cos(a - spin) * r * k, cy + Math.sin(a - spin) * r * k * sq, '#BCD2EC')
  }
  paint(c: CanvasRenderingContext2D, x: number, ground: number, p: number, face: 1 | -1) {
    const at = (i: number) => Math.round(x + face * (X0 + i / 2) * p)
    const up = (j: number) => Math.round(ground - (Y0 + j / 2) * p)
    for (let j = 0; j < GH; j++)
      for (let i = 0; i < GW; ) {
        const color = this.buf[j * GW + i]
        let n = 1
        while (i + n < GW && this.buf[j * GW + i + n] === color) n++
        if (color) {
          const a = at(i)
          const b = at(i + n)
          c.fillStyle = color
          c.fillRect(Math.min(a, b), up(j + 1), Math.abs(b - a), up(j) - up(j + 1))
        }
        i += n
      }
  }
}

/* ---------- 박자 ---------- */
/** 열쇠 장면: [초, 값, 빠르기]. 빠르기 = 이 값까지 가는 모양 ('in' 점점 빨리 · 'out' 확 갔다 천천히 · 'over' 지나쳤다 돌아옴 · 'cut' 그 순간 바뀜) */
type Key = readonly [number, number, ('in' | 'out' | 'over' | 'cut')?]
function key(t: number, ks: readonly Key[]): number {
  let [t0, v0] = ks[0]
  for (const [t1, v1, how] of ks) {
    if (t < t1) {
      const k = clamp01((t - t0) / Math.max(0.001, t1 - t0))
      if (how === 'cut') return v0
      const e = how === 'in' ? k * k * k : how === 'out' ? 1 - Math.pow(1 - k, 3) : how === 'over' ? overshoot(k, 2) : ease(k)
      return v0 + (v1 - v0) * e
    }
    t0 = t1
    v0 = v1
  }
  return v0
}

/* ---------- 장면 하나 ---------- */
interface Scene {
  /** 팔 · 눈 · 볼터치 (몸 그리기는 지금 있는 것을 그대로 쓴다) */
  pose?: ClawdPose
  /** 옆으로 옮긴 칸 · 뜬 칸 */
  dx?: number
  up?: number
  /** 몸 기울기(°, 앞으로 +) · 눌림 */
  tilt?: number
  sx?: number
  sy?: number
  /** 뒷다리 · 앞다리를 드는 각도(°, 뒤로 +) */
  rear?: number
  front?: number
  /** 도는 정도 (바퀴 수). 0 = 앞모습, 0.25 = 옆, 0.5 = 뒤 */
  turn?: number
  /** 보는 쪽 뒤집기 */
  flip?: boolean
  /** 털모자 (방울이 밀린 칸) · 스케이트 */
  hat?: [number, number]
  skates?: boolean
  /** 몸 뒤에, 몸 앞에 그릴 것 (땅 좌표) */
  behind?: (g: Raster) => void
  ahead?: (g: Raster) => void
}
type Play = (t: number, seed: number, kind: PixelKind) => Scene

/* ---------- 털모자 · 스케이트 ---------- */
const KNITS: readonly (readonly [string, string, string])[] = [
  ['#173F86', '#2F74D0', '#79B6F7'], // 파랑
  ['#8E2B33', '#D9484C', '#FF9A8F'], // 빨강
  ['#1F6A45', '#38A169', '#8BE0AE'], // 초록
  ['#8A5A12', '#E0A233', '#FFE08A'], // 노랑
  ['#7B2F63', '#D65F9E', '#FFB0D6'], // 분홍
]
/** 친구마다 어울리는 털실 색 (몸 색과 겹치지 않게) */
const KNIT_OF: Partial<Record<PixelKind, number>> = { clawd: 0, penguin: 1, snowman: 2, hermit: 0, reindeer: 2, chick: 0, octopus: 3, pumpkin: 2, mushroom: 3, bookworm: 1, cactus: 4 }
/** 머리가 넓지 않아 따로 적는 친구: 꽃게는 눈자루 위에 얹는다 */
const HEAD: Partial<Record<PixelKind, { top: number; l: number; r: number }>> = { hermit: { top: 10.5, l: -4, r: 4 } }
/** 머리 꼭대기 높이 (칸): 몸 칸에서 가장 높은 곳. 뿔이나 새싹처럼 가는 것은 빼고 */
function headTop(kind: PixelKind): { top: number; l: number; r: number } {
  const own = HEAD[kind]
  if (own) return own
  const cells = clawdCells({}, 1, kind).filter((k) => (k.z ?? 0) === 0 && k.w >= 5)
  const r0 = Math.min(...cells.map((k) => k.r))
  const near = cells.filter((k) => k.r <= r0 + 1)
  return { top: 10 - r0, l: Math.min(...near.map((k) => k.c)) - 9, r: Math.max(...near.map((k) => k.c + k.w)) - 9 }
}
const headCache = new Map<PixelKind, ReturnType<typeof headTop>>()
const headOf = (kind: PixelKind) => {
  let h = headCache.get(kind)
  if (!h) headCache.set(kind, (h = headTop(kind)))
  return h
}

function beanie(g: Raster, kind: PixelKind, m: Xf, lag: [number, number]) {
  const { top, l, r } = headOf(kind)
  const [d, mid, hi] = KNITS[KNIT_OF[kind] ?? 0]
  const x0 = Math.max(-6, l) - 0.5
  const w = Math.min(6, r) + 0.5 - x0
  const n = Math.round(w * 2)
  const at = (i: number, j: number, color: string) => g.rect(x0 + i / 2, top - 1 + j / 2, 0.5, 0.5, color, m)
  // 접은 단: 세로 골
  for (let j = 0; j < 4; j++) for (let i = 0; i < n; i++) at(i, j, j === 0 || i === 0 || i === n - 1 || i % 4 === 3 ? d : i % 4 === 0 || j === 3 ? hi : mid)
  // 몸통: 뒤로 기운 고깔, 꼬인 무늬
  const H = 7
  for (let j = 0; j < H; j++) {
    const k = j / (H - 1)
    const a = Math.round(1 + k * n * 0.1)
    const b = Math.round(n - 1 - Math.pow(k, 1.3) * n * 0.56)
    for (let i = a; i < b; i++) at(i, 4 + j, i === a || i >= b - 1 || j === H - 1 ? d : (i + Math.floor(j / 2) * 2) % 5 === 0 ? d : (i + j) % 5 < 2 ? hi : mid)
  }
  // 방울: 한 박자 늦게 따라온다
  const bx = x0 + n * 0.13 + lag[0]
  const by = top + 4.7 + lag[1]
  for (let v = -1.5; v <= 1.5; v += 0.5)
    for (let u = -1.5; u <= 1.5; u += 0.5) {
      const e = Math.hypot(u, v)
      if (e > 1.75) continue
      g.rect(bx + u, by + v, 0.5, 0.5, e > 1.3 ? ((u + v) * 2) % 2 ? mid : hi : (Math.round(u * 2 + v * 4) % 3 ? hi : '#FFFFFF'), m)
    }
}
/** 스케이트: 흰 부츠와 은빛 날. (x, 바닥) 은 발 가운데 */
const SKATE = ['.www..', '.wwws.', 'kkkkkk']
const SKATE_PAL = { w: '#F4F7FC', s: '#B9C6D6', k: '#93A9BE' }

const legless = (kind: PixelKind) => kind === 'cactus' || kind === 'snowman' || kind === 'worm'
const isEye = (color: string) => /^#[0-3]/.test(color)
/** 뒷모습에서 등 색으로 덮을 색 (배 · 주둥이) */
const BACK_OF: Partial<Record<PixelKind, readonly [string, string]>> = { penguin: ['#FFF8EA', '#5F7FC4'], reindeer: ['#F3DDBB', '#B9824F'] }

/** 판은 하나를 지우고 다시 쓴다 (그리기는 한 번에 하나씩) */
const sheet = new Raster()

/** 장면을 그린다 */
function drawScene(c: CanvasRenderingContext2D, x: number, ground: number, p: number, s: Scene, base: ClawdPose, face: 1 | -1, kind: PixelKind) {
  const g = sheet.clear()
  s.behind?.(g)
  const turn = (((s.turn ?? 0) % 1) + 1) % 1
  const view = turn < 0.13 || turn > 0.87 ? 'front' : turn < 0.37 || turn > 0.63 ? 'side' : 'back'
  // 옆을 볼 땐 좁아지고, 반 바퀴를 넘으면 반대쪽을 본다
  const mirror = (s.flip ? -1 : 1) * (turn > 0.5 && view !== 'front' ? -1 : 1)
  const narrow = view === 'side' ? 0.66 : 1
  const pose: ClawdPose = { ...s.pose, skin: base.skin, skinT: base.skinT, outfit: s.hat ? undefined : base.outfit }
  const foot = s.skates ? 0.5 : 0
  const lift = (s.up ?? 0) + foot
  const dx = s.dx ?? 0
  const sx = (s.sx ?? 1) * narrow * mirror
  const sy = s.sy ?? 1
  const tilt = s.tilt ?? 0
  /** 몸: 엉덩이(땅에서 두 칸 위)를 축으로 기운다. 눌리면 엉덩이도 내려온다 */
  const HIP = legless(kind) ? 0 : 2
  const body = xf(tilt * mirror, 0, HIP, dx, lift - (1 - sy) * HIP, sx, sy)
  const cells = clawdCells(pose, 1, kind)
  const legs = legless(kind) ? [] : cells.filter((k) => k.r >= 8 && k.w <= 4 && !k.z)
  const rest = cells.filter((k) => !legs.includes(k))
  const shade = view === 'back' ? 0.86 : 1
  const paint = (k: (typeof cells)[number]) => {
    const face = k.z === 1 && k.r < 8 && k.c > 3 && k.c < 14
    if (face && (view === 'back' || (view === 'side' && isEye(k.color) && k.c < 9))) return
    const cover = view === 'back' ? BACK_OF[kind] : undefined
    const base0 = cover && k.color === cover[0] ? cover[1] : k.color
    const color = shade < 1 ? darker(base0, shade) : base0
    // 얼굴(눈 · 볼 · 부리)은 돌리지 않고 자리만 옮긴다: 기울어도 눈이 네모반듯하다
    if (k.z === 1 && k.w * k.h <= 6 && Math.abs(tilt) > 1) {
      const [ex, ey] = apply(body, k.c - 9 + k.w / 2, 10 - k.r - k.h / 2)
      const w = Math.max(0.5, Math.round(k.w * narrow * 2) / 2)
      return g.rect(Math.round((ex - w / 2) * 2) / 2, Math.round((ey - k.h / 2) * 2) / 2, w, k.h, color)
    }
    g.rect(k.c - 9, 10 - k.r - k.h, k.w, k.h, color, body)
  }
  for (const k of rest) if ((k.z ?? 0) < 0) paint(k)
  // 다리: 뒤쪽 둘과 앞쪽 둘이 따로 움직인다. 엉덩이에 붙어 돌고, 많이 들면 조금 길어진다
  const hung = new Map<string, { cells: typeof cells; x: number }>()
  for (const k of legs) {
    const id = String(Math.round(k.c + k.w / 2 - 0.5))
    const near = [...hung.values()].find((v) => Math.abs(v.x - (k.c + k.w / 2 - 9)) < 1.6)
    if (near) near.cells.push(k)
    else hung.set(id, { cells: [k], x: k.c + k.w / 2 - 9 })
  }
  const hips = [...hung.values()].sort((a, b) => a.x - b.x)
  hips.forEach((leg) => {
    const rear = leg.x < 0
    const deg = (rear ? s.rear : s.front) ?? 0
    const [hx, hy] = apply(body, leg.x, HIP)
    const long = 1 + Math.min(1, Math.abs(deg) / 70) * 1.35
    // 서 있는 다리는 땅까지 닿게 길이를 맞춘다
    const reach = Math.abs(deg) < 8 ? Math.max(0.4, (hy - lift) / HIP) : long
    const m: Xf = { ...xf(deg * mirror, leg.x, HIP, hx - leg.x, hy - HIP, 1, reach) }
    for (const k of leg.cells) g.rect(k.c - 9, 10 - k.r - k.h, k.w, k.h, rear && Math.abs(deg) > 20 ? darker(k.color, 0.88) : k.color, m)
    if (s.skates) g.art(SKATE, SKATE_PAL, leg.x - 1.2, -0.5 / reach, { ...m, sy: m.sy })
  })
  if (s.skates && legless(kind)) for (const fx of [-3.5, 3.5]) g.art(SKATE, SKATE_PAL, fx - 1.5 + dx, (s.up ?? 0) - 0.5)
  for (const k of rest) if (!k.z) paint(k)
  // 옆모습이면 몸 뒤쪽에 그늘 띠
  if (view === 'side') for (const k of rest) if (!k.z && k.w >= 8) g.rect(k.c - 9, 10 - k.r - k.h, k.w * 0.3, k.h, darker(k.color, 0.8), body)
  for (const k of rest) if ((k.z ?? 0) > 0) paint(k)
  if (s.hat) beanie(g, kind, body, s.hat)
  s.ahead?.(g)
  g.paint(c, x, ground, p, face)
}
const darkCache = new Map<string, string>()
function darker(hex: string, k: number): string {
  if (hex[0] !== '#') return hex
  const id = hex + k
  let v = darkCache.get(id)
  if (!v) {
    const n = hex.length === 4 ? hex.slice(1).replace(/./g, '$&$&') : hex.slice(1)
    v = '#' + [0, 2, 4].map((i) => Math.round(parseInt(n.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')
    darkCache.set(id, v)
  }
  return v
}

/* ---------- 효과 ---------- */
const ICE = '#CFEBFF'
const ICE_D = '#7FB4DA'
/** 날이 지나간 얼음 자국: x0 → x1, 군데군데 끊긴다 */
const track = (g: Raster, x0: number, x1: number, fade: number) => {
  const [a, b] = x0 < x1 ? [x0, x1] : [x1, x0]
  for (let u = a; u < b; u += 0.5) {
    const n = Math.abs(Math.round(u * 2) * 7) % 11
    if (n / 11 < fade) continue
    g.dot(u + 0.25, -0.25, n % 4 ? ICE_D : ICE)
  }
}
/** 얼음 가루: (x, y) 에서 dir 쪽으로 튀어 포물선으로 떨어진다. k = 0~1 */
const spray = (g: Raster, x: number, y: number, dir: number, k: number, n = 7) => {
  if (k <= 0 || k >= 1) return
  for (let i = 0; i < n; i++) {
    const v = 0.6 + ((i * 37) % 10) / 10
    const px = x + dir * k * (2.5 + v * 5)
    const py = y + Math.sin(Math.min(1, k * 1.15) * Math.PI) * (0.8 + ((i * 53) % 10) / 4.5)
    if (k > 0.5 + (i % 4) * 0.14) continue
    g.dot(px, Math.max(0, py), i % 3 ? '#FFFFFF' : ICE)
  }
}
const PUFF = ['#FFFFFF', '#DCE9F8', '#BCD2EC']
/** 뽀얀 눈가루 구름이 퍼지며 사라진다 */
const puff = (g: Raster, x: number, y: number, k: number, r = 3) => {
  if (k <= 0 || k >= 1) return
  for (let i = 0; i < 9; i++) {
    const a = (i * Math.PI * 2) / 9 + 0.3
    const d = r * (0.4 + k * 1.2)
    const s = (1 - k) * (1 + (i % 3) * 0.4)
    for (let v = -s; v <= s; v += 0.5) for (let u = -s; u <= s; u += 0.5) if (Math.hypot(u, v) <= s) g.dot(x + Math.cos(a) * d + u, Math.max(0, y + Math.sin(a) * d * 0.7 + v), PUFF[i % 3])
  }
}
const spark = (g: Raster, x: number, y: number, on: boolean, color = '#FFE39A') => {
  if (!on) return
  for (const [u, v] of [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) g.dot(x + u, y + v, u || v ? color : '#FFFFFF')
}

/* ---------- 스케이트 ---------- */
export const SKATE_SEC = 6.6
const skate: Play = (t) => {
  // 오른쪽으로 밀고 나감 → 돌아서서 왼쪽으로 → 뛰어서 두 바퀴 → 착지해 미끄러지며 제자리로
  const dx = key(t, [[0.5, 0], [1.0, 2.6, 'in'], [2.1, 6, 'out'], [2.5, 6], [2.9, 4.4, 'in'], [3.8, -4, 'out'], [4.1, -5], [4.85, -4], [5.9, 0, 'out']])
  const left = t >= 2.35 && t < 4.3
  const air = t >= 4.1 && t < 4.85
  const push1 = seg(t, 0.55, 0.95)
  const push2 = seg(t, 2.55, 2.9)
  const land = t - 4.85
  const kick = key(t, [[0.55, 0], [0.7, -14, 'out'], [1.0, 82, 'over'], [1.75, 74], [2.05, 0, 'in'], [2.5, 0], [2.62, -14], [2.92, 80, 'over'], [3.5, 72], [3.8, 0, 'in'], [4.85, 0], [5.15, 84, 'over'], [5.75, 76], [6.0, 0, 'in']])
  const tilt = key(t, [[0.4, 0], [0.65, 9], [1.0, 17, 'over'], [1.75, 13], [2.05, 0], [2.5, 3], [2.62, 9], [2.92, 17, 'over'], [3.5, 13], [3.85, 0], [4.05, 6], [4.2, 0, 'cut'], [4.85, 0], [5.15, 19, 'over'], [5.75, 14], [6.05, 0, 'over']])
  const sy = key(t, [[0.35, 1], [0.6, 0.86], [0.95, 1.04, 'out'], [1.2, 1], [2.45, 1], [2.62, 0.88], [2.9, 1.04, 'out'], [3.1, 1], [3.85, 1], [4.06, 0.78], [4.2, 1.12, 'out'], [4.7, 1.04], [4.85, 1, 'cut'], [4.93, 0.78, 'out'], [5.2, 1.03, 'over'], [5.4, 1]])
  const k = air ? (t - 4.1) / 0.75 : 0
  const up = air ? Math.pow(Math.sin(k * Math.PI), 0.75) * 5 : 0
  // 두 바퀴: 뜰 때 가장 빠르다
  const turn = air ? 0.5 + ease(k) * 1.5 : 0
  const glide = (t > 1.0 && t < 1.85) || (t > 2.95 && t < 3.6) || t > 5.15
  const v = key(t, [[0.5, 0], [0.95, 1, 'in'], [2.0, 0.2, 'out'], [2.55, 0], [2.95, 1, 'in'], [3.8, 0.2, 'out'], [4.1, 0], [4.9, 1, 'cut'], [5.9, 0, 'out']])
  // 방울: 나아가면 뒤로, 뛰면 아래로, 착지하면 앞으로 넘어온다
  const lag: [number, number] = [air ? Math.sin(k * 12) * 1.2 : -v * 0.8 + (land > 0 && land < 0.25 ? 1 : 0), air ? (k < 0.5 ? -0.8 : 0.9) : Math.sin(t * 9) * v * 0.35]
  const tada = t > 6.05
  return {
    dx, up, tilt, sy, rear: kick, front: t > 1.95 && t < 2.35 ? Math.sin(seg(t, 1.95, 2.35) * Math.PI) * -26 : 0, turn, flip: left && !air,
    sx: air ? 0.94 : 1 + (1 - sy) * 0.35, hat: lag, skates: true,
    pose: { armF: tada ? 2 : glide ? 2 : air ? 1 : v > 0.3 ? 1 : 0, armB: tada ? 2 : glide ? 1 : air ? 1 : 0, eyes: tada || t > 5.1 ? 'happy' : t > 3.86 && t < 4.15 ? 'closed' : 'open', blink: t % 2.3 < 0.12, blush: t > 5.1 },
    behind: (g) => {
      if (t > 0.55) track(g, -3, Math.min(dx, 6) + 2, clamp01((t - 1.9) / 1.4))
      if (t > 2.55) track(g, 8, dx - 3, clamp01((t - 3.9) / 1.4))
      if (land > 0) track(g, -7, dx + 2, clamp01((t - 5.9) / 0.8))
      if (t < 0.4) puff(g, 0, 3, t / 0.4, 5)
    },
    ahead: (g) => {
      spray(g, dx - 4, 0.6, -1, push1 < 1 ? push1 : seg(t, 0.9, 1.4), 8)
      spray(g, dx + 4, 0.6, 1, push2 < 1 ? push2 : seg(t, 2.88, 3.3), 8)
      if (land > 0) for (const d of [-1, 1]) spray(g, dx + d * 4, 0.4, d, land / 0.5, 9)
      if (tada) for (const [i, [x, y]] of ([[-8, 11], [8, 13], [9, 6]] as const).entries()) spark(g, x, y, Math.sin(t * 12 + i * 2) > -0.2)
    },
  }
}

/* ---------- 눈사람 만들기 ---------- */
export const SNOWMAN_SEC = 8.2
const HATTOP = ['..kkkkkk..', '..kkkkkk..', '..kggkkk..', '..rrrrrr..', 'kkkkkkkkkk']
const HATTOP_PAL = { k: '#4A4E5C', g: '#767C8E', r: '#E2504C' }
const buildSnowman: Play = (t) => {
  const SX = 13.5 // 눈사람이 서는 자리
  // 굴려서 키우기: 뒤에서 밀고 간다
  const roll = key(t, [[0.45, 0], [2.0, 1]])
  const r1 = 1 + roll * 3
  const ballX = key(t, [[0.45, 4.5], [2.0, SX]])
  const dx = key(t, [[0.45, -4.5], [2.0, 0.5], [2.35, 0]])
  const rolling = t > 0.45 && t < 2.0
  const step = Math.floor(t * 9) % 2
  // 둘째 눈덩이: 머리 위로 번쩍 → 얹기
  const lift2 = key(t, [[2.45, 0], [2.95, 1, 'over'], [3.3, 1], [3.55, 0, 'in']])
  const put2 = seg(t, 3.3, 3.6)
  const put3 = seg(t, 4.2, 4.6)
  const plop = Math.max(0, 1 - Math.abs(t - 3.66) / 0.12) + Math.max(0, 1 - Math.abs(t - 4.66) / 0.12) * 0.7
  const face = [4.95, 5.12, 5.35, 5.55, 5.7]
  const hatIn = seg(t, 5.9, 6.25)
  const hatY = 14.2 + (1 - hatIn * hatIn) * 9 + (t > 6.25 && t < 6.45 ? Math.sin(seg(t, 6.25, 6.45) * Math.PI) * 0.7 : 0)
  const bye = seg(t, 7.6, 8.1)
  const cheer = t > 6.4 && t < 7.5
  const hop2 = Math.abs(Math.sin((t - 6.4) * Math.PI * 2.4))
  const heave = t > 2.45 && t < 3.6
  const toss = t > 3.95 && t < 4.6
  const deco = t > 4.8 && t < 5.85
  return {
    dx, up: cheer ? hop2 * 1.5 : 0,
    tilt: rolling ? 13 + step * 2 : heave ? key(t, [[2.45, 16], [2.95, -9, 'over'], [3.3, -6], [3.6, 12, 'in']]) : toss ? key(t, [[3.95, 0], [4.12, -10], [4.3, 8, 'out'], [4.6, 0]]) : deco ? 5 : 0,
    sy: t < 0.45 ? 0.86 : t > 2.35 && t < 2.6 ? 0.84 : cheer && hop2 < 0.15 ? 0.9 : 1,
    rear: rolling ? (step ? 26 : -12) : 0, front: rolling ? (step ? -12 : 26) : 0,
    hat: [rolling ? -0.5 : cheer ? 0 : -lift2 * 0.6, cheer ? (hop2 > 0.5 ? -0.5 : 0.4) : 0],
    pose: {
      look: 1, armF: rolling ? 0 : heave && t < 3.35 ? 3 : toss && t < 4.25 ? 3 : cheer ? 2 : deco ? (Math.floor(t * 6) % 2 ? 1 : 2) : 1, armB: heave && t < 3.35 ? 3 : cheer ? 2 : 0,
      eyes: cheer || t > 7.5 ? 'happy' : t > 2.5 && t < 2.8 ? 'closed' : 'open', blink: t % 2.6 < 0.12, blush: t > 6.4, lookUp: heave || toss || (t > 5.85 && t < 6.4),
    },
    behind: (g) => {
      // 굴러온 자리에 눈길
      if (t > 0.45) for (let u = -6; u < ballX - r1; u += 0.5) if ((Math.abs(u * 14) | 0) % 5) g.dot(u, -0.25, '#BCD2EC')
    },
    ahead: (g) => {
      if (t < 0.45) {
        // 손으로 뭉치기
        g.ball(4.5, 1, 0.6 + (t / 0.45) * 0.5)
        spray(g, 4.5, 0.6, t < 0.2 ? 1 : -1, (t * 5) % 1, 4)
        return
      }
      if (bye > 0) puff(g, SX, 6, bye, 6)
      if (bye > 0.35) return
      const sq = 1 - plop * 0.14
      const wob = t > 2 ? 0 : Math.sin(t * 22) * 0.15
      g.ball(ballX, r1 * sq + wob, r1, roll * 9, sq)
      if (rolling) spray(g, ballX + r1, 0.3, 1, (t * 2.6) % 1, 4)
      if (t > 2.45) {
        const R = 2.9
        const hx = dx + 0.5
        const y2 = put2 > 0 ? 7.6 * sq + 5.5 * (1 - put2) + Math.sin(put2 * Math.PI) * 3 : 1.6 + lift2 * 12
        const x2 = put2 > 0 ? hx + (SX - hx) * put2 : hx + (1 - lift2) * 8
        g.ball(x2, y2, t < 2.7 ? 1.2 + seg(t, 2.45, 2.7) * (R - 1.2) : R, t * 2 * (put2 < 1 ? 1 : 0), put2 >= 1 ? sq : 1)
      }
      if (t > 3.95) {
        const y3 = put3 > 0 ? 11.9 * sq + 2 * (1 - put3) + Math.sin(put3 * Math.PI) * 4 : 10 + key(t, [[3.95, -7], [4.15, 1.5, 'out']])
        const x3 = put3 > 0 ? dx + 4 + (SX - dx - 4) * put3 : dx + 4
        g.ball(x3, y3, 2.2, put3 < 1 ? t * 3 : 0)
      }
      // 얼굴 · 단추 · 팔: 하나씩 콕콕
      const pin = (i: number, x: number, y: number, draw: () => void) => {
        if (t < face[i]) return
        draw()
        if (t < face[i] + 0.12) for (const [u, v] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) g.dot(x + u * 1.2, y + v * 1.2, '#FFE39A')
      }
      pin(0, SX - 1, 12.4, () => g.rect(SX - 1.5, 12, 0.5, 1, '#2A2E3A'))
      pin(1, SX + 0.5, 12.4, () => g.rect(SX + 0.5, 12, 0.5, 1, '#2A2E3A'))
      pin(2, SX - 1, 11.2, () => {
        // 당근: 클라드 쪽을 본다
        g.rect(SX - 1, 11, 1.5, 1, '#FF9E3D')
        g.rect(SX - 2, 11, 1, 0.5, '#FF9E3D')
        g.rect(SX - 2.5, 11, 0.5, 0.5, '#E07A1F')
      })
      pin(3, SX, 8.4, () => {
        g.rect(SX - 0.5, 8.5, 0.5, 0.5, '#2A2E3A')
        g.rect(SX - 0.5, 7, 0.5, 0.5, '#2A2E3A')
      })
      pin(4, SX + 3, 9, () => {
        for (let i = 0; i < 5; i++) {
          g.dot(SX + 2.8 + i * 0.5, 8.4 + i * 0.5, '#9A6B43')
          g.dot(SX - 2.8 - i * 0.5, 8.4 + i * (cheer && Math.floor(t * 7) % 2 ? 0.5 : 0.25), '#9A6B43')
        }
      })
      if (hatIn > 0) g.art(HATTOP, HATTOP_PAL, SX - 2.5, hatY - 0.5)
      if (cheer) for (const [i, [x, y]] of ([[SX - 5, 14], [SX + 5, 13], [SX + 4, 17]] as const).entries()) spark(g, x, y, Math.sin(t * 11 + i * 2) > -0.1)
    },
  }
}

/* ---------- 눈썰매 ---------- */
export const SLED_SEC = 6
const SLED = [
  '..........................rrr.',
  '.........................rRDDr',
  '..........................rDrD',
  'RRRRRRRRRRRRRRRRRRRRRRRRRRRrD.',
  'rrrrrrrrrrrrrrrrrrrrrrrrrrrD..',
  '...sS.......sS.......sS...s...',
  '...sS.......sS.......sSs......',
  'ssssssssssssssssssssss........',
]
const SLED_PAL = { r: '#E2504C', R: '#FF8A7D', D: '#B83C39', s: '#C9C3B8', S: '#8892A6' }
const sled: Play = (t, _seed, kind) => {
  // 밀고 오기 → 올라타기 → 발로 밀기 → 내려가기 → 둔덕에서 붕 → 쿵, 눈더미에 콕 → 머리에 쌓인 눈 털기
  const dx = key(t, [[0.1, -5], [1.0, -2.5, 'out'], [1.5, -2.5], [1.7, -4], [2.3, 1, 'in'], [3.6, 5], [3.85, 6, 'out'], [4.4, 6], [5.6, 0]])
  const tow = t < 1.05
  const hopOn = seg(t, 1.05, 1.45)
  const ride = t > 1.7 && t < 3.72
  const air = seg(t, 2.5, 3.3)
  const flying = air > 0 && air < 1
  const up = flying ? Math.sin(air * Math.PI) * 5.5 : 0
  const crash = t - 3.72
  const buried = crash > 0 && t < 4.75
  const shake = t > 4.45 && t < 4.95
  const home = t > 5.0
  const step = Math.floor(t * 8) % 2
  const sledX = tow ? dx + 14.5 : t > 4.95 ? 6.5 : dx + 0.5
  const seat = hopOn >= 1 && !home
  const pitch = flying ? key(air, [[0, 0], [0.25, -16], [0.75, 12], [1, 4]]) : ride ? -4 + Math.sin(t * 30) * 1.2 : 0
  const wob = shake ? Math.sin(t * 60) * 9 : 0
  return {
    dx: tow ? dx : dx - (1 - hopOn) * 0 + (shake ? Math.sin(t * 60) * 0.35 : 0),
    up: (hopOn > 0 && hopOn < 1 ? Math.sin(hopOn * Math.PI) * 5 + hopOn * 1.2 : 0) + (seat ? 0.6 : 0) + (flying ? up + Math.sin(air * Math.PI) * 1.6 : 0) + (home && t < 5.3 ? Math.sin(seg(t, 5.0, 5.3) * Math.PI) * 2.6 : 0),
    tilt: tow ? 7 + step * 2 : t < 1.7 ? key(t, [[1.45, 0], [1.6, -9], [1.75, 10, 'out']]) : ride ? pitch - 6 : crash > 0 && crash < 0.3 ? key(crash, [[0, 0], [0.08, 20, 'out'], [0.3, 0]]) : wob,
    sy: hopOn > 0.95 && t < 1.55 ? 0.86 : crash > 0 && crash < 0.12 ? 0.8 : t > 3.3 && t < 3.42 ? 0.86 : home && t < 5.15 ? 0.88 : 1,
    rear: tow || home ? (step ? 24 : -10) * (t > 5.6 ? 0 : 1) : flying ? 34 : 0,
    front: tow || home ? (step ? -10 : 24) * (t > 5.6 ? 0 : 1) : flying ? -30 : 0,
    flip: home && t < 5.6,
    hat: [ride ? -1 : wob * 0.06, flying ? (air < 0.5 ? -0.6 : 1) : crash > 0 && crash < 0.3 ? 0.9 : 0],
    pose: {
      sit: seat, look: 1, armF: tow ? 0 : flying ? 3 : ride ? 1 : 0, armB: flying ? 3 : ride && t > 2.2 ? 2 : 0,
      eyes: buried ? (shake ? 'closed' : crash < 0.25 ? 'closed' : 'wide') : flying || home ? 'happy' : ride ? 'wide' : 'open', blink: t % 2.4 < 0.1, blush: home,
    },
    behind: (g) => {
      // 내려가는 동안 눈길 자국
      if (t > 1.7) track(g, -4, dx + 6, clamp01((t - 4.6) / 1.2))
      // 스치는 바람
      if (ride) for (let i = 0; i < 5; i++) {
        const k = (t * 2.4 + i * 0.23) % 1
        const y = 3 + ((i * 29) % 11) + up * 0.6
        g.rect(dx - 8 - k * 9, y, 2.5 * (1 - k) + 0.5, 0.5, '#5C6C92')
      }
      if (t < 5.9) {
        const m = xf(tow ? 0 : flying || ride ? pitch : 0, sledX, 0, 0, tow ? 0 : up)
        const gone = seg(t, 5.3, 5.9)
        if (gone < 0.5) g.art(SLED, SLED_PAL, sledX - 7, 0, m)
        else puff(g, sledX, 1.5, gone, 3)
      }
    },
    ahead: (g) => {
      if (ride && !flying) spray(g, dx - 4, 0.3, -1, (t * 3.2) % 1, 7)
      if (t > 3.3 && t < 3.7) for (const d of [-1, 1]) spray(g, dx + d * 5, 0.3, d, (t - 3.3) / 0.4, 8)
      // 눈더미: 부딪히면 와르르
      if (t > 3.3 && t < 5.9) {
        const k = crash > 0 ? Math.min(1, crash / 0.25) : 0
        const melt = seg(t, 5.2, 5.9)
        const H = (5 - k * 2) * (1 - melt)
        const X = 17
        for (let u = -5.5; u <= 5.5; u += 0.5) {
          const top = H * Math.sqrt(Math.max(0, 1 - (u / 5.7) ** 2)) + (Math.round(u * 6) % 3) * 0.25
          for (let v = 0; v < top; v += 0.5) g.dot(X + u, v + 0.1, v > top - 1 ? '#FFFFFF' : u < 0 ? '#DCE9F8' : '#BCD2EC')
        }
      }
      if (crash > 0) {
        puff(g, dx + 8, 4, crash / 0.5, 5)
        spray(g, dx + 6, 3, -1, crash / 0.7, 10)
      }
      // 모자에 소복이 쌓인 눈 → 털어 낸다
      if (buried && !shake) {
        const h = headOf(kind)
        const w = Math.min(6, h.r) - Math.max(-6, h.l)
        for (let i = 0; i <= w * 2; i++) {
          // 모자 비탈을 따라 앉은 눈
          const k = i / (w * 2)
          const y = h.top + 0.6 + (k < 0.45 ? 4.2 : 4.2 - (k - 0.45) * 5.4) - (crash < 0.12 ? 2 : 0)
          for (let v = 0; v < 0.6 + Math.sin(k * Math.PI) * 1.3; v += 0.5) g.dot(dx + h.l + i / 2, y + v, v > 0.4 ? '#FFFFFF' : '#DCE9F8')
        }
      }
      if (t > 4.45 && t < 5.1) for (const d of [-1, 1]) spray(g, dx + d * 3, 13, d, (t - 4.45) / 0.65, 9)
    },
  }
}

/* ---------- 편지 배달 ---------- */
export const LETTER_SEC = 8.6
const PAPER = { d: '#C9A98A', b: '#F3E3CB', B: '#FFF6E6', l: '#DDC3A4', r: '#E2504C', w: '#FFFFFF', R: '#B83C39', g: '#4FA35A', y: '#FFD66B', o: '#D97757', k: '#5A6072' }
// 앞면: 받는 곳 줄 셋, 우표(작은 클라드), 소인
const ENV_FRONT = [
  'dddddddddddddddddddddddddd',
  'dbbbbbbbbbbbbbbbbbbbbbbbbd',
  'dbbbbbbbbbbbbkkbbwrwrwrwbd',
  'dbbbbbbbbbbbkbbkbrooooorbd',
  'dbbkkkkbbbbbkbbkbwokokowbd',
  'dbbbbbbbbbbbbkkbbrooooorbd',
  'dbbkkkkkkkbbbbbbbwobobowbd',
  'dbbbbbbbbbbbbbbbbrwrwrwrbd',
  'dbbkkkkkbbbbbbbbbbbbbbbbbd',
  'dbbbbbbbbbbbbbbbbbbbbbbbbd',
  'dbbkkkkkkkkbbbbbbbbbbbbbbd',
  'dbbbbbbbbbbbbbbbbbbbbbbbbd',
  'dbbbbbbbbbbbbbbbbbbbbbbbbd',
  'dbbbbbbbbbbbbbbbbbbbbbbbbd',
  'dddddddddddddddddddddddddd',
]
const EW = 13
const EH = 7.5
/** 편지지: 윗줄 겨울 무늬 + 글 줄 + 하트 */
const SHEET = [
  'wwwwwwwwwwwwwwwwwwwwww',
  'wgwrwgwrwgwrwgwrwgwrww',
  'wwwwwwwwwwwwwwwwwwwwww',
  'wkkkkkwwwwwwwwwwwwwwww',
  'wwwwwwwwwwwwwwwwwwwwww',
  'wkkkkkkkkkkkkkkkkwwwww',
  'wwwwwwwwwwwwwwwwwwwwww',
  'wkkkkkkkkkkkkkwwwwwwww',
  'wwwwwwwwwwwwwwwwwwwwww',
  'wkkkkkkkkkkkkkkkwwwwww',
  'wwwwwwwwwwwwwwwrwrwwww',
  'wwwwwwwwwwwwwwwrrrwwww',
  'wwwwwwwwwwwwwwwwrwwwww',
  'wwwwwwwwwwwwwwwwwwwwww',
]
/** 선물 쿠폰: 가장자리 톱니, 별 */
const COUPON = [
  'yyyyyyyyyyyyyyyyyyyyyyyyyy',
  'yrrrrrrrrrrRrrrrrrrrrrrrry',
  'yrrrrryrrrryrrrrrrrrrrrrry',
  '.rrrryyyrrrRrrwwwwwwwwwrr.',
  '.ryyyyyyyyryrrrrrrrrrrrrr.',
  'yrryyyyyyrrRrrwwwwwwwrrrry',
  'yrryyyyyyrryrrrrrrrrrrrrry',
  'yrryyrryyrrRrrwwwwwwwwrrry',
  'yrrrrrrrrrryrrrrrrrrrrrrry',
  'yyyyyyyyyyyyyyyyyyyyyyyyyy',
]
const letter: Play = (t, _seed, kind) => {
  const EX = 15 // 봉투가 서는 자리
  // 들고 옴 → 던짐 → 봉투가 커지며 앞면 → 뒤집힘 → 덮개 열림 → 편지가 올라옴 → 읽기 → 쿠폰이 쑥 → 신남
  const fly = seg(t, 1.15, 1.75)
  const grow = key(fly, [[0, 0.34], [1, 1, 'over']])
  const flipK = seg(t, 2.75, 3.2)
  const back0 = flipK > 0.5
  const wide = Math.max(0.06, Math.abs(Math.cos(flipK * Math.PI)))
  const flap = key(t, [[3.45, 0], [3.85, 1, 'over']])
  const rise = key(t, [[3.9, 0], [4.05, -0.05], [4.6, 1, 'over']])
  const drop = seg(t, 5.0, 5.4)
  const coup = key(t, [[5.95, 0], [6.35, 1, 'over']])
  /** 쿠폰이 친구 손으로 날아간다 */
  const take = seg(t, 6.95, 7.3)
  const bye = seg(t, 7.3, 7.7)
  const end = seg(t, 8.15, 8.55)
  const walk = t < 0.6
  const step = Math.floor(t * 9) % 2
  const party = t > 6.35 && t < 8.15
  const bounce = Math.abs(Math.sin((t - 6.35) * Math.PI * 2.2))
  const read = t > 4.7 && t < 5.9
  return {
    dx: key(t, [[0, -6], [0.6, 0, 'out']]), up: party ? bounce * 1.6 : t > 1.12 && t < 1.4 ? Math.sin(seg(t, 1.12, 1.4) * Math.PI) * 1.2 : 0,
    tilt: walk ? 6 + step * 3 : key(t, [[0.95, 0], [1.1, -11], [1.25, 10, 'out'], [1.6, 0], [3.9, 0], [4.05, -5], [4.5, 0], [4.7, 7], [5.8, 7], [6.0, -6, 'out'], [6.35, 0]]),
    sy: t > 0.6 && t < 0.72 ? 0.9 : t > 0.95 && t < 1.12 ? 0.86 : party && bounce < 0.15 ? 0.9 : t > 5.95 && t < 6.1 ? 1.08 : 1,
    rear: walk ? (step ? 24 : -12) : 0, front: walk ? (step ? -12 : 24) : 0,
    pose: {
      look: read ? (Math.floor(t * 2.6) % 2 ? 1 : 0) : 1, armF: t < 1.15 ? 3 : party ? (take > 0.6 || bounce > 0.4 ? 3 : 2) : t < 1.5 ? 2 : read ? 1 : 0, armB: t < 1.15 ? 3 : take > 0.6 && t < 8.15 ? 3 : party ? 2 : 0,
      eyes: party || t > 8.1 ? 'happy' : t > 5.95 && t < 6.35 ? 'wide' : read && t > 5.3 ? 'heart' : t > 3.4 && t < 4.6 ? 'wide' : 'open', blink: t % 2.7 < 0.12, blush: t > 5.3,
    },
    ahead: (g) => {
      if (t < 1.15) {
        // 머리 위로 번쩍 든 작은 편지
        const x = key(t, [[0, -6], [0.6, 0, 'out']]) - 2.5 + (walk ? 0 : Math.sin(t * 14) * 0.3)
        g.rect(x, 10.5, 5, 3, PAPER.d)
        g.rect(x + 0.5, 11, 4, 2, PAPER.B)
        for (let i = 0; i < 4; i++) for (const s of [0, 1]) g.dot(x + 0.6 + (s ? 3.5 - i * 0.5 : i * 0.5), 12.8 - i * 0.4, PAPER.l)
        g.dot(x + 2.3, 11.7, PAPER.r)
        return
      }
      const y0 = fly < 1 ? 11 * (1 - fly) + Math.sin(fly * Math.PI) * 4.5 + 2 * fly : 2 + Math.sin(t * 3) * 0.25
      const x0 = fly < 1 ? fly * EX : EX
      const down = drop * drop * 14
      const m = (dy = 0) => xf(fly < 1 ? (1 - fly) * -40 : 0, x0, y0 + EH / 2, 0, dy, grow * wide * (back0 ? 1 : 1), grow)
      const L = x0 - EW / 2
      if (drop < 1) {
        if (!back0) g.art(ENV_FRONT, PAPER, L, y0, m())
        else {
          // 뒷면: 안쪽 → 덮개(열리면 위로) → 편지지 → 앞주머니
          g.rect(L, y0 - down, EW, EH, PAPER.d, m())
          g.rect(L + 0.5, y0 + 0.5 - down, EW - 1, EH - 1, '#B98F6C', m())
          const flapRow = (i: number, y: number, color: string, edge: string) => {
            const w = EW - 0.5 - i * (EW / 10)
            if (w <= 0) return
            g.rect(x0 - w / 2, y, w, 0.5, color, m())
            g.rect(x0 - w / 2, y, 0.5, 0.5, edge, m())
            g.rect(x0 + w / 2 - 0.5, y, 0.5, 0.5, edge, m())
          }
          if (flap > 0.5) for (let i = 0; i < 9; i++) flapRow(i, y0 + EH - down + i * 0.5 * Math.min(1.1, (flap - 0.5) * 2), i % 3 === 1 ? '#C9764F' : '#D98A62', PAPER.d)
          if (rise > 0 && drop === 0) g.art(SHEET, PAPER, x0 - 5.5, y0 + 0.5 + rise * 7.4)
          // 앞주머니: 양옆 세모와 아래 세모
          for (let v = 0; v < EH; v += 0.5) {
            const side = rise > 0 || flap > 0.5 ? Math.max(0, EW / 2 - Math.max(0, v - 1) * 0.95) : EW / 2
            for (const s of [-1, 1]) g.rect(s < 0 ? L : x0 + EW / 2 - side, y0 + v - down, side, 0.5, v === 0 ? PAPER.d : PAPER.b, m())
          }
          for (let v = 0; v < EH; v += 0.5) for (const s of [0, EW - 0.5]) g.rect(L + s, y0 + v - down, 0.5, 0.5, PAPER.d, m())
          if (flap <= 0.5) for (let i = 0; i < 11; i++) for (const s of [-1, 1]) g.rect(x0 + s * (EW / 2 - 0.5 - i * 0.55) - 0.25, y0 + 0.5 + i * 0.4 - down, 0.5, 0.5, PAPER.l, m())
          if (flap <= 0.5) {
            // 닫힌 덮개와 빨간 봉랍
            const h = 1 - flap * 2
            for (let i = 0; i < 9; i++) flapRow(i, y0 + EH - 0.5 - i * 0.5 * h, PAPER.B, PAPER.l)
            if (h > 0.6) g.ball(x0, y0 + EH - 4.2 * h, 0.1)
            if (h > 0.6) g.rect(x0 - 0.75, y0 + EH - 5 * h, 1.5, 1.5, PAPER.r)
          }
        }
      }
      if (drop > 0 || rise >= 1) {
        // 봉투가 내려가고 편지만 남는다 → 쿠폰이 뒤에서 솟는다
        const sy0 = y0 + 7.9 - drop * 5.4
        if (coup > 0 && end < 0.4) {
          const k = ease(take)
          const cx = x0 + (0 - x0) * k
          const cy = sy0 + 2.5 + coup * 5.5 + (headOf(kind).top + 1.2 + bounce * 1.6 - (sy0 + 8)) * k + Math.sin(k * Math.PI) * 4
          const sw = Math.abs(Math.cos(k * Math.PI * 2))
          g.art(COUPON, PAPER, cx - 6.5, cy, xf(0, cx, cy, 0, 0, Math.max(0.12, sw), 1))
        }
        if (drop > 0 && bye < 0.4) g.art(SHEET, PAPER, x0 - 5.5, sy0)
      }
      if (fly > 0 && fly < 1) for (let i = 0; i < 4; i++) spark(g, x0 - 5 - i * 2, y0 + 3 + ((i * 7) % 5), (Math.floor(t * 16) + i) % 2 === 0)
      if (coup > 0 && t < 6.9) for (let i = 0; i < 14; i++) {
        // 색종이
        const k = clamp01((t - 6.05) / 0.85)
        const a = (i / 14) * Math.PI * 2
        if (k > 0 && k < 1) g.rect(x0 + Math.cos(a) * (3 + k * 8), y0 + 12 + Math.sin(a) * (2 + k * 5) - k * k * 5, 0.5, i % 2 ? 1 : 0.5, ['#FF8FB1', '#FFD66B', '#8CC4F2', '#5DBB63'][i % 4])
      }
      if (party) for (const [i, [x, y]] of ([[-8, 12], [6, 17], [EX + 8, 13]] as const).entries()) spark(g, x, y, Math.sin(t * 11 + i * 2) > -0.1)
      if (bye > 0) puff(g, x0, 6, bye, 5)
      if (end > 0) puff(g, 0, headOf(kind).top + 3.5, end, 4)
    },
  }
}

/** 앞쪽에 필요한 자리 (칸). 모자라면 무대가 넓은 쪽을 보게 한다 */
export const RICH_ROOM: Partial<Record<string, number>> = { skate: 14, snowman: 19, sled: 23, letter: 23 }

/** 촘촘하게 그릴 때의 몸짓 길이(초). 단순하게 그릴 때는 CLAWD_MOVES 의 길이 */
export const RICH_SEC: Partial<Record<string, number>> = { skate: SKATE_SEC, snowman: SNOWMAN_SEC, sled: SLED_SEC, letter: LETTER_SEC }

/** 풍부한 몸짓 목록 */
export const RICH: Partial<Record<string, Play>> = { skate, snowman: buildSnowman, sled, letter }

/** pose.rich 가 있으면 여기서 그린다. 그렸으면 true */
export function drawRich(c: CanvasRenderingContext2D, x: number, ground: number, p: number, pose: ClawdPose, face: 1 | -1, kind: PixelKind): boolean {
  const r = pose.rich
  const play = r && RICH[r.m]
  if (!r || !play || kind === 'worm') return false
  drawScene(c, x, ground, p, play(r.t, r.seed, kind), pose, face, kind)
  return true
}
