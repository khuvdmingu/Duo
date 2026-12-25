import { back, clamp01, ease, hitStop, mix, ringing, rnd, seg, spring } from './motion'

/*
 * 보스 「족쇄」의 관절 (12/25). 예전 판(bossArt.ts)은 표정마다 멈춘 그림 한 장이었다.
 * 여기서는 쇠공 · 얼굴 · 사슬 · 쇠고랑을 따로 움직인다. 자리는 칸 단위: x 는 쇠공 가운데가 0, y 는 땅이 0 이고 위가 +.
 * - 쇠공: 시각에서 바로 자세를 구한다(떨어짐, 눌림, 튐, 숨). 얼굴은 그 위에서 따로 보고, 깜빡이고, 이를 간다
 * - 사슬과 쇠고랑: 쇠공에 매달린 물리(verlet). 그래서 늘 한 박자 늦게 끌려오고, 멈춘 뒤에도 남아 흔들린다
 * - 조각 · 먼지 · 불꽃: 던져진 물건. 땅에 닿으면 튄다
 * 난수는 고정이라 같은 시각이면 늘 같은 그림이다 (step 을 1/120초로 끊어 돌림).
 */
export type BossMode = 'intro' | 'idle' | 'hit' | 'won' | 'guard'

/** 쇠공 반지름과 무대 크기(칸) */
export const R = 9.4
export const STAGE = { left: 26, right: 22, up: 50, down: 5 }
const STEP = 1 / 120
/** 두둥 소리의 둘째 박(0.32초)에 닿는다 */
export const LAND = 0.34
/** 베인 자국이 닿는 때, 끊어질 때 터지는 때 (팡파르의 마지막 화음 0.95초) */
export const STRIKE = 0.1
export const BREAK = 0.95
/** 마주 보는 장면의 길이(초): 답한 뒤 연출이 끝나는 때 */
export const LEN = { hit: 1.4, guard: 1.4, won: 2.15 }

const IRON = ['#2a2740', '#443f63', '#5f5987', '#7f79ab', '#aaa5d1', '#dcd9f3']
const EDGE = '#17152a'
const EYE = '#fff4d6'
const CRACK = ['#ffffff', '#ffd9a0', '#f5a35c']
/** 쇠공 가운데에서 본 금 자리. 셋째 줄은 끊어질 때 한가운데를 가른다 */
const CRACKS: readonly (readonly (readonly [number, number])[])[] = [
  [[3, -8], [2, -7], [2, -6], [3, -5], [4, -4], [4, -3], [5, -2]],
  [[-7, 6], [-6, 5], [-5, 6], [-4, 7], [-4, 8], [-3, 9]],
  [[0, -9], [-1, -8], [0, -7], [1, -6], [0, -5], [-1, -4], [0, -3], [1, -2], [0, -1], [-1, 0], [0, 1], [1, 2], [0, 3], [-1, 4], [0, 5], [1, 6], [0, 7], [-1, 8], [0, 9]],
]

interface Node {
  x: number
  y: number
  px: number
  py: number
}
interface Bit {
  x: number
  y: number
  vx: number
  vy: number
  g: number
  drag: number
  size: number
  color: string
  born: number
  life: number
  bounce: number
  /** 먼지는 커지며 옅어지고, 나머지는 작아진다 */
  puff?: boolean
  link?: boolean
}
interface Pose {
  x: number
  y: number
  sx: number
  sy: number
  rot: number
}
interface Look {
  eyes: 'angry' | 'hurt' | 'scared' | 'laugh' | 'dead'
  /** 눈꺼풀 1 = 다 뜸 */
  open: number
  lx: number
  ly: number
  brow: number
  jaw: number
  grind: number
}
interface Half extends Pose {
  vx: number
  vy: number
  w: number
}

/** 반쪽의 무게중심이 잘린 면에서 떨어진 거리 */
const MID = 4.2
const N = 5
const SEGLEN = 2.1

export class BossRig {
  t = 0
  private nodes: Node[] = []
  private bits: Bit[] = []
  private halves: [Half, Half] | null = null
  private free = false
  private done = new Set<string>()
  private seed = 1
  readonly mode: BossMode
  /** 이 판이 끝난 뒤의 체력 */
  readonly hp: number
  constructor(mode: BossMode, hp: number) {
    this.mode = mode
    this.hp = hp
    const p = this.pose(0)
    for (let i = 0; i <= N; i++) {
      // 떨어질 때는 사슬이 위로 끌려오고, 나머지는 바닥에 놓여 있다
      const x = -R - 1.2 - i * (mode === 'intro' ? 0.8 : 1.45)
      const y = mode === 'intro' ? p.y + 12 + i * 1.8 : Math.max(2.4, 5 - i * 0.9)
      this.nodes.push({ x, y, px: x, py: y })
    }
    // 처음부터 놓여 있는 장면은 사슬이 자리를 잡은 뒤에 시작한다
    if (mode !== 'intro') for (let i = 0; i < 90; i++) this.chain(p)
  }

  /** 시각 t 까지 돌린다 */
  to(t: number) {
    let guard = 0
    while (this.t + STEP <= t && guard++ < 1200) this.step()
    return this
  }

  private once(key: string, at: number, f: () => void) {
    if (this.t < at || this.done.has(key)) return
    this.done.add(key)
    f()
  }

