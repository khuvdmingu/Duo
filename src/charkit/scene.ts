/*
 * 장면 그리기 (12/23): 지금 있는 몸(clawdCells)을 반 칸 판에 돌려 찍고 모자 · 스케이트 · 소품을 얹는다.
 * 몸짓은 Scene 하나를 돌려주는 함수(Play)로 쓴다. 보기는 components/clawdRich.ts
 */
import { clawdCells, type ClawdPose, type PixelKind } from '../components/clawd'
import { FRIENDS, NO_LEGS, type FriendKind } from '../components/clawdFriends'
import { Raster, apply, xf, type Xf } from './raster'

export interface Scene {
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
export type Play = (t: number, seed: number, kind: PixelKind) => Scene

/* ---------- 털모자 · 스케이트 ---------- */
const KNITS: readonly (readonly [string, string, string])[] = [
  ['#173F86', '#2F74D0', '#79B6F7'], // 파랑
  ['#8E2B33', '#D9484C', '#FF9A8F'], // 빨강
  ['#1F6A45', '#38A169', '#8BE0AE'], // 초록
  ['#8A5A12', '#E0A233', '#FFE08A'], // 노랑
  ['#7B2F63', '#D65F9E', '#FFB0D6'], // 분홍
]
/** 기본 친구의 털실 색 (몸 색과 겹치지 않게). 나머지는 친구 정의의 knit */
const KNIT_OF: Partial<Record<PixelKind, number>> = { clawd: 0, hermit: 0, mushroom: 3, bookworm: 1, cactus: 4 }
const def = (kind: PixelKind) => FRIENDS[kind as FriendKind]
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
export const headOf = (kind: PixelKind) => {
  let h = headCache.get(kind)
  if (!h) headCache.set(kind, (h = headTop(kind)))
  return h
}

function beanie(g: Raster, kind: PixelKind, m: Xf, lag: [number, number]) {
  const { top, l, r } = headOf(kind)
  const [d, mid, hi] = KNITS[def(kind)?.knit ?? KNIT_OF[kind] ?? 0]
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

const legless = (kind: PixelKind) => kind === 'worm' || NO_LEGS.has(kind)
const isEye = (color: string) => /^#[0-3]/.test(color)

/** 판은 하나를 지우고 다시 쓴다 (그리기는 한 번에 하나씩) */
const sheet = new Raster()

/** 장면을 그린다 */
export function drawScene(c: CanvasRenderingContext2D, x: number, ground: number, p: number, s: Scene, base: ClawdPose, face: 1 | -1, kind: PixelKind) {
  const g = sheet.clear()
  s.behind?.(g)
  const turn = (((s.turn ?? 0) % 1) + 1) % 1
  const view = turn < 0.13 || turn > 0.87 ? 'front' : turn < 0.37 || turn > 0.63 ? 'side' : 'back'
  // 옆을 볼 땐 좁아지고, 반 바퀴를 넘으면 반대쪽을 본다
  const mirror = (s.flip ? -1 : 1) * (turn > 0.5 && view !== 'front' ? -1 : 1)
  const narrow = view === 'side' ? 0.66 : 1
  const pose: ClawdPose = { ...s.pose, skin: base.skin, skinT: base.skinT, outfit: s.hat ? undefined : base.outfit }
  const foot = s.skates ? 0.5 : 0
  const sy = s.sy ?? 1
  const dx = s.dx ?? 0
  const sx = (s.sx ?? 1) * narrow * mirror
  const tilt = s.tilt ?? 0
  /** 몸: 엉덩이(땅에서 두 칸 위)를 축으로 기운다. 눌리면 엉덩이도 내려온다 */
  const HIP = legless(kind) ? 0 : 2
  const cells = clawdCells(pose, 1, kind)
  // 낮은 무대(학습 화면의 공부 친구, 높이 60px)에서는 머리와 모자가 위쪽 끝에 잘리지 않을 만큼만 뛴다 (12/25).
  // 뛰지 않은 채로 기울고 늘어난 몸의 꼭대기(모자 포함)를 재서, 위쪽 끝에서 한 칸은 남긴다. 넓은 무대에서는 걸리지 않는다
  const still = xf(tilt * mirror, 0, HIP, dx, -(1 - sy) * HIP, sx, sy)
  let peak = 0
  for (const k of cells) for (const cx of [k.c - 9, k.c - 9 + k.w]) peak = Math.max(peak, apply(still, cx, 10 - k.r)[1])
  const room = Math.max(0, ground / p - peak - 1)
  const lift = Math.min(s.up ?? 0, room) + foot
  const body = xf(tilt * mirror, 0, HIP, dx, lift - (1 - sy) * HIP, sx, sy)
  const legs = legless(kind) ? [] : cells.filter((k) => k.r >= 8 && k.w <= 4 && !k.z)
  const rest = cells.filter((k) => !legs.includes(k))
  const shade = view === 'back' ? 0.86 : 1
  const paint = (k: (typeof cells)[number]) => {
    const face = k.z === 1 && k.r < 8 && k.c > 3 && k.c < 14
    if (face && (view === 'back' || (view === 'side' && isEye(k.color) && k.c < 9))) return
    const cover = view === 'back' ? def(kind)?.back : undefined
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
