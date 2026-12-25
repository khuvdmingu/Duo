import { useEffect, useRef } from 'react'
import { back, clamp01, loop, mix, rnd, seg } from './motion'

/*
 * 방송 마무리 축포 (12/25). 예전에는 색종이가 한 번 터지고 끝이었다.
 * 쏘아 올림(꼬리) → 꼭대기에서 멈칫 → 터짐(심 · 고리 · 불꽃 꼬리) → 늘어지며 반짝 → 마지막 화음(0.95초)에 큰 것 셋과 색종이.
 */
interface Shell {
  /** 쏘는 때, 터지는 때(초) */
  t0: number
  t1: number
  /** 화면 폭 · 높이의 비율 */
  x0: number
  x: number
  y: number
  n: number
  r: number
  hue: readonly string[]
  ring?: boolean
}
const GOLD = ['#fff3c4', '#ffd23f', '#ffb03f'] as const
const PINK = ['#ffe3ee', '#ff8fb4', '#ff5d8f'] as const
const MINT = ['#e8fff6', '#7ff0c8', '#46c9ff'] as const
const PURP = ['#f0e6ff', '#c9a2ff', '#8c9eff'] as const
export const SHELLS: readonly Shell[] = [
  { t0: 0, t1: 0.42, x0: 0.3, x: 0.24, y: 0.3, n: 26, r: 0.24, hue: MINT },
  { t0: 0.12, t1: 0.6, x0: 0.7, x: 0.77, y: 0.24, n: 26, r: 0.24, hue: PINK },
  { t0: 0.38, t1: 0.95, x0: 0.5, x: 0.5, y: 0.2, n: 54, r: 0.44, hue: GOLD, ring: true },
  { t0: 0.5, t1: 0.99, x0: 0.2, x: 0.15, y: 0.42, n: 22, r: 0.2, hue: PURP },
  { t0: 0.54, t1: 1.03, x0: 0.8, x: 0.86, y: 0.4, n: 22, r: 0.2, hue: MINT },
  { t0: 0.95, t1: 1.38, x0: 0.36, x: 0.32, y: 0.17, n: 28, r: 0.26, hue: PINK, ring: true },
  { t0: 1.05, t1: 1.52, x0: 0.64, x: 0.7, y: 0.32, n: 28, r: 0.24, hue: GOLD },
]
const PAPER = ['#ffd23f', '#ff6b9a', '#7cc8ff', '#8fe3a1', '#c9a2ff']
export const SHOW_LEN = 2.6

/** 불꽃 하나의 거리: 공기에 막혀 금세 느려진다 (0~1) */
const reach = (e: number) => 1 - Math.exp(-4.2 * e)