  /* ---------- 자세 ---------- */

  private breathe(t: number): Pose {
    const b = Math.sin((t / 2.2) * Math.PI * 2)
    // 5.2초마다 한 번 쿵: 움츠림 → 폴짝 → 눌림 → 가라앉음
    const k = t % 5.2
    const e = k - 4.4
    let y = 0
    let sy = 1 + 0.018 * b
    if (e > 0) {
      const crouch = ease(seg(e, 0, 0.16)) * (1 - seg(e, 0.16, 0.2))
      const air = seg(e, 0.18, 0.5)
      y = Math.sin(air * Math.PI) * 3.6
      sy += -0.16 * crouch + 0.1 * Math.sin(air * Math.PI) - 0.2 * ringing(e - 0.5, 3.4, 9)
    }
    return { x: 0, y, sx: 1 / Math.sqrt(sy), sy, rot: 0.02 * Math.sin((t / 3.1) * Math.PI * 2) }
  }

  pose(t0: number): Pose {
    const mode = this.mode
    if (mode === 'idle') return this.breathe(t0)
    if (mode === 'intro') {
      if (t0 < LAND) {
        const k = seg(t0, 0.04, LAND)
        const y = 58 * (1 - k * k)
        const sy = 1 + 0.26 * k
        return { x: 0, y, sx: 1 / Math.sqrt(sy), sy, rot: 0.1 * (1 - k) }
      }
      // 닿으면 납작하게 멈칫 → 튀어 오름 → 두 번 더 작게
      const e = t0 - LAND
      if (e < 0.06) return { x: 0, y: 0, sx: 1.3, sy: 0.64, rot: 0 }
      const a = seg(e, 0.09, 0.4)
      const b = seg(e, 0.4, 0.6)
      const y = Math.sin(a * Math.PI) * 6 + (a >= 1 ? Math.sin(b * Math.PI) * 1.6 : 0)
      const sy = 1 - 0.36 * Math.exp(-(e - 0.06) * 14) + 0.12 * Math.sin(seg(e, 0.08, 0.26) * Math.PI) - (a >= 1 ? 0.18 * ringing(e - 0.4, 3.6, 8) : 0)
      const settle = seg(e, 0.7, 1.3)
      const idle = this.breathe(t0)
      return { x: 0, y, sx: mix(1 / Math.sqrt(sy), idle.sx, settle), sy: mix(sy, idle.sy, settle), rot: 0.07 * ringing(e - 0.1, 2.2, 4.2) }
    }
    if (mode === 'guard') {
      // 뒤로 젖혔다가 앞으로 내밀며 버틴다, 그 뒤 껄껄
      const wind = ease(seg(t0, 0, 0.13)) * (1 - seg(t0, 0.13, 0.17))
      const push = t0 < 0.13 ? 0 : spring(t0 - 0.13, 2.6, 0.34)
      const laugh = t0 > 0.42 ? Math.abs(Math.sin((t0 - 0.42) * Math.PI * 4.6)) * Math.exp(-(t0 - 0.42) * 1.5) : 0
      const sy = 1 - 0.1 * wind + 0.09 * push * Math.exp(-t0 * 1.4) - 0.09 * laugh
      return { x: 2.4 * wind - 1.6 * push * Math.exp(-t0 * 0.9), y: laugh * 1.5, sx: 1 / Math.sqrt(sy), sy, rot: 0.14 * wind - 0.1 * push * Math.exp(-t0 * 1.8) }
    }
    // hit, won: 베이는 순간 멈칫했다가 밀려난다
    const t = hitStop(t0, STRIKE, 0.065, 0.2)
    const e = t - STRIKE
    if (e < 0) return { x: 0, y: 0, sx: 1.04, sy: 0.96, rot: 0 }
    const push = Math.sin(seg(e, 0, 0.13) * Math.PI * 0.5) * Math.exp(-e * 3.4)
    const base = { x: 5.4 * push - 1.3 * ringing(e - 0.3, 2.4, 5) * seg(e, 0.28, 0.32), rot: 0.26 * push + 0.1 * ringing(e - 0.2, 2.4, 5) * seg(e, 0.18, 0.24) }
    const sq = 0.2 * ringing(e, 3.2, 7)
    if (mode === 'hit') return { x: base.x, y: Math.sin(seg(e, 0.02, 0.3) * Math.PI) * 2.6, sx: 1 - sq, sy: 1 + sq * 0.8, rot: base.rot }
    // 끊어지기 직전: 점점 세게 떨다가 움츠러든다
    const amp = 0.2 + 1.1 * seg(t0, 0.2, BREAK - 0.08)
    const jit = t0 > 0.18 && t0 < BREAK ? (rnd(Math.floor(t0 * 60)) - 0.5) * amp : 0
    const shrink = 1 - 0.13 * ease(seg(t0, BREAK - 0.13, BREAK)) + 0.07 * seg(t0, 0.3, BREAK - 0.18)
    return { x: base.x * (1 - seg(t0, 0.3, 0.6)) + jit, y: Math.max(0, jit), sx: (1 - sq) * shrink, sy: (1 + sq * 0.8) * shrink, rot: base.rot + jit * 0.03 }
  }

