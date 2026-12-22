import { drawClawd, clawdMovePose, CLAWD_MOVES, type ClawdMove, type ClawdPose, type PixelKind } from '@/components/clawd'
import { back, clamp01, ease, hop, seg } from '@/components/motionKit'

/*
 * 밈 짤 무대 (12/22 사용자: 「클로드 캐릭터 모션도 좀 더 디테일하고 화려하게」).
 * 몸짓 하나를 되풀이하던 것을, 화면 전체를 쓰는 2.6~3초짜리 장면으로 바꿨다. 장면마다 등장 → 준비 → 터지는 순간(hit) → 멈춤 → 마무리.
 *
 * - 그림은 모두 칸(fillRect)이라 Clawd 와 결이 같다. 자리는 칸 단위: x 는 가운데가 0, y 는 땅이 0 이고 위가 +
 * - 카메라(cam): 줌 z, 옮김 x·y, 흔들림. 땅을 축으로 커진다
 * - 터지는 순간은 효과음(sfx.meme)의 박자에 맞춘다. 소리를 바꾸면 여기 시각도 같이
 * - 난수는 rnd(i) 로 고정이라 어느 시각이든 똑같이 그려진다 (scripts/meme-sheet.mjs 로 장면 띠를 뽑아 본다)
 */
export type SceneId = 'shock' | 'cool' | 'clap' | 'sad' | 'space' | 'party' | 'power' | 'goal' | 'king' | 'slip'

export interface SceneInfo {
  /** 길이(초) */
  len: number
  /** 자막이 쾅 박히는 때(초) */
  hit: number
  /** 「애니메이션 줄이기」일 때 보여 줄 한 장면(초) */
  still: number
}
export const SCENES: Record<SceneId, SceneInfo> = {
  shock: { len: 2.6, hit: 0.34, still: 1.0 },
  cool: { len: 2.9, hit: 0.76, still: 1.6 },
  clap: { len: 3.0, hit: 0.62, still: 1.2 },
  sad: { len: 3.2, hit: 0.5, still: 1.2 },
  space: { len: 3.0, hit: 1.0, still: 1.8 },
  party: { len: 3.0, hit: 0.3, still: 1.35 },
  power: { len: 2.9, hit: 0.78, still: 1.5 },
  goal: { len: 3.0, hit: 0.95, still: 1.7 },
  king: { len: 3.1, hit: 1.0, still: 1.8 },
  slip: { len: 2.9, hit: 0.98, still: 1.5 },
}

type C2D = CanvasRenderingContext2D
const W = '#fff8ea'
const Y = '#FFD66B'
const PARTY = ['#ffd23f', '#ff6b9a', '#7cc8ff', '#8fe3a1', '#c9a2ff', '#ff9f5a']

/** 0~1 고정 난수 */
export const rnd = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}
const mix = (a: number, b: number, k: number) => a + (b - a) * k
/** 때 t 가 a 뒤면 지난 시간, 아니면 -1 */
const since = (t: number, a: number) => (t >= a ? t - a : -1)
const tick = (t: number, hz: number) => Math.floor(t * hz) % 2 === 1

/** 장면 하나를 그리는 붓. 프레임마다 새로 만든다 */
class Stage {
  z = 1
  cx = 0
  cy = 0
  kx = 0
  ky = 0
  alpha = 1
  constructor(
    readonly c: C2D,
    readonly w: number,
    readonly h: number,
    /** 칸 하나의 화면 크기 (줌 1) */
    readonly p: number,
    /** 땅의 화면 높이 */
    readonly g: number,
  ) {}
  /** 화면 반 폭 (칸) */
  get hw() {
    return this.w / 2 / this.p
  }
  X(x: number) {
    return this.w / 2 + ((x - this.cx) * this.z + this.kx) * this.p
  }
  YY(y: number) {
    return this.g - ((y - this.cy) * this.z + this.ky) * this.p
  }
  private box(x0: number, y0: number, x1: number, y1: number, color: string, a: number) {
    if (a <= 0.01) return
    const l = Math.round(x0)
    const t = Math.round(y0)
    const r = Math.round(x1)
    const b = Math.round(y1)
    if (r < 0 || l > this.w || b < 0 || t > this.h) return
    this.c.globalAlpha = Math.min(1, a * this.alpha)
    this.c.fillStyle = color
    this.c.fillRect(l, t, Math.max(1, r - l), Math.max(1, b - t))
  }
  /** 칸 네모: 왼쪽 아래 (x, y) 에서 w × h */
  r(x: number, y: number, w: number, h: number, color: string, a = 1) {
    this.box(this.X(x), this.YY(y + h), this.X(x + w), this.YY(y), color, a)
  }
  /** 화면 전체 (뒤 배경, 번쩍) */
  fill(color: string, a: number) {
    this.box(0, 0, this.w, this.h, color, a)
  }
  /** 흔들림: 세기 amp(칸), 24fps 로 툭툭 */
  shake(t: number, amp: number) {
    if (amp < 0.02) return
    const i = Math.floor(t * 24)
    this.kx += (rnd(i) - 0.5) * 2 * amp
    this.ky += (rnd(i + 57) - 0.5) * 2 * amp
  }
  /** 무늬: 글자마다 색 */
  pat(rows: string[], x: number, y: number, pal: Record<string, string>, s = 1, a = 1) {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const col = pal[row[i]]
        if (col) this.r(x + i * s, y + (rows.length - 1 - j) * s, s, s, col, a)
      }
    })
  }
  /** 칸으로 찍은 선 (굵기 w0 → w1) */
  line(x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, color: string, a = 1, step = 1) {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / step))
    for (let i = 0; i <= n; i++) {
      const k = i / n
      const w = mix(w0, w1, k)
      this.r(Math.round((mix(x0, x1, k) - w / 2) * 2) / 2, Math.round((mix(y0, y1, k) - w / 2) * 2) / 2, w, w, color, a)
    }
  }
  /** 한가운데서 뻗는 집중선 */
  focus(t: number, y: number, n: number, r0: number, color: string, a: number, fps = 14) {
    const f = Math.floor(t * fps)
    for (let i = 0; i < n; i++) {
      const s = i * 13 + f * 7
      const an = ((i + rnd(s) * 0.7) / n) * Math.PI * 2
      const from = r0 + rnd(s + 1) * 9
      this.line(Math.cos(an) * from, y + Math.sin(an) * from, Math.cos(an) * 62, y + Math.sin(an) * 62, 0.7, 2.4 + rnd(s + 2) * 2.8, color, a, 0.9)
    }
  }
  /** 돌아가는 햇살 (굵은 쐐기) */
  rays(t: number, y: number, n: number, r0: number, r1: number, color: string, a: number, spin = 0.5) {
    for (let i = 0; i < n; i++) {
      const an = (i / n) * Math.PI * 2 + t * spin
      this.line(Math.cos(an) * r0, y + Math.sin(an) * r0, Math.cos(an) * r1, y + Math.sin(an) * r1, 1, 6.5, color, a, 2)
    }
  }
  /** 퍼지는 충격파 고리 (납작한 타원) */
  ring(x: number, y: number, rad: number, flat: number, th: number, color: string, a: number) {
    const n = Math.max(12, Math.round(rad * 5))
    for (let i = 0; i < n; i++) {
      const an = (i / n) * Math.PI * 2
      this.r(Math.round(x + Math.cos(an) * rad - th / 2), Math.round(y + Math.sin(an) * rad * flat - th / 2), th, th, color, a)
    }
  }
  /** 터지는 조각: 한 점에서 부채꼴로 날아가 떨어진다 */
  burst(e: number, seed: number, n: number, o: { x: number; y: number; from: number; to: number; v: number; g?: number; life?: number; size?: number; colors: string[]; streamer?: boolean }) {
    const life = o.life ?? 1.6
    if (e < 0 || e > life) return
    const g = o.g ?? 26
    for (let i = 0; i < n; i++) {
      const s = seed + i * 3
      const an = mix(o.from, o.to, rnd(s))
      const v = o.v * (0.5 + rnd(s + 1) * 0.7)
      // 공기에 막혀 앞쪽에서 빨리 느려진다
      const d = (1 - Math.exp(-2.6 * e)) / 2.6
      const x = o.x + Math.cos(an) * v * d + Math.sin(e * 7 + i) * (o.streamer ? 1.2 : 0)
      const y = o.y + Math.sin(an) * v * d - (g * e * e) / 4
      const a = clamp01((life - e) / 0.4)
      const z = o.size ?? 1
      const col = o.colors[i % o.colors.length]
      // 꽃가루는 돌면서 넓적해졌다 얇아졌다
      const flip = o.streamer ? Math.abs(Math.sin(e * 11 + i * 1.7)) : 1
      this.r(x, y, z, z * Math.max(0.35, flip) * (o.streamer ? 1.6 : 1), col, a)
    }
  }
  /** 번개 지그재그 */
  bolt(x: number, y: number, len: number, seed: number, color: string, a: number) {
    let px = x
    let py = y
    for (let i = 0; i < len; i++) {
      const nx = px + (rnd(seed + i) - 0.5) * 6
      const ny = py - 3
      this.line(px, py, nx, ny, 1.6, 1, color, a, 0.8)
      this.line(px, py, nx, ny, 0.6, 0.6, W, a, 0.8)
      px = nx
      py = ny
    }
  }
  /** 반짝: 십자 → 흩어진 점 */
  spark(x: number, y: number, e: number, color = Y, s = 1) {
    if (e < 0 || e > 0.42) return
    const k = e / 0.42
    if (k < 0.55) {
      const l = (k < 0.25 ? 1 : 2) * s
      this.r(x - l, y, l * 2 + s, s, color)
      this.r(x, y - l, s, l * 2 + s, color)
      this.r(x, y, s, s, W)
    } else for (const [i, j] of [[3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [-2, 2], [2, -2], [-2, -2]]) this.r(x + i * s, y + j * s, s, s, color, 1 - k)
  }
  /** 밑이 넓은 빛기둥 */
  beam(x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, color: string, a: number) {
    this.line(x0, y0, x1, y1, w0, w1, color, a, 1)
  }
  clawd(x: number, y: number, pose: ClawdPose, o: { face?: 1 | -1; s?: number; kind?: PixelKind; a?: number } = {}) {
    const a = (o.a ?? 1) * this.alpha
    if (a <= 0.02) return
    this.c.globalAlpha = Math.min(1, a)
    drawClawd(this.c, this.X(x), this.YY(y), this.p * this.z * (o.s ?? 1), pose, o.face ?? 1, o.kind)
    this.c.globalAlpha = 1
  }
  /** 이미 있는 몸짓을 무대에 세운다 (길이를 넘으면 되풀이) */
  act(move: ClawdMove, t: number, x: number, y: number, more: Partial<ClawdPose> = {}, o: { face?: 1 | -1; s?: number; kind?: PixelKind; a?: number } = {}) {
    const r = clawdMovePose(move, t % CLAWD_MOVES[move])
    this.clawd(x, y + (r.lift / 0.075) * 0.5 * (o.s ?? 1), { ...r.pose, ...more }, o)
  }
  /** 땅 먼지 */
  dust(x: number, e: number, w = 9, color = W) {
    if (e < 0 || e > 0.4) return
    const k = e / 0.4
    for (const d of [-1, 1]) for (let i = 0; i < 4; i++) this.r(x + d * (w + k * (5 + i * 2.4)), rnd(i + (d > 0 ? 9 : 0)) * 3 * k + i * 0.3, 1.6 - k * 0.7, 1.6 - k * 0.7, color, (1 - k) * 0.85)
  }
}