export function drawFireworks(c: CanvasRenderingContext2D, t: number, W: number, H: number, d: number) {
  c.globalCompositeOperation = 'source-over'
  const S = Math.min(W, H * 0.62)
  SHELLS.forEach((s, si) => {
    // 쏘아 올림: 위로 갈수록 느려진다
    if (t > s.t0 && t < s.t1) {
      const at = (tt: number) => {
        const k = clamp01((tt - s.t0) / (s.t1 - s.t0))
        const e = 1 - (1 - k) ** 2.2
        return [mix(s.x0, s.x, e) * W + Math.sin(k * 14 + si) * 2 * d, mix(1.02, s.y, e) * H] as const
      }
      for (let i = 0; i < 9; i++) {
        const [x, y] = at(t - i * 0.014)
        c.globalAlpha = (1 - i / 9) * 0.9
        c.fillStyle = i < 2 ? '#fff' : s.hue[1]
        const z = (4.6 - i * 0.42) * d
        c.fillRect(x - z / 2, y - z / 2, z, z * 1.7)
      }
    }
    const e = t - s.t1
    if (e < 0 || e > 1.35) return
    const [cx, cy] = [s.x * W, s.y * H]
    const R = s.r * S
    // 심
    if (e < 0.16) {
      c.globalAlpha = 1 - e / 0.16
      c.fillStyle = '#fff'
      c.beginPath()
      c.arc(cx, cy, R * (0.1 + 0.2 * back(clamp01(e / 0.1), 1.6)), 0, 7)
      c.fill()
    }
    if (s.ring && e < 0.5) {
      const k = e / 0.5
      c.globalAlpha = 0.7 * (1 - k)
      c.strokeStyle = s.hue[1]
      c.lineWidth = 5 * d * (1 - k)
      c.beginPath()
      c.arc(cx, cy, R * 1.12 * (1 - (1 - k) ** 3), 0, 7)
      c.stroke()
    }
    for (let i = 0; i < s.n; i++) {
      const q = si * 97 + i
      const a = (i / s.n) * Math.PI * 2 + rnd(q) * 0.22
      const v = (i % 3 === 0 ? 0.55 : 1) * (0.82 + rnd(q + 0.5) * 0.3)
      const life = 0.8 + rnd(q + 0.7) * 0.5
      if (e > life) continue
      const fall = (tt: number) => R * 0.55 * tt * tt
      const pos = (tt: number) => [cx + Math.cos(a) * R * v * reach(tt), cy + Math.sin(a) * R * v * reach(tt) + fall(tt)] as const
      // 꼬리는 조금 전 자리에서 지금 자리까지
      const [x, y] = pos(e)
      const [px, py] = pos(Math.max(0, e - 0.07))
      const out = seg(e, life * 0.55, life)
      const tw = out > 0 ? (Math.floor(t * 30 + q) % 2 ? 1 : 0.35) : 1
      c.globalAlpha = (1 - out) * tw
      c.strokeStyle = e < 0.14 ? '#fff' : s.hue[i % 3]
      c.lineWidth = (3.4 - 1.6 * out) * d
      c.beginPath()
      c.moveTo(px, py)
      c.lineTo(x, y)
      c.stroke()
    }
  })
  // 큰 것이 터진 뒤 색종이가 뒤집히며 내려온다
  const e = t - 0.95
  if (e > 0)
    for (let i = 0; i < 46; i++) {
      const s = i % 2 ? 1 : -1
      const pop = 1 - Math.exp(-3.4 * e)
      const x = W * 0.5 + s * W * (0.06 + 0.5 * rnd(i)) * pop + Math.sin(e * (4 + rnd(i + 0.2) * 3) + i) * 9 * d
      const y = H * 0.24 - H * 0.2 * rnd(i + 0.4) * pop + H * (0.18 + 0.2 * rnd(i + 0.6)) * e * e
      const flip = Math.cos(e * (9 + 7 * rnd(i + 0.8)) + i)
      const z = (7 + 5 * rnd(i + 0.9)) * d
      c.save()
      c.globalAlpha = seg(e, 0, 0.06) * (1 - seg(t, SHOW_LEN - 0.4, SHOW_LEN))
      c.translate(x, y)
      c.rotate(i + e * (rnd(i + 0.3) - 0.5) * 7)
      c.scale(1, Math.abs(flip) < 0.15 ? 0.15 : flip)
      c.fillStyle = PAPER[i % PAPER.length]
      c.fillRect(-z / 2, -z / 3.4, z, z / 1.7)
      c.restore()
    }
  c.globalAlpha = 1
}

export function Fireworks() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    const c = cv?.getContext('2d')
    if (!cv || !c) return
    // 화면 전체라 1.5배까지만 (폰에서 칠할 점을 절반 가까이 아낀다)
    const d = Math.min(1.5, window.devicePixelRatio || 1)
    const W = (cv.width = Math.round(cv.clientWidth * d))
    const H = (cv.height = Math.round(cv.clientHeight * d))
    return loop((t) => {
      c.clearRect(0, 0, W, H)
      if (t > SHOW_LEN) return false
      drawFireworks(c, t, W, H, d)
    })
  }, [])
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-40 h-full w-full" />
}