  private look(t: number): Look {
    const L: Look = { eyes: 'angry', open: 1, lx: 0, ly: 0, brow: 0, jaw: 0, grind: 0 }
    const blink = (at: number, len = 0.16) => {
      const k = seg(t, at, at + len)
      if (k > 0 && k < 1) L.open = Math.min(L.open, Math.abs(k * 2 - 1))
    }
    if (this.mode === 'guard') {
      if (t < 0.42) L.brow = 1
      else {
        L.eyes = 'laugh'
        L.jaw = Math.abs(Math.sin((t - 0.42) * Math.PI * 4.6)) > 0.4 ? 2 : 1
      }
      return L
    }
    if (this.mode === 'hit') {
      if (t < STRIKE) L.lx = 1
      else if (t < 0.78) {
        L.eyes = 'hurt'
        L.jaw = t < 0.3 ? 2 : 0
      } else {
        // 눈을 뜨며 노려본다. 한 칸 남았으면 겁먹는다
        L.eyes = this.hp <= 1 ? 'scared' : 'angry'
        L.open = seg(t, 0.78, 0.9)
        L.lx = -1
        L.brow = this.hp <= 1 ? -1 : 1
      }
      return L
    }
    if (this.mode === 'won') {
      L.eyes = t < STRIKE ? 'angry' : t < 0.34 ? 'hurt' : t < BREAK ? 'scared' : 'dead'
      L.jaw = t > 0.34 && t < BREAK ? 2 : t >= BREAK ? 1 : 0
      L.lx = t > 0.34 && t < BREAK ? (Math.floor(t * 18) % 2 ? 1 : -1) : 0
      return L
    }
    let u = t
    if (this.mode === 'intro') {
      // 눈을 감고 떨어져서, 자리를 잡은 뒤 번쩍 뜬다
      if (t < 0.92) return { ...L, open: 0 }
      L.open = back(seg(t, 0.92, 1.06), 1.4)
      L.brow = Math.round(1.4 * (1 - seg(t, 1.3, 1.6)))
      L.grind = seg(t, 1.05, 1.1) * (1 - seg(t, 1.5, 1.55))
      if (t < 1.7) return L
      u = t - 1.7
    }
    const k = u % 5.2
    const at = u - k + (t - u)
    L.lx = k > 1.1 && k < 1.75 ? -1 : k > 1.95 && k < 2.5 ? 1 : 0
    blink(at + 1.78, 0.15)
    blink(at + 3.0)
    blink(at + 3.22, 0.13)
    L.grind = k > 3.5 && k < 4.1 ? 1 : 0
    L.brow = L.grind
    if (this.hp <= 1) L.eyes = 'scared'
    if (k > 4.4 && k < 4.95) L.open = 0.5
    return L
  }

  /* ---------- 물리 ---------- */

  private anchor(p: Pose): [number, number] {
    // 쇠공 왼쪽 허리. 눌리고 기울면 매인 자리도 같이 움직인다
    const x = -(R + 0.4) * p.sx
    const y = -2.2 * p.sy
    const c = Math.cos(p.rot)
    const s = Math.sin(p.rot)
    return [p.x + x * c + y * s, p.y + (R + 1) * p.sy - x * s + y * c]
  }
  private chain(p: Pose) {
    const ns = this.nodes
    const g = 120 * STEP * STEP
    for (const [i, n] of ns.entries()) {
      // 쇠고랑은 무거워서 덜 날린다
      const d = i === N && !this.free ? 0.968 : 0.988
      const vx = clamp((n.x - n.px) * d, -0.55, 0.55)
      const vy = clamp((n.y - n.py) * d, -0.55, 0.42)
      n.px = n.x
      n.py = n.y
      n.x += vx
      n.y += vy - g
    }
    if (!this.free) {
      const [ax, ay] = this.anchor(p)
      for (let it = 0; it < 10; it++) {
        ns[0].x = ax
        ns[0].y = ay
        for (let i = 0; i < N; i++) {
          const a = ns[i]
          const b = ns[i + 1]
          const dx = b.x - a.x
          const dy = b.y - a.y
          const d = Math.hypot(dx, dy) || 0.001
          const len = i === N - 1 ? SEGLEN + 1.6 : SEGLEN
          const e = (d - len) / d
          // 끝의 쇠고랑은 무거워서 덜 끌려온다
          const wb = i === N - 1 ? 0.25 : 0.5
          const wa = i === 0 ? 0 : 1 - wb
          a.x += dx * e * wa
          a.y += dy * e * wa
          b.x -= dx * e * (i === 0 ? 1 : wb)
          b.y -= dy * e * (i === 0 ? 1 : wb)
        }
      }
    }
    // 바닥: 쇠고랑은 반지름만큼 위에. 쓸리면 멈춘다
    ns.forEach((n, i) => {
      const f = i === N ? 2.6 : 0.8
      if (n.y < f) {
        const vy = n.y - n.py
        n.y = f
        n.py = f + vy * 0.32
        n.px = n.x - (n.x - n.px) * 0.7
      }
      // 쇠공 안으로 파고들지 않게
      const min = p.x - (R + (i === N ? 3.4 : 1)) * p.sx
      if (!this.free && i > 0 && n.x > min && n.y < p.y + 14) n.x = min
    })
  }
  private throwBits(n: number, f: (i: number, r: (k: number) => number) => Partial<Bit>) {
    for (let i = 0; i < n; i++) {
      const s = this.seed++ * 7
      const r = (k: number) => rnd(s + k)
      this.bits.push({ x: 0, y: 0, vx: 0, vy: 0, g: 90, drag: 0.6, size: 1, color: IRON[3], born: this.t, life: 0.8, bounce: 0.4, ...f(i, r) })
    }
  }
  private dust(x: number, power: number, n = 12) {
    this.throwBits(n, (i, r) => ({ x: x + (i % 2 ? 1 : -1) * (6 + r(0) * 3), y: 0.4 + r(1), vx: (i % 2 ? 1 : -1) * (14 + r(2) * 34) * power, vy: (2 + r(3) * 12) * power, g: 10, drag: 4.2, size: 1.2 + r(4) * 1.6, color: i % 3 ? '#a9a3c9' : '#8b85ad', life: 0.4 + r(5) * 0.35, bounce: 0, puff: true }))
  }