const RUN = (t: number): [number, number, number, number] => (tick(t, 14) ? [1, 0, 1, 0] : [0, 1, 0, 1])

/* ---------- 장면 ---------- */

const draw: Record<SceneId, (s: Stage, t: number) => void> = {
  /** 충격: 두둥(0초) 살짝, 두둥(0.32초) 확 당겨지며 집중선·번개·식은땀 */
  shock(s, t) {
    const b = since(t, 0.32)
    s.fill('#1d0307', b < 0 ? 0.8 : 0.93)
    if (b < 0) s.z = 1 + 0.28 * ease(seg(t, 0, 0.09))
    else s.z = 1.28 + 0.8 * back(seg(b, 0, 0.16), 2.4) + 0.14 * seg(b, 0.2, 2)
    s.shake(t, b < 0 ? 0.9 * Math.exp(-t * 12) : 0.2 + 2.2 * Math.exp(-b * 6))
    if (b >= 0) {
      s.focus(t, 6, 30, 13, '#ff4d4d', 0.5)
      s.focus(t + 9, 6, 16, 16, W, 0.75)
      for (const [a, z, x] of [[0.04, 0.2, -13], [0.3, 0.42, 12], [0.78, 0.92, -11], [1.2, 1.32, 13]]) if (b > a && b < z) s.bolt(x, 27, 8, Math.floor(b * 20), '#ffe14d', 0.95)
      // 양옆 느낌표가 튀어나온다
      const e = back(seg(b, 0.12, 0.3), 2.6)
      if (e > 0) for (const d of [-1, 1]) {
        // 줌이 커져도 화면 끝에서 안쪽 5칸 자리에 둔다
        const x = (d * (s.hw - 5)) / s.z - 1 + (tick(t, 16) ? 0.3 : 0)
        s.r(x - 0.5, 15.5, 3, 7 * e + 1, '#120203')
        s.r(x, 16, 2, 7 * e, '#ff3b3b')
        s.r(x - 0.5, 11.5, 3, 3, '#120203', e)
        s.r(x, 12, 2, 2, '#ffd23f', e)
      }
    }
    if (b < 0) {
      // 두둥 앞: 물음표가 톡
      const k = back(seg(t, 0.04, 0.16), 2.2)
      s.beam(0, 40, 0, 0, 2, 16, '#ff8a8a', 0.1)
      if (k > 0) s.pat(['aaa', '..a', '.aa', '...', '.a.'], -1.5, 11 + k * 1.5, { a: '#ffd23f' }, 1, k)
    }
    const jit = b >= 0 ? (tick(t, 22) ? 0.35 : -0.35) * (b < 1.8 ? 1 : 0) : 0
    s.clawd(jit, b >= 0 ? 1.6 * Math.exp(-b * 9) : 0, b < 0 ? { eyes: t < 0.1 ? 'open' : 'wide', sy: 1 - 0.1 * seg(t, 0.2, 0.32) } : { eyes: 'wide', armF: 2, armB: 2, sy: 1.08 + 0.1 * Math.exp(-b * 8), sx: 0.96, legs: tick(t, 18) ? [1, 0, 0, 1] : [0, 1, 1, 0] })
    if (b >= 0) {
      s.burst(b, 40, 14, { x: 0, y: 10, from: 0.35, to: Math.PI - 0.35, v: 34, g: 60, life: 0.9, colors: ['#8fd3ff', '#cfeeff'], size: 0.9 })
      s.burst(b - 0.75, 90, 8, { x: 0, y: 10, from: 0.5, to: Math.PI - 0.5, v: 26, g: 60, life: 0.8, colors: ['#8fd3ff'], size: 0.8 })
      if (b < 0.09) s.fill(b < 0.045 ? '#ffffff' : '#ff2a2a', b < 0.045 ? 0.95 : 0.5)
    }
  },

  /** 인정: 미끄러져 들어와 멈추고, 선글라스가 빙글 떨어져 0.7초 드롭에 맞춰 착. 뒤로 줄무늬 해와 달리는 바닥 */
  cool(s, t) {
    const b = since(t, 0.7)
    s.fill('#120726', 0.93)
    const up = ease(seg(t, 0.05, 0.6))
    // 줄무늬 해
    for (let y = -11; y <= 11; y++) {
      const half = Math.sqrt(Math.max(0, 132 - y * y))
      const cut = y < 3 && ((y + 40 - Math.floor(t * 5)) % 4 === 0)
      if (!cut) s.r(-half, y + 11 * up - 1, half * 2, 1, y > 5 ? '#ffd35c' : y > 0 ? '#ff9f5a' : y > -5 ? '#ff6b9a' : '#d04bd0', 0.9 * up)
    }
    // 달리는 바닥 격자
    s.r(-60, -64, 120, 64, '#1b0b3a', 0.95)
    for (let i = 0; i < 11; i++) {
      const k = ((i / 11 + t * (b < 0 ? 0.35 : 0.8)) % 1) ** 2.2
      s.r(-60, -52 * k - 0.4, 120, 0.4 + k * 0.9, '#ff5ad1', 0.35 + 0.5 * k)
    }
    for (let i = -8; i <= 8; i++) s.line(i * 2.4, 0, i * 20, -52, 0.35, 1.3, '#5ad1ff', 0.5, 1.1)
    s.r(-60, -0.4, 120, 0.8, '#ffe0ff', 0.9)
    // 드롭 뒤로는 박자마다 화면이 쿵쿵
    const beat = b < 0 ? 0 : Math.exp(-((b % 0.24) * 14)) * (b < 1.7 ? 1 : 0)
    s.z = 1.1 + (b < 0 ? 0 : 0.42 * back(seg(b, 0, 0.18))) + beat * 0.03
    s.shake(t, b < 0 ? 0 : 1.1 * Math.exp(-b * 9))
    const inK = back(seg(t, 0, 0.36), 1.6)
    const x = mix(-38, 0, inK)
    // 잔상
    if (t < 0.4) for (let i = 1; i <= 4; i++) s.clawd(mix(-38, 0, back(seg(t - i * 0.035, 0, 0.36), 1.6)), 0, { lean: 1.6, eyes: 'closed' }, { a: 0.32 - i * 0.06 })
    s.dust(x, since(t, 0.3), 7)
    if (b < 0) {
      s.clawd(x, 0, { lean: t < 0.3 ? 1.8 : -0.8 * (1 - seg(t, 0.36, 0.5)), eyes: 'open', lookUp: t > 0.44, legs: t < 0.3 ? RUN(t) : undefined })
      // 떨어지는 선글라스
      const f = seg(t, 0.3, 0.7)
      if (f > 0) {
        const y = mix(34, 6.4, f * f)
        const wide = Math.abs(Math.cos(f * Math.PI * 3))
        s.r(-6.6 * wide - 0.4, y - 1.4, 13.2 * wide + 0.9, 4, W, 0.95)
        s.r(-6 * wide, y + 1.2, 12 * wide + 0.5, 0.8, '#0b0b12')
        s.r(-5.5 * wide, y - 0.8, 4.4 * wide + 0.3, 2, '#0b0b12')
        s.r(1.2 * wide, y - 0.8, 4.4 * wide + 0.3, 2, '#0b0b12')
      }
    } else {
      const point = b > 0.95
      s.clawd(0, 0, { outfit: 'shades', eyes: 'open', sy: b < 0.12 ? 0.84 + b * 1.3 : 1 - beat * 0.09, sx: b < 0.12 ? 1.1 : 1 + beat * 0.03, lean: point ? 1 : tick(b, 1 / 0.48) ? 0.6 : -0.6, armF: point ? 2 : tick(b, 1 / 0.24) ? 1 : 0, armB: point ? -1 : tick(b, 1 / 0.24) ? 0 : 1 })
      s.ring(0, 6, 4 + b * 60, 0.75, 1.4, W, clamp01(0.8 - b * 2.4))
      // 렌즈에 스치는 빛, 손끝 반짝
      s.spark(4.5, 7, b - 0.3, W, 0.7)
      s.spark(8.6, 9.2, b - 1.0, Y, 0.9)
      s.spark(-9, 12, b - 1.25, '#ff9ad5', 0.8)
      // 보석 비
      for (let i = 0; i < 12; i++) {
        const e = b - 0.1 - rnd(i) * 1.2
        if (e < 0) continue
        const gx = (rnd(i + 30) - 0.5) * 46
        s.pat(['.aa.', 'abba', '.bb.'], gx, 30 - e * 26, { a: '#c9f3ff', b: ['#5ad1ff', '#ff8ad8', '#ffd35c'][i % 3] }, 0.8, clamp01(1.4 - e))
      }
      if (b < 0.07) s.fill(W, 0.75)
    }
  },

  /** 기립 박수: 재주넘어 무대에 착지, 조명 두 줄과 폭죽 대포, 앞줄 친구들이 박수, 마지막엔 꾸벅 */
  clap(s, t) {
    s.fill('#180d05', 0.92)
    const land = since(t, 0.58)
    // 조명
    for (const d of [-1, 1]) {
      const sway = Math.sin(t * 2.4 + (d > 0 ? 1 : 0)) * 6
      s.beam(d * 23, 40, sway * 0.5, 0, 1, 15, '#ffe9a8', 0.075)
      s.beam(d * 23, 40, sway * 0.5, 0, 0.5, 8, '#fff6d8', 0.09)
    }
    if (land >= 0) s.rays(t, 7, 12, 11, 44, '#ffcf3f', 0.16, 0.5)
    // 무대 단
    s.r(-15, -3, 30, 3, '#c8442f')
    s.r(-15, -0.8, 30, 0.8, '#ffd35c')
    s.r(-18, -6, 36, 3, '#8f2f22')
    s.r(-18, -3.6, 36, 0.6, '#e06a4f')
    s.r(-60, -64, 120, 58, '#2a1408', 0.92)
    for (let i = 0; i < 6; i++) s.r(-60, -9 - i * i * 1.6 - i * 3, 120, 0.6, '#4a2612', 0.9)
    s.z = 1 + 0.16 * ease(seg(t, 0.6, 1.4))
    s.shake(t, land < 0 ? 0 : 1.3 * Math.exp(-land * 9))
    // 주인공
    if (land < 0) {
      const k = t / 0.58
      s.clawd(mix(-26, 0, k), Math.sin(k * Math.PI) * 17, { rot: Math.floor(k * 8) % 4, eyes: 'happy', armF: 2, armB: 2, outfit: 'bowtie' })
      for (let i = 1; i < 5; i++) { const j = Math.max(0, k - i * 0.05); s.r(mix(-26, 0, j) - 1, Math.sin(j * Math.PI) * 17 + 4, 2, 2, Y, 0.5 - i * 0.09) }
    } else {
      const bow = ease(seg(t, 1.9, 2.1)) * (1 - ease(seg(t, 2.55, 2.75)))
      const h = land < 0.2 ? 0 : Math.abs(Math.sin((t - 0.78) * Math.PI * 2.6)) * (bow > 0 || t > 1.9 ? 0 : 3.6)
      s.clawd(0, h, bow > 0 ? { bend: bow * 3.2, sy: 1 - bow * 0.14, eyes: 'closed', armF: bow > 0.5 ? 0 : 1, armB: 0, outfit: 'bowtie', blush: true } : { eyes: 'happy', armF: h > 1 || t > 2.6 ? 2 : 1, armB: h > 1 || t > 2.6 ? 2 : 1, sy: land < 0.12 ? 0.8 + land * 1.6 : h < 0.5 ? 0.92 : 1.05, sx: land < 0.12 ? 1.12 : 1, outfit: 'bowtie' })
      s.ring(0, 0, 6 + land * 46, 0.22, 1.3, Y, clamp01(0.9 - land * 2.2))
      s.dust(0, land, 8)
    }
    // 폭죽 대포 네 방
    for (const [at, d] of [[0.6, -1], [0.72, 1], [1.45, 1], [1.55, -1]]) s.burst(since(t, at), at * 100, 30, { x: d * 24, y: -4, from: d < 0 ? 0.75 : Math.PI - 1.4, to: d < 0 ? 1.4 : Math.PI - 0.75, v: 105, g: 26, life: 2.2, colors: PARTY, streamer: true, size: 1 })
    // 장미
    for (let i = 0; i < 5; i++) {
      const e = since(t, 1.15 + i * 0.16)
      if (e < 0) continue
      const k = clamp01(e / 0.6)
      s.pat(['rr', 'rr', '.g', '.g'], mix((i % 2 ? 1 : -1) * 24, (i - 2) * 5, k) - 1, Math.sin(k * Math.PI) * 13 + mix(-10, 0, k), { r: '#ff4d6d', g: '#4fae5a' }, 0.9)
    }
    // 앞줄 친구들 (뒤통수 대신 폴짝폴짝)
    const kinds: PixelKind[] = ['mushroom', 'cactus', 'clawd', 'hermit', 'bookworm']
    kinds.forEach((kind, i) => {
      const j = Math.abs(Math.sin(t * 7 + i * 1.3)) * 2.4
      s.clawd((i - 2) * 9.6, -17 + j + mix(-14, 0, ease(seg(t, 0.1 + i * 0.05, 0.5 + i * 0.05))), { armF: tick(t + i * 0.05, 8) ? 2 : 1, armB: tick(t + i * 0.05, 8) ? 2 : 1, eyes: 'happy', skin: kind === 'clawd' ? 'lavender' : undefined }, { s: 0.62, kind, face: i < 2 ? 1 : -1 })
    })
  },

  /** 슬픈 트롬본: 음이 내려갈 때마다 한 단씩 가라앉고 눈물이 뿜어 나오다가, 끝 음에서 구름이 걷히고 무지개 */
  sad(s, t) {
    const sun = ease(seg(t, 1.9, 2.4))
    s.fill('#0b1220', 0.92)
    s.fill('#4a86d6', 0.72 * sun)
    const step = t < 0.42 ? 0 : t < 0.84 ? 1 : t < 1.26 ? 2 : 3
    const drop = [0, 0.42, 0.84, 1.26].reduce((n, a) => n + (t >= a ? Math.exp(-(t - a) * 10) : 0), 0)
    // 무지개
    ;['#ff6b6b', '#ff9f5a', '#ffd35c', '#8fe3a1', '#7cc8ff', '#c9a2ff'].forEach((c, i) => {
      const n = 60
      for (let j = 0; j < n * sun; j++) {
        const an = Math.PI - (j / n) * Math.PI
        s.r(Math.round(Math.cos(an) * (23 - i * 1.5)), Math.round(Math.sin(an) * (22 - i * 1.5)) - 1, 2, 1.6, c, 0.85)
      }
    })
    // 쓸쓸한 조명
    s.beam(0, 40, 0, 0, 3, 17, '#b9cdf0', 0.1 * (1 - sun))
    s.r(-60, -64, 120, 64, '#16233a', 0.9 * (1 - sun))
    s.r(-60, -64, 120, 64, '#4fae5a', sun)
    s.r(-60, -1, 120, 1, sun > 0.5 ? '#8fe3a1' : '#3a5078', 0.9)
    for (let i = 0; i < 22 * sun; i++) { const y = -4 - rnd(i + 5) * 34; const z = 0.8 - y * 0.02; const x = (rnd(i + 150) - 0.5) * 50; s.r(x - z, y, z * 3, z, PARTY[i % 6]); s.r(x, y - z, z, z * 3, PARTY[i % 6]); s.r(x, y, z, z, W) }
    s.z = 1.12 + step * 0.09 * (1 - sun)
    // 구름
    const cx = mix(-30, 0, back(seg(t, 0, 0.35), 1.3)) + sun * 40
    const cy = 20 - (step * 0.4 + drop * 0.6)
    const cc = tick(t, 5) ? '#69768f' : '#626f88'
    s.r(cx - 8, cy, 16, 4, cc); s.r(cx - 6, cy + 4, 11, 2, cc); s.r(cx - 3, cy + 6, 6, 1.5, cc); s.r(cx - 8, cy, 16, 1, '#4b566c')
    if (sun < 0.6) {
      for (let i = 0; i < 26; i++) { const k = (rnd(i) + t * (1.5 + rnd(i + 5))) % 1; s.r(cx - 8 + rnd(i + 40) * 16, cy - k * cy, 0.5, 2, '#8fc3ff', 0.8 * (1 - sun)) }
      for (let i = 0; i < 34; i++) { const k = (rnd(i + 70) + t * 1.3) % 1; s.r((rnd(i + 90) - 0.5) * 60 - k * 4, 44 - k * 62, 0.4, 2.4, '#6f9bd6', 0.35 * (1 - sun)) }
    }
    // 웅덩이 물결
    for (let i = 0; i < 3; i++) { const k = (t * 1.1 + i / 3) % 1; s.ring(-4 + i * 5, -2.6, 1 + k * 7, 0.2, 0.7, '#8fc3ff', (1 - k) * 0.7 * (1 - sun)) }
    // 주인공: 음마다 툭툭 꺼진다
    if (sun < 0.5) {
      s.clawd(0, 0, { eyes: 'closed', sy: 1 - step * 0.05 - drop * 0.1, bend: step * 0.9, armF: -1, armB: -1, sit: step === 3, dx: tick(t, 9) ? 0.12 : -0.12 })
      const cry = seg(t, 0.35, 0.6)
      if (cry > 0) for (const d of [-1, 1]) for (let i = 0; i < 9; i++) {
        const k = (i / 9 + t * 1.7) % 1
        const ey = step === 3 ? 5 : 6.4
        s.r(d * (3.4 + k * 9), ey + Math.sin(k * Math.PI * 0.9) * 5.5 - k * k * 7, 1, 1, i % 3 ? '#8fd3ff' : '#dff4ff', cry)
      }
    } else {
      const e = t - 2.15
      const h = hop(clamp01(e / 0.5), 0.45)
      s.clawd(0, (h.lift / 0.075) * 0.9, { eyes: 'star', armF: 2, armB: 2, sy: h.sy, sx: h.sx, outfit: 'sprout', blush: true })
      for (let i = 0; i < 7; i++) s.spark((rnd(i + 3) - 0.5) * 34, 4 + rnd(i + 13) * 18, e - 0.08 - i * 0.09, i % 2 ? Y : W, 0.8)
    }
  },

  /** 대기권 돌파: 연기 속에서 부들부들 → 점화, 땅과 구름이 아래로 → 0.9초 벽을 뚫고 우주복, 행성 옆에서 빙글 떠다니기 */
  space(s, t) {
    const go = since(t, 0.32)
    const out = since(t, 0.92)
    const alt = go < 0 ? 0 : 60 * go * go * 3
    s.fill('#071033', 0.8 + 0.15 * seg(t, 0.3, 0.9))
    if (out >= 0) s.fill('#050516', 0.5)
    s.z = out < 0 ? 1 + 0.1 * seg(t, 0.2, 0.32) - 0.12 * seg(t, 0.4, 0.8) : 1.02 + 0.24 * ease(seg(out, 0.05, 0.6))
    s.shake(t, go < 0 ? 0.15 + t * 1.6 : out < 0 ? 0.75 : 1.6 * Math.exp(-out * 9))
    // 별: 솟는 동안은 선, 우주에선 점
    for (let i = 0; i < 46; i++) {
      const sp = 0.4 + rnd(i + 7)
      const fall = out < 0 ? alt * sp * 0.6 : 60 * sp * 0.6 + out * 2 * sp
      const y = 34 - ((rnd(i) * 70 + fall) % 70)
      const x = (rnd(i + 200) - 0.5) * 60
      const len = go >= 0 && out < 0 ? 1 + go * 14 * sp : 0.8
      s.r(x, y, 0.8, len, i % 5 ? W : '#9fd0ff', (out < 0 ? seg(t, 0.4, 0.7) : tick(t + rnd(i), 3) ? 0.5 : 1) * 0.9)
    }
    // 땅과 구름은 아래로 떨어진다
    if (alt < 60) { s.r(-60, -64 - alt, 120, 64, '#2f6b45'); s.r(-60, -1 - alt, 120, 1, '#7fd08a') }
    if (go >= 0 && out < 0) for (let i = 0; i < 7; i++) { const y = 34 + i * 13 - alt * 1.5; const x = (rnd(i + 21) - 0.5) * 44; s.r(x - 5, y, 10, 2, W, 0.85); s.r(x - 3, y + 2, 6, 1.4, W, 0.85) }
    if (out >= 0) {
      // 고리 행성과 지구 둥근 선
      const px = 15 - out * 1.5
      for (let y = -5; y <= 5; y++) { const h = Math.sqrt(30 - y * y); s.r(px - h, 19 + y, h * 2, 1, y > 1 ? '#ffb27a' : y > -2 ? '#ff8f6b' : '#d8627a') }
      for (let i = -10; i <= 10; i++) if (Math.abs(i) > 4) s.r(px + i, 19 + i * 0.32, 1.2, 0.9, '#ffe6b0')
      for (let i = -10; i <= 10; i++) s.r(px + i, 18 + i * 0.32 - (Math.abs(i) < 8 ? 1 : 0), 1.2, 0.9, '#ffe6b0', 0.9)
      for (let x = -32; x <= 32; x++) { const y = -31 + Math.sqrt(Math.max(0, 1600 - x * x)) * 0.5 - 8; s.r(x, y - 12, 1, 12, '#1d4fa8'); s.r(x, y, 1, 1, '#8fe0ff'); if (rnd(Math.floor(x / 5) + 3) > 0.5) s.r(x, y - 3, 1, 2, '#4fae5a') }
      // 도는 위성
      const an = t * 2.2
      const sx = Math.cos(an) * 17
      const sy = 7 + Math.sin(an) * 5
      s.r(sx - 1, sy, 2, 2, '#dfe6f5'); s.r(sx - 4, sy + 0.5, 2.6, 1, '#5aa0ff'); s.r(sx + 1.4, sy + 0.5, 2.6, 1, '#5aa0ff')
    }
    // 연기
    if (go < 0.3) for (let i = 0; i < 16; i++) { const d = i % 2 ? 1 : -1; const e = clamp01(t / 0.6 - rnd(i) * 0.3); s.r(d * (3 + e * (6 + rnd(i + 4) * 16)) - 1.5, -alt + rnd(i + 8) * 5 * e, 3.4 - e, 3.4 - e, i % 3 ? '#e9e4da' : '#cfc8bb', 0.9 * (1 - seg(t, 0.4, 0.62))) }
    // 불꽃
    if (go >= 0 && out < 0.12) {
      const y = 5 + Math.sin(t * 40) * 0.4
      for (let i = 0; i < 12; i++) { const w = 7 - i * 0.5 + (rnd(Math.floor(t * 24) * 13 + i) - 0.5) * 2; s.r(-w / 2, y - 1.4 - i * 1.3, w, 1.5, i < 3 ? W : i < 6 ? '#ffe14d' : i < 9 ? '#ff9a3d' : '#ff5a2f', 1 - i * 0.05) }
      s.clawd(0, y, { eyes: 'closed', sy: 1.16, sx: 0.9, armF: -1, armB: -1 })
    } else if (go < 0) s.clawd(tick(t, 24) ? 0.3 : -0.3, 0, { eyes: 'closed', sy: 0.9 - 0.1 * seg(t, 0.12, 0.3), sx: 1.07, armF: 0, armB: 0 })
    else {
      const e = out
      const f = 6 + Math.sin(e * 2.6) * 1.3
      s.clawd(-2 + Math.sin(e * 1.7) * 1.4, f, { outfit: 'astro', eyes: e > 1.1 ? 'happy' : 'star', rot: e > 0.35 && e < 0.95 ? Math.floor((e - 0.35) / 0.15) + 1 : 0, armF: e > 1.05 ? (tick(e, 6) ? 2 : 1) : 1, armB: 1, legs: tick(e, 3) ? [1, 0, 0, 1] : [0, 1, 1, 0] })
      s.ring(0, 7, 5 + e * 70, 0.8, 1.6, '#9fe0ff', clamp01(0.95 - e * 2.6))
      s.burst(e, 300, 22, { x: 0, y: 7, from: 0, to: Math.PI * 2, v: 60, g: 0, life: 0.8, colors: ['#9fe0ff', W, Y] })
      if (e < 0.08) s.fill('#dff4ff', 0.85)
    }
  },

  /** 디스코: 박자(0.3초)마다 바닥이 바뀌고, 미러볼 빛줄기 아래 셋이 군무. 두 박마다 자세가 바뀐다 */
  party(s, t) {
    const n = Math.floor(t / 0.3)
    const k = (t % 0.3) / 0.3
    const beat = Math.exp(-k * 5)
    s.fill('#12061f', 0.93)
    s.z = 1.06 + beat * 0.035
    const by = mix(48, 27, back(seg(t, 0, 0.42), 1.5))
    // 빛줄기
    for (let i = 0; i < 9; i++) { const an = -Math.PI / 2 + Math.sin(t * 1.3 + i * 0.8) * 1.15; s.beam(0, by, Math.cos(an) * 62, by + Math.sin(an) * 62, 0.6, 6.5, PARTY[(i + n) % 6], 0.13 + beat * 0.07) }
    // 바닥 타일 (앞으로 올수록 커진다)
    for (let row = 0; row < 7; row++) {
      const y1 = -(1.6 * row + row * row * 0.75)
      const y0 = -(1.6 * (row + 1) + (row + 1) * (row + 1) * 0.75)
      const w = 6.4 + row * 2
      for (let i = -5; i < 5; i++) s.r(i * w, y0, w - 0.5, y1 - y0 - 0.4, PARTY[Math.floor(rnd(i * 7 + row * 31 + n * 3) * 6)], 0.35 + beat * 0.55 * rnd(i + row * 9 + n))
    }
    // 미러볼
    s.r(-0.3, by + 4, 0.6, 30, '#8a86a0')
    for (let y = -4; y <= 4; y++) { const h = Math.floor(Math.sqrt(20 - y * y)); for (let x = -h; x <= h; x++) s.r(x - 0.5, by + y, 1, 1, rnd(x * 5 + y * 11 + Math.floor(t * 8)) > 0.72 ? W : (x + y) % 2 ? '#b9b6d6' : '#8f8bb5') }
    s.spark(3, by + 3, (t * 1.3) % 0.7, W, 0.7)
    // 군무
    const face = (n % 4 < 2 ? 1 : -1) as 1 | -1
    const pose = (d: number): ClawdPose => {
      const m = Math.floor(n / 2) % 4
      if (m === 0) return { armF: n % 2 ? 2 : -1, armB: n % 2 ? -1 : 2, lean: n % 2 ? 1.5 : -1.5, eyes: 'happy', legs: n % 2 ? [1, 0, 0, 0] : [0, 0, 0, 1], sy: 1 - beat * 0.1 }
      if (m === 1) return { sx: Math.cos((n % 2 + k) * Math.PI), armF: 1, armB: 1, eyes: 'happy' }
      if (m === 2) return { armF: 2, armB: 2, eyes: 'star', sy: 1 + Math.sin(k * Math.PI) * 0.08, dx: d }
      return { armF: k < 0.5 ? 2 : 0, armB: k < 0.5 ? 0 : 2, dx: Math.sin(t * 21) * 0.6, eyes: 'wink', legs: RUN(t) }
    }
    const up = (off: number) => (Math.floor(n / 2) % 4 === 2 ? Math.sin(clamp01(k + off) * Math.PI) * 5 : Math.sin(k * Math.PI) * 0.7)
    s.clawd(mix(-36, -15, back(seg(t, 0.1, 0.5), 1.4)), up(-0.12), pose(0), { kind: 'mushroom', s: 0.74, face })
    s.clawd(mix(36, 15, back(seg(t, 0.18, 0.58), 1.4)), up(-0.2), pose(0), { kind: 'cactus', s: 0.74, face })
    s.clawd(0, up(0) + mix(20, 0, ease(seg(t, 0, 0.26))), { ...pose(0), outfit: 'party', skin: t > 1.5 ? 'rainbow' : undefined, skinT: t * 3 }, { s: 1.22, face })
    if (t > 0.25) s.dust(0, t - 0.26, 9)
    // 음표와 꽃가루
    for (let i = 0; i < 6; i++) { const e = (t * 0.7 + i / 6) % 1; s.pat(['.aa', '.a.', '.a.', 'aa.', 'aa.'], (i % 2 ? 1 : -1) * (10 + i * 2) + Math.sin(e * 9 + i) * 1.5, 4 + e * 24, { a: PARTY[i] }, 0.8, 1 - e) }
    s.burst(since(t, 0.3), 700, 34, { x: 0, y: 26, from: 0, to: Math.PI * 2, v: 60, g: 14, life: 2.6, colors: PARTY, streamer: true })
    s.burst(since(t, 1.5), 760, 30, { x: 0, y: 26, from: 0, to: Math.PI * 2, v: 64, g: 14, life: 1.5, colors: PARTY, streamer: true })
    if (t > 1.5 && t < 1.56) s.fill(W, 0.7)
  },

  /** 각성: 돌이 떠오르고 땅이 갈라지며 기를 모으다 0.72초에 폭발. 금빛 몸으로 떠올라 번개를 두른다 */
  power(s, t) {
    const b = since(t, 0.72)
    const ch = seg(t, 0, 0.72)
    s.fill('#140a02', 0.72 + 0.22 * ch)
    s.z = b < 0 ? 1.05 + ch * ch * 0.42 : 1.12 + 0.36 * Math.exp(-b * 7) + 0.1 * seg(b, 0.4, 2)
    s.shake(t, b < 0 ? ch * ch * 1.1 : 0.12 + 2.6 * Math.exp(-b * 5))
    if (b >= 0) { s.rays(t, 9, 14, 12, 62, '#ffb52e', 0.2, 0.9); s.rays(-t, 9, 9, 12, 62, W, 0.09, 0.7) }
    else s.focus(t, 6, 18, 24 - ch * 8, '#ffb52e', 0.25 * ch)
    // 갈라진 땅
    s.r(-60, -64, 120, 63, '#1f1206', 0.75)
    s.r(-60, -1, 120, 1, '#5a3a20', 0.95)
    const cr = b < 0 ? ch : 1
    for (let i = 0; i < 9; i++) { const an = Math.PI + (i / 8) * Math.PI; const l = (9 + rnd(i) * 13) * cr; s.line(Math.cos(an) * 5, -1.4 + Math.sin(an), Math.cos(an) * (5 + l), -1.4 + Math.sin(an) * (1 + l * 0.42), 1, 0.4, b < 0 ? '#ff7a2f' : '#ffd35c', 0.9, 0.7) }
    // 떠오르는 돌
    for (let i = 0; i < 15; i++) {
      const x = (rnd(i + 5) - 0.5) * 46
      const rise = b < 0 ? ch * (3 + rnd(i) * 14) : 12 + rnd(i) * 8 + b * 34 * (0.6 + rnd(i + 2))
      const z = 1 + rnd(i + 9) * 1.8
      s.r(x + (b >= 0 ? Math.sign(x) * b * 22 : 0), rise + Math.sin(t * 9 + i) * 0.4, z, z, i % 2 ? '#8a6a4a' : '#6d5136', b < 0 ? clamp01(ch * 3) : clamp01(1 - b * 1.4))
    }
    // 기운 불꽃
    const f = Math.floor(t * 16)
    const big = b < 0 ? ch : 1.25 - 0.25 * seg(b, 0, 0.5)
    const cy = b < 0 ? 0 : 3.4 * back(seg(b, 0, 0.3)) + Math.sin(b * 4) * 0.8
    const fire = b < 0 ? ['#ff5a1f', '#ff9f2e', '#ffe14d'] : ['#2b3fd6', '#4f8bff', '#bfe6ff']
    for (const [w, h, i, a] of [[14, 25, 0, 0.6], [11.5, 20, 1, 0.7], [9.5, 15, 2, 0.75]] as const)
      for (let x = -w; x <= w; x += 1.4) { const e = 1 - (x / w) ** 2; const hh = (h * e * (0.65 + rnd(Math.round(x * 10) + f * 17) * 0.5) + 1) * big; if (hh > 1.2) s.r(x, cy - 0.6, 1.4, hh, fire[i], a * clamp01(big * 1.4)) }
    if (b < 0) s.clawd(tick(t, 26) ? 0.35 * ch : -0.35 * ch, 0, { eyes: 'closed', sy: 0.98 - 0.13 * ch, sx: 1 + 0.07 * ch, armF: 0, armB: 0, skin: ch > 0.75 && tick(t, 18) ? 'gold' : undefined, skinT: t })
    else {
      s.clawd(0, cy, { skin: 'gold', skinT: t * 2, outfit: 'cape', eyes: b > 1.5 ? 'wink' : 'star', armF: 2, armB: b < 0.8 ? 2 : -1, sy: 1 + 0.16 * Math.exp(-b * 9) }, { s: 1.12 })
      s.ring(0, 0, 5 + b * 66, 0.24, 1.8, W, clamp01(1 - b * 2))
      s.ring(0, 7, 4 + b * 52, 0.85, 1.4, Y, clamp01(0.9 - b * 2.1))
      s.burst(b, 500, 36, { x: 0, y: 7, from: 0, to: Math.PI * 2, v: 88, g: 10, life: 1.1, colors: [Y, '#ff9f2e', W], size: 1.1 })
      for (let i = 0; i < 6; i++) { const e = (b * 1.5 + i * 0.31) % 1; if (e < 0.16) s.bolt((i % 2 ? 1 : -1) * (9 + rnd(i + Math.floor(b * 1.5)) * 6), 17, 5, i * 9 + Math.floor(t * 20), '#8fe0ff', 0.95) }
      for (let i = 0; i < 6; i++) s.spark((rnd(i + 60) - 0.5) * 30, 2 + rnd(i + 70) * 18, (b - 0.2 + i * 0.17) % 0.8, i % 2 ? Y : W, 0.8)
      if (b < 0.1) s.fill(W, b < 0.05 ? 1 : 0.55)
    }
  },

  /** 골: 달려와 0.52초에 뻥, 0.9초에 그물이 출렁, 무릎으로 미끄러지는 세리머니 */
  goal(s, t) {
    const kick = since(t, 0.52)
    const net = since(t, 0.88)
    s.fill('#06190f', 0.92)
    for (const d of [-1, 1]) for (let i = 0; i < 6; i++) s.r(d * 24 - 1.5 + (i % 2) * 1.8, 33 + Math.floor(i / 2) * 1.8, 1.4, 1.4, W, 0.95)
    for (const d of [-1, 1]) s.beam(d * 24, 34, -d * 4, 0, 2, 17, '#eafff0', 0.06)
    // 관중석: 물결치는 점들
    for (let i = 0; i < 74; i++) { const x = -32 + (i % 37) * 1.75; const row = i < 37 ? 0 : 1; const j = net >= 0 ? Math.max(0, Math.sin(t * 13 - x * 0.35)) * 2 : 0; s.r(x, 12.5 + row * 2.4 + j, 1.1, 1.5, PARTY[(i * 5) % 6], net >= 0 ? 0.75 : 0.35) }
    // 잔디
    s.r(-60, -64, 120, 64, '#1f7a41')
    for (let i = -5; i < 5; i++) s.r(i * 12, -64, 6, 64, '#279150')
    // 가운데 원과 앞줄
    s.ring(-6, -17, 15, 0.42, 0.9, '#eafff0', 0.55)
    s.r(-60, -34, 120, 0.8, '#eafff0', 0.4)
    s.r(-60, -0.5, 120, 0.7, '#eafff0', 0.9)
    s.z = 1 + 0.34 * ease(seg(t, 1.0, 1.35))
    s.cx = 6 * ease(seg(t, 0.55, 0.85)) * (1 - ease(seg(t, 1.0, 1.3)))
    s.shake(t, kick >= 0 && kick < 0.3 ? 1.1 * Math.exp(-kick * 12) : net >= 0 ? 1.5 * Math.exp(-net * 8) : 0)
    // 골대와 그물 (맞은 곳이 뒤로 볼록)
    const bulge = net < 0 ? 0 : Math.exp(-net * 3.2) * Math.cos(net * 15) * 4.2
    for (let i = 0; i <= 8; i++) { const x = 13 + i * 1.5; for (let y = 0; y < 14; y += 1) { const d = Math.exp(-((x - 19) ** 2 + (y - 9) ** 2) / 22); s.r(x + d * bulge, y, 0.35, 1, '#dfeee6', 0.55) } }
    for (let y = 1.5; y < 14; y += 1.6) for (let x = 13; x < 25; x += 1) { const d = Math.exp(-((x - 19) ** 2 + (y - 9) ** 2) / 22); s.r(x, y + d * bulge * 0.5, 1, 0.35, '#dfeee6', 0.55) }
    s.r(12.4, 0, 1.2, 15, W); s.r(24.6, 0, 1.2, 15, W); s.r(12.4, 14, 13.4, 1.2, W)
    // 공
    const ball = (x: number, y: number, a = 1, z = 1) => { s.pat(['.ww.', 'wkww', 'wwkw', '.ww.'], x - 2 * z, y - 2 * z, { w: W, k: '#1b1310' }, z, a) }
    if (kick < 0) ball(0.5, 2)
    else {
      const k = ease(clamp01(kick / 0.36))
      const at = (j: number): [number, number] => [mix(0.5, 19, j), mix(2, 9, j) + Math.sin(j * Math.PI) * 6]
      if (kick < 0.42) for (let i = 1; i < 9; i++) { const [x, y] = at(Math.max(0, k - i * 0.055)); s.r(x - 1.6 + i * 0.12, y - 1.4, 3 - i * 0.25, 3 - i * 0.25, i < 3 ? '#ffe14d' : '#ff9a3d', 0.65 - i * 0.07) }
      const [x, y] = at(k)
      ball(x + (net > 0 ? bulge * 0.7 : 0), net > 0 ? Math.max(1.9, y - net * net * 26) : y)
      s.spark(0.5, 2, kick, W, 1.3)
      s.ring(1, 3, 2 + kick * 44, 0.8, 1, W, clamp01(0.9 - kick * 3.4))
    }
    // 주인공
    if (kick < 0) {
      const x = mix(-34, -7.5, ease(seg(t, 0, 0.46)))
      for (let i = 1; i < 4; i++) s.clawd(x - i * 2.6, 0, { lean: 1.6, legs: RUN(t - i * 0.03), outfit: 'headband' }, { a: 0.26 - i * 0.06 })
      s.clawd(x, Math.abs(Math.sin(t * 22)) * 0.9, { lean: t > 0.42 ? -1.6 : 1.7, legs: RUN(t), eyes: 'open', armF: tick(t, 7) ? 2 : 0, armB: tick(t, 7) ? 0 : 2, outfit: 'headband' })
      for (let i = 0; i < 4; i++) s.r(x - 9 - i * 2 - rnd(i + Math.floor(t * 14)) * 3, rnd(i + 3) * 2, 1.2, 1.2, '#7fd08a', 0.7)
    } else if (t < 1.05) s.clawd(-7 + kick * 3, 1.4 * Math.sin(clamp01(kick / 0.25) * Math.PI), { lean: 1.9 - seg(kick, 0.12, 0.4) * 1.4, legs: kick < 0.2 ? [0, 0, 1, 1] : undefined, armF: 0, armB: 2, eyes: net >= 0 ? 'star' : 'wide', outfit: 'headband' })
    else {
      const e = t - 1.05
      const x = mix(-7, 1, 1 - Math.exp(-e * 4))
      const sl = Math.exp(-e * 3.4)
      s.clawd(x, 0, { sit: true, bend: -1.5 * Math.min(1, e * 6), armF: 2, armB: 2, eyes: tick(e, 5) && e < 1 ? 'happy' : 'closed', outfit: 'headband', blush: true, sy: 1 + Math.sin(e * 16) * 0.03 })
      for (let i = 0; i < 12; i++) { const k = (rnd(i) + e * 3) % 1; s.r(x - 7 - k * 9, k * 5 * rnd(i + 4), 1.1, 1.1, i % 2 ? '#7fd08a' : '#c9f5cf', sl * (1 - k)) }
    }
    s.burst(net, 800, 40, { x: 0, y: 34, from: Math.PI, to: Math.PI * 2, v: 46, g: 16, life: 2.1, colors: PARTY, streamer: true })
    if (net >= 0 && net < 0.06) s.fill(W, 0.7)
  },

  /** 대관식: 붉은 융단이 깔리고 망토를 두른 채 걸어와, 0.95초에 왕관이 내려앉는다. 양옆 친구들이 꾸벅 */
  king(s, t) {
    const b = since(t, 0.95)
    s.fill('#16071c', 0.93)
    s.z = 1.02 + 0.28 * ease(seg(t, 0.75, 1.15))
    s.shake(t, b < 0 ? 0 : 1 * Math.exp(-b * 9))
    // 기둥과 휘장
    for (const d of [-1, 1]) for (const x of [15, 24]) { const h = 30 * back(seg(t, 0.02 + (x - 15) * 0.008, 0.36), 1.1); s.r(d * x - 1.8, 0, 3.6, h, '#4a2b63'); s.r(d * x - 1, 0, 0.8, h, '#7a4fa0'); s.r(d * x - 2.6, h - 1.4, 5.2, 1.6, '#ffd35c'); s.r(d * x - 2.6, 0, 5.2, 1.4, '#ffd35c') }
    if (b >= 0) { s.rays(t, 12, 14, 9, 56, '#ffd35c', 0.17, 0.35); s.beam(0, 44, 0, 0, 5, 16, '#fff2c0', 0.12) }
    else s.beam(0, 44, 0, 0, 2, 8 + seg(t, 0.4, 0.95) * 8, '#fff2c0', 0.12 * seg(t, 0.4, 0.8))
    // 바닥과 융단 (가운데에서 양옆, 그리고 앞으로)
    s.r(-60, -64, 120, 64, '#2a1238', 0.96)
    const c = ease(seg(t, 0, 0.4))
    s.r(-30 * c, -1, 60 * c, 1.2, '#ffd35c')
    for (let y = 0; y < 52 * c; y++) { const w = 9 + y * 0.42; s.r(-w, -2 - y, w * 2, 1, y % 6 === 0 ? '#c02a45' : '#b01f3a'); s.r(-w, -2 - y, 1, 1, '#ffd35c'); s.r(w - 1, -2 - y, 1, 1, '#ffd35c') }
    // 왕좌
    const th = ease(seg(t, 0.1, 0.42))
    s.r(-8, 0, 16, 17 * th, '#5b2a7a'); s.r(-6.6, 1, 13.2, 14 * th, '#c02a45'); s.r(-8.6, 16.4 * th, 17.2, 1.4, '#ffd35c')
    for (const x of [-8.6, 0, 8.6]) { s.r(x - 1, 17.6 * th, 2, 2.4 * th, '#ffd35c'); s.r(x - 0.5, 20 * th, 1, 1, '#ff6b9a', th) }
    // 나팔 부는 깃발
    for (const d of [-1, 1]) { const k = back(seg(t, 0.12, 0.4), 1.8); s.r(d > 0 ? 34 - 13 * k : -34, 21, 13 * k, 1.2, '#ffd35c'); s.r(d > 0 ? 34 - 15 * k : -34 + 13 * k, 20, 2 * k, 3.2, '#ffe9a8'); const w = Math.sin(t * 8) * 0.5; if (k > 0.5) { s.r(d > 0 ? 25 : -31, 14 + w, 6, 7, '#b01f3a'); s.r(d > 0 ? 27 : -29, 16.4 + w, 2, 2, '#ffd35c') } }
    // 신하들
    const kinds: [PixelKind, number][] = [['mushroom', -19], ['hermit', -13], ['bookworm', 13], ['cactus', 19]]
    const bow = b < 0 ? 0 : ease(seg(b, 0.12, 0.32)) * (1 - 0.35 * Math.abs(Math.sin(b * 5)) * seg(b, 0.5, 0.7))
    kinds.forEach(([kind, x], i) => s.clawd(x, -7 - (i === 0 || i === 3 ? 0 : 3), { bend: bow * 3, sy: 1 - bow * 0.16, eyes: bow > 0.4 ? 'closed' : 'open' }, { kind, s: 0.6, face: x < 0 ? 1 : -1 }))
    // 왕
    const x = mix(-30, 0, ease(seg(t, 0.06, 0.66)))
    if (b < 0) {
      s.clawd(x, t < 0.66 ? Math.abs(Math.sin(t * 18)) * 0.8 : 0, { outfit: 'cape', legs: t < 0.66 ? RUN(t) : undefined, eyes: t > 0.7 ? 'closed' : 'open', armF: t < 0.66 && tick(t, 6) ? 1 : 0 }, { s: 1.1 })
      const f = ease(seg(t, 0.5, 0.95))
      const y = mix(36, 11.2, f)
      if (f > 0) { s.pat(['a..a..a', 'aa.a.aa', 'aaaaaaa', 'abacaba'], -3.8, y, { a: '#ffd35c', b: '#ff6b9a', c: '#7cc8ff' }, 1.1); for (let i = 0; i < 5; i++) s.r(-4 + rnd(i + Math.floor(t * 12)) * 8, y + 5 + rnd(i + 5) * 6, 0.8, 0.8, W, 0.8) }
    } else {
      const wave = b > 0.9
      s.clawd(0, 0, { outfit: 'crown', eyes: b < 0.3 ? 'wide' : wave ? 'happy' : 'closed', sy: b < 0.14 ? 0.82 + b * 1.3 : 1 + Math.sin(b * 5) * 0.015, sx: b < 0.14 ? 1.1 : 1, armF: wave ? (tick(b, 5) ? 2 : 1) : 0, armB: wave ? 0 : 0, blush: true }, { s: 1.1 })
      s.ring(0, 12, 3 + b * 54, 0.8, 1.4, Y, clamp01(1 - b * 2.2))
      s.burst(b, 900, 26, { x: 0, y: 12, from: 0, to: Math.PI * 2, v: 60, g: 14, life: 1.1, colors: [Y, W, '#ffb52e'] })
      for (let i = 0; i < 26; i++) { const e = b - rnd(i) * 1.4; if (e > 0) s.r((rnd(i + 50) - 0.5) * 56 + Math.sin(e * 5 + i) * 1.5, 38 - e * 24, 1, 1.6 * Math.abs(Math.sin(e * 9 + i)) + 0.3, i % 3 ? Y : W, 0.95) }
      for (let i = 0; i < 6; i++) s.spark((rnd(i + 8) - 0.5) * 20, 10 + rnd(i + 18) * 10, (b + i * 0.15) % 0.9, W, 0.7)
      if (b < 0.06) s.fill('#fff2c0', 0.85)
    }
  },

  /** 몸개그: 휘파람 불며 걷다 바나나를 밟고 쭈욱, 공중제비, 0.95초 철퍼덕. 별이 빙빙 돌다 벌떡 일어나 멋쩍게 웃는다 */
  slip(s, t) {
    const sl = since(t, 0.34)
    const b = since(t, 0.95)
    const up = since(t, 2.0)
    s.fill('#2a1d0a', 0.92)
    s.z = 1.05 + (b < 0 ? 0 : 0.26 * back(seg(b, 0, 0.14)))
    s.shake(t, b < 0 ? 0 : 2.4 * Math.exp(-b * 7))
    if (sl >= 0 && b < 0) for (let i = 0; i < 14; i++) { const y = -2 + rnd(i) * 32; const k = (rnd(i + 5) + t * 3.6) % 1; s.r(34 - k * 74, y, 9, 0.7, W, 0.4) }
    s.r(-60, -1, 120, 1, '#c79a5a', 0.9); s.r(-60, -64, 120, 63, '#4a351b')
    for (let i = -6; i < 6; i++) {
      const off = sl >= 0 && b < 0 ? sl * 20 : 0
      s.r(i * 10 - off, -4, 5, 0.6, '#7a5a34', 0.8)
      s.r(i * 14 + 5 - off * 1.4, -11, 7, 0.9, '#6a4c2a', 0.8)
      s.r(i * 20 - off * 2, -23, 10, 1.3, '#5e4325', 0.8)
    }
    // 바나나 껍질
    const ban = (x: number, y: number, flip = false) => s.pat(flip ? ['y...y', '.yyy.', '..k..'] : ['..k..', '.yyy.', 'yy.yy'], x - 2.5, y, { y: '#ffe14d', k: '#8a6a2a' }, 1.1)
    if (sl < 0) ban(-3, 0)
    else { const x = -3 - sl * 9; const y = Math.max(0, Math.sin(clamp01(sl / 1.3) * Math.PI) * 26); ban(x, y, tick(sl, 9) && y > 0) }
    if (sl < 0) {
      const k = t / 0.34
      s.clawd(mix(-28, -4, k), Math.abs(Math.sin(t * 18)) * 0.7, { legs: RUN(t), eyes: 'happy', armF: tick(t, 7) ? 1 : 0, armB: tick(t, 7) ? 0 : 1, outfit: 'cap' })
      s.pat(['.aa', '.a.', 'aa.'], mix(-28, -4, k) + 9, 11 + Math.sin(t * 14), { a: W }, 0.8, 0.9)
    } else if (b < 0) {
      const k = sl / 0.61
      const x = mix(-4, 3, ease(k))
      const y = Math.sin(clamp01((k - 0.16) / 0.84) * Math.PI) * 14
      if (k < 0.2) s.clawd(x, 0.5, { lean: -2.6, legs: [0, 0, 1, 1], eyes: 'wide', armF: 2, armB: 2 })
      else {
        for (let i = 1; i < 4; i++) { const j = Math.max(0.2, k - i * 0.06); s.clawd(mix(-4, 3, ease(j)), Math.sin(clamp01((j - 0.16) / 0.84) * Math.PI) * 14, { rot: -Math.floor(j * 9), eyes: 'wide' }, { a: 0.24 - i * 0.05 }) }
        s.clawd(x, y, { rot: -Math.floor(k * 9), eyes: 'wide', armF: tick(t, 16) ? 2 : -1, armB: tick(t, 16) ? -1 : 2, legs: RUN(t) })
      }
      // 모자는 따로 날아간다
      s.pat(['.aaa.', 'aaaaa', '..bbb'], x - 3 + k * 6, 11 + Math.sin(k * 2.2) * 17, { a: '#4f8fe8', b: '#2f5fa8' }, 1.1)
    } else if (up < 0) {
      const f = b < 0.12
      s.clawd(3, 0, { lie: true, eyes: 'dizzy', sy: f ? 0.6 + b * 3 : 0.94 + Math.sin(b * 6) * 0.03, sx: f ? 1.24 : 1.03 })
      s.dust(3, b, 9, '#e8d3a8')
      s.ring(3, 0, 5 + b * 58, 0.22, 1.5, W, clamp01(1 - b * 2.4))
      s.burst(b, 620, 18, { x: 3, y: 2, from: 0.3, to: Math.PI - 0.3, v: 62, g: 50, life: 0.8, colors: ['#c79a5a', '#e8d3a8', W] })
      // 만화 충격 별
      if (b < 0.24) for (let i = 0; i < 12; i++) { const an = (i / 12) * Math.PI * 2; const r1 = i % 2 ? 11 : 18; s.line(3 + Math.cos(an) * 6, 4 + Math.sin(an) * 5, 3 + Math.cos(an) * r1, 4 + Math.sin(an) * r1 * 0.8, 2.6, 0.7, i % 2 ? '#ff9f2e' : '#ffe14d', 0.95) }
      else for (let i = 0; i < 5; i++) { const an = t * 6 + (i / 5) * Math.PI * 2; s.pat(['.a.', 'aaa', '.a.'], 3 + Math.cos(an) * 8.5 - 1.2, 11.5 + Math.sin(an) * 2.2, { a: i % 2 ? Y : W }, 0.8, Math.sin(an) > 0 ? 0.55 : 1) }
      // 뒤늦게 떨어진 모자
      const hk = clamp01(b / 0.4)
      s.pat(['.aaa.', 'aaaaa', '..bbb'], 12, 22 * (1 - hk * hk), { a: '#4f8fe8', b: '#2f5fa8' }, 1.1)
      if (b < 0.05) s.fill(W, 0.7)
    } else {
      const h = hop(clamp01(up / 0.42), 0.5)
      s.clawd(mix(3, 0, seg(up, 0, 0.3)), h.lift / 0.075, { eyes: up > 0.4 ? 'wink' : 'happy', blush: true, armF: up > 0.4 ? 2 : 1, armB: up > 0.4 ? 0 : 2, sy: h.sy, sx: h.sx })
      s.spark(9, 11, up - 0.45, Y, 1)
      s.dust(0, up - 0.33, 8, '#e8d3a8')
    }
  },
}

/**
 * 장면 한 컷. w × h 화면 픽셀, g = 땅 높이(픽셀), p = 칸 하나(픽셀).
 * 처음 0.1초 떠오르고 끝 0.22초 흐려진다
 */
export function drawScene(c: C2D, id: SceneId, t: number, w: number, h: number, p: number, g: number) {
  const s = new Stage(c, w, h, p, g)
  const { len } = SCENES[id]
  s.alpha = Math.min(1, t / 0.1 + 0.15, Math.max(0, (len - t) / 0.22))
  draw[id](s, t)
  c.globalAlpha = 1
}
