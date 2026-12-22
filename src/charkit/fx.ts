/*
 * 반 칸 효과 (12/23): 얼음 자국 · 튀는 가루 · 눈구름 · 반짝임. 모두 Raster 에 찍는다. k = 진행 0~1 이고 끝나면 스스로 사라진다
 */
import type { Raster } from './raster'

const ICE = '#CFEBFF'
const ICE_D = '#7FB4DA'
/** 날이 지나간 얼음 자국: x0 → x1, 군데군데 끊긴다 */
export const track = (g: Raster, x0: number, x1: number, fade: number) => {
  const [a, b] = x0 < x1 ? [x0, x1] : [x1, x0]
  for (let u = a; u < b; u += 0.5) {
    const n = Math.abs(Math.round(u * 2) * 7) % 11
    if (n / 11 < fade) continue
    g.dot(u + 0.25, -0.25, n % 4 ? ICE_D : ICE)
  }
}
/** 얼음 가루: (x, y) 에서 dir 쪽으로 튀어 포물선으로 떨어진다. k = 0~1 */
export const spray = (g: Raster, x: number, y: number, dir: number, k: number, n = 7) => {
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
export const puff = (g: Raster, x: number, y: number, k: number, r = 3) => {
  if (k <= 0 || k >= 1) return
  for (let i = 0; i < 9; i++) {
    const a = (i * Math.PI * 2) / 9 + 0.3
    const d = r * (0.4 + k * 1.2)
    const s = (1 - k) * (1 + (i % 3) * 0.4)
    for (let v = -s; v <= s; v += 0.5) for (let u = -s; u <= s; u += 0.5) if (Math.hypot(u, v) <= s) g.dot(x + Math.cos(a) * d + u, Math.max(0, y + Math.sin(a) * d * 0.7 + v), PUFF[i % 3])
  }
}
export const spark = (g: Raster, x: number, y: number, on: boolean, color = '#FFE39A') => {
  if (!on) return
  for (const [u, v] of [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) g.dot(x + u, y + v, u || v ? color : '#FFFFFF')
}