  private events(p: Pose) {
    const { mode } = this
    if (mode === 'intro') {
      this.once('land', LAND, () => {
        this.dust(0, 1.15, 20)
        this.throwBits(8, (_, r) => ({ x: (r(0) - 0.5) * 16, y: 0.6, vx: (r(1) - 0.5) * 50, vy: 22 + r(2) * 26, size: 1, color: r(3) > 0.5 ? IRON[2] : '#8b85ad', life: 0.7 }))
      })
      this.once('land2', LAND + 0.4, () => this.dust(0, 0.5, 8))
      this.once('puff', 1.12, () => this.puffs())
    }
    if (mode === 'idle' || mode === 'intro') {
      const k = Math.floor(this.t / 5.2)
      this.once(`stomp${k}`, k * 5.2 + 4.9, () => this.dust(0, 0.55, 8))
      if (mode === 'idle') this.once(`puff${k}`, k * 5.2 + 3.55, () => this.puffs())
    }
    if (mode === 'hit' || mode === 'won') {
      this.once('strike', STRIKE + 0.03, () => {
        this.throwBits(12, (i, r) => ({ x: p.x + 3 + r(0) * 5, y: 12 + r(1) * 6, vx: 10 + r(2) * 46, vy: 8 + r(3) * 34, size: r(4) > 0.6 ? 1.6 : 1, color: IRON[1 + (i % 4)], life: 0.75 + r(5) * 0.45 }))
        this.throwBits(12, (i, r) => ({ x: p.x + 2 + r(0) * 5, y: 12 + r(1) * 5, vx: (r(2) - 0.35) * 90, vy: (r(3) - 0.2) * 70, g: 30, drag: 3, size: 0.8, color: i % 2 ? '#ffe9a8' : '#ffb45c', life: 0.25 + r(5) * 0.25, bounce: 0 }))
      })
    }
    if (mode === 'won')
      this.once('break', BREAK, () => {
        this.free = true
        this.halves = [
          { x: p.x - MID, y: R + 1, sx: 1, sy: 1, rot: 0, vx: -13, vy: 30, w: 2.6 },
          { x: p.x + MID, y: R + 1, sx: 1, sy: 1, rot: 0, vx: 14, vy: 36, w: -3 },
        ]
        // 사슬 마디는 저마다 튀고, 쇠고랑은 뒤로 넘어간다
        this.nodes.forEach((n, i) => {
          if (i < N) this.throwBits(1, (_, r) => ({ x: n.x, y: n.y, vx: -14 - r(0) * 26, vy: 24 + r(1) * 26, size: 1, color: IRON[4], life: 1.25, link: true, bounce: 0.45 }))
        })
        const cuff = this.nodes[N]
        cuff.px = cuff.x + 0.16
        cuff.py = cuff.y - 0.3
        this.throwBits(26, (i, r) => {
          const a = r(0) * Math.PI * 2
          const v = 30 + r(1) * 70
          return { x: p.x, y: 10, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 14, g: 60, drag: 1.8, size: r(2) > 0.7 ? 1.8 : 1, color: ['#ffffff', '#ffe27a', '#ffb45c', IRON[4], IRON[3]][i % 5], life: 0.5 + r(3) * 0.7 }
        })
        this.dust(0, 1, 16)
      })
  }
  private puffs() {
    // 콧김
    for (const d of [-1, 1]) this.throwBits(5, (i, r) => ({ x: d * (R - 1), y: 9 + r(0), vx: d * (16 + r(1) * 14 + i * 3), vy: 4 + r(2) * 6, g: -8, drag: 3.4, size: 0.9 + r(3), color: '#d9d5ee', life: 0.4 + r(4) * 0.25, bounce: 0, puff: true }))
  }

  private step() {
    this.t += STEP
    const p = this.pose(this.t)
    this.events(p)
    this.chain(p)
    if (this.halves)
      for (const h of this.halves) {
        h.vy -= 118 * STEP
        h.x += h.vx * STEP
        h.y += h.vy * STEP
        h.rot += h.w * STEP
        // 반쪽의 가장 낮은 점(잘린 면의 모서리)이 땅에 닿는 높이
        const low = MID * Math.abs(Math.sin(h.rot)) + (R + 1) * Math.max(0, Math.cos(h.rot))
        if (h.y < low) {
          h.y = low
          if (h.vy < -9) this.dust(h.x, 0.35, 5)
          h.vy = h.vy < -9 ? -h.vy * 0.34 : 0
          h.vx *= h.vy ? 0.6 : 0.9
          // 잘린 면으로 누우며 흔들리다 멈춘다
          const rest = h.rot > 0 ? Math.PI / 2 : -Math.PI / 2
          h.w = h.w * 0.9 + (rest - h.rot) * 0.9
        }
      }
    for (const b of this.bits) {
      const d = Math.exp(-b.drag * STEP)
      b.vx *= d
      b.vy = b.vy * d - b.g * STEP
      b.x += b.vx * STEP
      b.y += b.vy * STEP
      if (b.y < 0.4 && b.vy < 0) {
        b.y = 0.4
        b.vy *= -b.bounce
        b.vx *= 0.7
      }
    }
    if (this.bits.length) this.bits = this.bits.filter((b) => this.t - b.born < b.life)
  }

  /* ---------- 그리기 ---------- */

  /** (ox, oy) = 땅 위 쇠공 가운데 자리, p = 칸 하나의 화면 크기 */
  draw(c: CanvasRenderingContext2D, ox: number, oy: number, p: number) {
    const { t, mode } = this
    const pose = this.pose(t)
    c.save()
    c.imageSmoothingEnabled = false
    // 닿을 때 무대가 흔들린다
    const q = mode === 'intro' ? 1.5 * ringing(t - LAND, 9, 9) : mode === 'won' ? 1.7 * ringing(t - BREAK, 10, 8) : mode === 'hit' ? 0.9 * ringing(t - STRIKE - 0.03, 10, 10) : 0
    c.translate(ox + q * p * 0.4, oy + q * p)
    const cell = (x: number, y: number, w: number, h: number, col: string, a = 1) => {
      if (a <= 0.02) return
      c.globalAlpha = Math.min(1, a)
      c.fillStyle = col
      c.fillRect(Math.round(x * p), Math.round(-(y + h) * p), Math.max(1, Math.round(w * p)), Math.max(1, Math.round(h * p)))
    }
    // 그림자: 높이 뜨면 작고 옅다
    const high = clamp01(pose.y / 40)
    const sw = (R + 2.4) * (1 - high * 0.72) * pose.sx
    if (!this.halves) {
      cell(pose.x - sw, -1, sw * 2, 1, '#000', 0.3 * (1 - high * 0.75))
      cell(pose.x - sw * 0.72, -1.6, sw * 1.44, 0.6, '#000', 0.2 * (1 - high * 0.75))
    }
    // 땅이 갈라진 자국
    if (mode === 'intro' && t > LAND) {
      const k = back(seg(t, LAND, LAND + 0.12), 1.4)
      const a = 0.55 * (1 - seg(t, 0.95, 1.4))
      for (const [d, xs] of [[-1, [[9, 0], [11, -0.6], [13, 0], [15.4, -0.7]]], [1, [[9.6, -0.5], [12, 0], [14, -0.7], [17, 0]]]] as const) xs.forEach(([x, y], i) => i / 4 < k && cell(d * x - 1, -1.4 + y, 2, 0.6, '#8b85ad', a))
    }
    this.bits.filter((b) => b.puff).forEach((b) => this.bit(cell, b))
    if (mode === 'won' && t > 0.24 && t < BREAK) this.leak(c, p, pose, seg(t, 0.24, BREAK))
    this.drawChain(cell)
    if (this.halves) this.halves.forEach((h, i) => this.ball(c, p, h, i ? 1 : -1))
    else this.ball(c, p, pose, 0)
    this.bits.filter((b) => !b.puff).forEach((b) => this.bit(cell, b))
    if (mode === 'hit' || mode === 'won') this.slash(c, p, t)
    if (mode === 'won') this.flash(c, p, t - BREAK)
    if (mode === 'guard') this.shield(c, p, t)
    c.restore()
    c.globalAlpha = 1
  }
  private bit(cell: (x: number, y: number, w: number, h: number, col: string, a?: number) => void, b: Bit) {
    const k = (this.t - b.born) / b.life
    const z = b.puff ? b.size * (1 + 0.9 * k) : b.size * (1 - 0.5 * seg(k, 0.6, 1))
    if (b.link) {
      const turn = Math.floor((this.t - b.born) * 16) % 2
      if (turn) {
        cell(b.x - 1.5, b.y - 0.5, 3, 1, b.color, 1 - seg(k, 0.8, 1))
        return
      }
      for (const [x, y] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) cell(b.x + x - 0.5, b.y + y - 0.5, 1, 1, b.color, 1 - seg(k, 0.8, 1))
      return
    }
    cell(b.x - z / 2, b.y - z / 2, z, z, b.color, b.puff ? 0.7 * (1 - k) : 1 - seg(k, 0.7, 1))
  }
  private drawChain(cell: (x: number, y: number, w: number, h: number, col: string, a?: number) => void) {
    const ns = this.nodes
    if (!this.free)
      for (let i = 0; i < N; i++) {
        const a = ns[i]
        const b = ns[i + 1]
        const x = Math.round(mix(a.x, b.x, 0.5) * 2) / 2
        const y = Math.round(mix(a.y, b.y, 0.5) * 2) / 2
        // 마디는 옆으로 본 것과 앞으로 본 것이 번갈아
        if (i % 2) {
          const flat = Math.abs(b.x - a.x) > Math.abs(b.y - a.y)
          cell(x - (flat ? 1.5 : 0.5), y - (flat ? 0.5 : 1.5), flat ? 3 : 1, flat ? 1 : 3, IRON[4])
        } else {
          for (const [dx, dy, k] of [[-1, 0, 3], [1, 0, 2], [0, 1, 4], [0, -1, 1]] as const) cell(x + dx - 0.5, y + dy - 0.5, 1, 1, IRON[k])
        }
      }
    // 쇠고랑: 끊어지면 입을 벌린다
    const f = ns[N]
    const gap = this.free ? back(seg(this.t, BREAK, BREAK + 0.2), 2) : 0
    const last = ns[N - 1]
    const an = this.free ? 0.2 + gap * 0.5 : Math.atan2(last.y - f.y, last.x - f.x)
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      if (gap > 0.3 && i >= 6 && i <= 9) continue
      const ca = Math.cos(a + an)
      const sa = Math.sin(a + an)
      cell(f.x + ca * 2.6 - 0.6, f.y + sa * 2.6 - 0.6, 1.2, 1.2, sa > 0.5 ? IRON[5] : sa > -0.2 ? IRON[3] : IRON[2])
    }
  }

  /** 쇠공. half: 0 = 온전, -1 · 1 = 갈라진 왼쪽 · 오른쪽 */
  private ball(c: CanvasRenderingContext2D, p: number, pose: Pose, half: -1 | 0 | 1) {
    const buf = this.face(half)
    if (!buf) return
    c.save()
    c.globalAlpha = this.halves ? 1 - seg(this.t, LEN.won - 0.24, LEN.won - 0.04) : 1
    if (half) {
      // 갈라진 반쪽은 제 무게중심을 축으로 돈다
      c.translate((pose.x - half * MID * Math.cos(pose.rot)) * p, -(pose.y + half * MID * Math.sin(pose.rot)) * p)
    } else c.translate(pose.x * p, -(pose.y + (R + 1) * pose.sy) * p) // 온전한 공은 발밑(땅)을 축으로 눌리고 늘어난다
    c.rotate(pose.rot)
    c.scale(pose.sx, pose.sy)
    const s = (SIZE / 2) * p
    c.drawImage(buf, -s, -s, s * 2, s * 2)
    c.restore()
  }

  private buf: HTMLCanvasElement[] = []
  /** 쇠공 한 장: 반 칸(2배) 해상도 */
  private face(half: -1 | 0 | 1): HTMLCanvasElement | null {
    const i = half + 1
    const cv = (this.buf[i] ??= Object.assign(document.createElement('canvas'), { width: SIZE * 2, height: SIZE * 2 }))
    const c = cv.getContext('2d')
    const body = sphere()
    if (!c || !body) return null
    c.globalCompositeOperation = 'source-over'
    c.clearRect(0, 0, cv.width, cv.height)
    const { t, mode } = this
    const white = (mode === 'hit' || mode === 'won') && t > STRIKE && t < STRIKE + 0.05
    c.drawImage(body, 0, 0)
    const put = (x: number, y: number, w: number, h: number, col: string) => {
      c.fillStyle = col
      c.fillRect(Math.round((x + SIZE / 2) * 2), Math.round((y + SIZE / 2) * 2), Math.max(1, Math.round(w * 2)), Math.max(1, Math.round(h * 2)))
    }
    const L = this.look(t)
    const fx = L.lx * 0.9
    const fy = L.ly
    // 눈
    if (L.eyes === 'angry' || L.eyes === 'scared') {
      const big = L.eyes === 'scared' ? 1 : 0
      const h = (3 + big) * clamp01(L.open)
      for (const x0 of [-4, 2]) {
        if (h < 0.5) {
          put(x0 + fx, 0 + fy, 3, 0.6, EDGE)
          continue
        }
        put(x0 + fx, 1 - h + fy, 3, h, EYE)
        const pw = big ? 1 : 2
        const px = clamp(x0 + 0.5 + (x0 < 0 ? 0.5 : -0.5) + L.lx * 0.5 + (big ? 0.5 : 0), x0, x0 + 3 - pw)
        const ph = Math.min(h, big ? 1.4 : 2)
        put(px + fx, 1 - ph - (big ? 1 : 0) * Math.min(1, h / 3) + fy, pw, ph, EDGE)
        if (h > 2 && !big) put(px + fx, 1 - ph + fy, 0.5, 0.5, EYE)
      }
      const b = L.brow * 0.5
      for (const [x, y] of L.brow < 0 ? [[-5, -4], [-4, -4.5], [-3, -5], [-2, -5], [2, -5], [3, -5], [4, -4.5], [5, -4]] : [[-5, -4], [-4, -4], [-3, -3], [-2, -3], [2, -3], [3, -3], [4, -4], [5, -4]]) put(x + fx, y + b + fy, 1, 1, EDGE)
      if (big) {
        // 식은땀이 흘러내린다
        const k = (t * 0.9) % 1
        put(7, -6 + k * 8, 1, 1.5, '#8fd3ff')
      }
    } else if (L.eyes === 'laugh') for (const x0 of [-4, 2]) for (const [x, y] of [[0, 0], [0.5, -0.5], [1, -1], [1.5, -1], [2, -0.5], [2.5, 0]]) put(x0 + x, y, 0.8, 1, EDGE)
    else if (L.eyes === 'hurt') for (const [x, y] of [[-4, -2], [-3, -1], [-4, 0], [4, -2], [3, -1], [4, 0], [-2, -1], [2, -1]]) put(x, y, 1, 1, EDGE)
    else for (const x0 of [-4, 2]) for (const [x, y] of [[0, 0], [2, 0], [1, -1], [0, -2], [2, -2]]) put(x0 + x, y, 1, 1, EDGE)
    // 입: 이를 갈면 윗니와 아랫니가 엇갈려 움직이고, 벌리면 속이 보인다
    const jaw = L.jaw
    put(-3 + fx, 4 + fy, 7, 1 + jaw, EDGE)
    if (jaw) put(-2 + fx, 4 + jaw + fy, 5, 1, '#8f3350')
    const slide = L.grind ? (Math.floor(t * 20) % 2 ? 0.5 : -0.5) : 0
    for (let x = -3; x < 4; x += 2) put(x + 0.2 + slide + fx, 3 + fy, 1.2, 1, EYE)
    if (L.grind) for (let x = -2; x < 4; x += 2) put(x - slide + fx, 4 + fy, 1, 0.8, EYE)
    // 금: 새 금은 한 칸씩 자라며 하얗게 달아올랐다가 식는다
    const old = Math.max(0, 3 - this.hp - (mode === 'hit' ? 1 : 0))
    const grow = mode === 'hit' ? seg(t, STRIKE + 0.04, 0.5) : 0
    const lines: [number, number, number][] = []
    for (let k = 0; k < Math.min(2, old); k++) lines.push([k, 1, 2])
    if (mode === 'hit' && old < 2) lines.push([old, grow, t < 0.34 ? 0 : t < 0.62 ? 1 : 2])
    if (mode === 'won') {
      const glow = Math.floor(t * 24) % 2
      lines.length = 0
      lines.push([0, 1, glow], [1, 1, 1 - glow], [2, seg(t, STRIKE + 0.04, BREAK - 0.12), glow])
    }
    for (const [k, part, col] of lines) CRACKS[k].slice(0, Math.ceil(CRACKS[k].length * part)).forEach(([x, y]) => put(x, y, 1, 1, CRACK[col]))
    // 비스듬히 스치는 빛
    const gl = mode === 'idle' ? (t % 5.2) - 2.7 : mode === 'intro' ? t - 1.2 : -1
    if (gl > 0 && gl < 0.4) {
      c.globalCompositeOperation = 'source-atop'
      for (let y = -11; y < 12; y++) put(-16 + (gl / 0.4) * 32 - y * 0.6, y, 2.4, 1, 'rgba(255,255,255,0.5)')
    }
    if (white) {
      c.globalCompositeOperation = 'source-atop'
      put(-SIZE / 2, -SIZE / 2, SIZE, SIZE, '#fff')
    }
    if (half) {
      // 들쭉날쭉한 금을 따라 반쪽만 남긴다
      c.globalCompositeOperation = 'destination-out'
      for (let y = -SIZE / 2; y < SIZE / 2; y++) {
        const z = y % 4 === 0 ? 1 : y % 2 === 0 ? 0 : -0.5
        if (half < 0) put(z, y, SIZE, 1, '#000')
        else put(-SIZE, y, SIZE + z + 0.5, 1, '#000')
      }
    }
    return cv
  }

  /** 베인 자국: 뾰족하게 뻗었다가 가늘어지며 사라진다 */
  private slash(c: CanvasRenderingContext2D, p: number, t: number) {
    const go = ease(seg(t, 0.01, STRIKE))
    const fade = seg(t, STRIKE + 0.06, STRIKE + 0.24)
    if (go <= 0 || fade >= 1) return
    const [x0, y0, x1, y1] = [19, 25, -15, 3]
    const hx = mix(x0, x1, go)
    const hy = mix(y0, y1, go)
    const tx = mix(x0, x1, fade * 0.8)
    const ty = mix(y0, y1, fade * 0.8)
    const w = 1.9 * (1 - fade)
    const n = Math.hypot(hx - tx, hy - ty) || 1
    const nx = -(hy - ty) / n
    const ny = (hx - tx) / n
    for (const [k, col] of [[1.7, '#ffcf5c'], [1, '#ffffff']] as const) {
      c.globalAlpha = k > 1 ? 0.75 : 1
      c.fillStyle = col
      c.beginPath()
      c.moveTo(tx * p, -ty * p)
      c.lineTo((mix(tx, hx, 0.62) + nx * w * k) * p, -(mix(ty, hy, 0.62) + ny * w * k) * p)
      c.lineTo(hx * p, -hy * p)
      c.lineTo((mix(tx, hx, 0.62) - nx * w * k) * p, -(mix(ty, hy, 0.62) - ny * w * k) * p)
      c.fill()
    }
    // 닿은 자리의 별
    const s = t - STRIKE
    if (s > 0 && s < 0.18) {
      const l = 9 * back(seg(s, 0, 0.07), 1.6) * (1 - seg(s, 0.08, 0.18))
      c.globalAlpha = 1
      c.fillStyle = '#fff'
      for (const a of [0.35, 1.92]) {
        c.save()
        c.translate(4 * p, -14 * p)
        c.rotate(a)
        c.beginPath()
        c.moveTo(-l * p, 0)
        c.lineTo(0, -1.1 * p)
        c.lineTo(l * p, 0)
        c.lineTo(0, 1.1 * p)
        c.fill()
        c.restore()
      }
    }
  }
  /** 금 사이로 새는 빛 */
  private leak(c: CanvasRenderingContext2D, p: number, pose: Pose, k: number) {
    c.save()
    c.translate(pose.x * p, -(pose.y + R + 1) * p)
    for (let i = 0; i < 7; i++) {
      const a = rnd(i + 5) * Math.PI * 2 + this.t * (i % 2 ? 0.7 : -0.5)
      const l = (R + 3 + 10 * k * (0.6 + 0.4 * Math.sin(this.t * 30 + i))) * p
      const w = (0.05 + 0.07 * k) * (0.7 + 0.5 * rnd(i))
      c.globalAlpha = 0.85 * k
      const g = c.createRadialGradient(0, 0, R * p * 0.8, 0, 0, l)
      g.addColorStop(0, i % 2 ? 'rgba(255,240,190,0.95)' : 'rgba(255,204,120,0.95)')
      g.addColorStop(1, 'rgba(255,204,120,0)')
      c.fillStyle = g
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(Math.cos(a - w) * l, Math.sin(a - w) * l)
      c.lineTo(Math.cos(a + w) * l, Math.sin(a + w) * l)
      c.fill()
    }
    c.restore()
  }
  private flash(c: CanvasRenderingContext2D, p: number, e: number) {
    if (e < 0 || e > 0.5) return
    const y = -(R + 1) * p
    if (e < 0.09) {
      c.globalAlpha = 1 - e / 0.09
      c.fillStyle = '#fff'
      c.beginPath()
      c.arc(0, y, (R + 4 + e * 90) * p, 0, 7)
      c.fill()
    }
    for (const [d, col, w] of [[0, '#ffe27a', 1.6], [0.07, '#ffffff', 0.8]] as const) {
      const k = seg(e, d, d + 0.38)
      if (k <= 0 || k >= 1) continue
      c.globalAlpha = 1 - k
      c.strokeStyle = col
      c.lineWidth = w * p * (1 - k * 0.7)
      c.beginPath()
      c.ellipse(0, y, (8 + 20 * (1 - (1 - k) ** 3)) * p, (6 + 15 * (1 - (1 - k) ** 3)) * p, 0, 0, 7)
      c.stroke()
    }
  }
  /** 막아 낸 순간의 둥근 빛 */
  private shield(c: CanvasRenderingContext2D, p: number, t: number) {
    const e = t - 0.16
    if (e < 0 || e > 0.34) return
    const k = e / 0.34
    c.strokeStyle = '#cfd6ff'
    for (const [r, w] of [[13, 1.3], [15.4, 0.6]] as const) {
      c.globalAlpha = 0.9 * (1 - k)
      c.lineWidth = w * p * (1 - k * 0.6)
      c.beginPath()
      c.arc(0, -(R + 1) * p, r * (0.86 + 0.2 * back(clamp01(k * 1.6), 2)) * p, -0.95 + k * 0.5, 0.75 + k * 0.5)
      c.stroke()
    }
  }
}

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
const SIZE = 24
let sphereCv: HTMLCanvasElement | null = null
/** 얼굴 없는 쇠공 (한 번만 그려 둔다). 반 칸 해상도라 예전보다 테두리가 둥글고 명암이 한 단계 더 있다 */
function sphere(): HTMLCanvasElement | null {
  if (sphereCv) return sphereCv
  const cv = Object.assign(document.createElement('canvas'), { width: SIZE * 2, height: SIZE * 2 })
  const c = cv.getContext('2d')
  if (!c) return null
  for (let j = 0; j < SIZE * 2; j++)
    for (let i = 0; i < SIZE * 2; i++) {
      const x = i / 2 + 0.25 - SIZE / 2 + 0.0
      const y = j / 2 + 0.25 - SIZE / 2 + 0.0
      const d = Math.hypot(x, y)
      if (d > R + 1) continue
      if (d > R) c.fillStyle = EDGE
      else {
        const light = (-x * 0.62 - y * 0.78) / R
        // 명암 경계는 한 칸 걸러 섞어(디더) 부드럽게
        const v = light + ((i + j) % 2 ? 0.05 : -0.05)
        // 오른쪽 아래 테두리엔 되비친 빛
        const rim = d > R - 1.3 && x * 0.62 + y * 0.78 > R * 0.72
        c.fillStyle = IRON[rim ? 2 : v > 0.74 ? 4 : v > 0.36 ? 3 : v > -0.18 ? 2 : v > -0.62 ? 1 : 0]
      }
      c.fillRect(i, j, 1, 1)
    }
  c.fillStyle = IRON[5]
  for (const [x, y, w, h] of [[-5, -7, 2.5, 1], [-5.5, -6, 1.5, 1.5], [-6.5, -3.5, 0.5, 1]]) c.fillRect((x + SIZE / 2) * 2, (y + SIZE / 2) * 2, w * 2, h * 2)
  return (sphereCv = cv)
}
