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
/** 흙먼지 (12/25): 발밑 x 에서 dir 쪽으로 낮게 퍼졌다 가라앉는다. k = 0~1 */
export const dust = (g: Raster, x: number, k: number, dir: number, n = 5) => {
  if (k <= 0 || k >= 1) return
  for (let i = 0; i < n; i++) {
    const v = 0.5 + ((i * 37) % 10) / 12
    if (k > 0.55 + (i % 3) * 0.15) continue
    g.dot(x + dir * k * (1.5 + v * 3.5), Math.max(0, Math.sin(Math.min(1, k * 1.2) * Math.PI) * (0.5 + ((i * 53) % 10) / 9)), i % 2 ? '#E9DFCB' : '#CFC3AA')
  }
}
/** 터지는 빛살 (12/25): (x, y) 에서 n 갈래로 뻗으며 짧아진다. k = 0~1 */
export const burst = (g: Raster, x: number, y: number, k: number, n = 8, r = 3, color = '#FFE39A') => {
  if (k <= 0 || k >= 1) return
  const a0 = r * (0.25 + k * 0.75)
  const len = (1 - k) * 1.5 + 0.5
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.26
    for (let d = a0; d < a0 + len; d += 0.5) g.dot(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.9, d < a0 + 0.5 && k < 0.6 ? '#FFFFFF' : color)
  }
}
const CONFETTI = ['#FF8FB1', '#FFD66B', '#8CC4F2', '#7BD88F', '#FFFFFF']
/** 색종이 (12/25): (x, y) 에서 위로 솟았다가 팔랑이며 땅까지 내려온다. k = 0~1 */
export const confetti = (g: Raster, x: number, y: number, k: number, n = 14, spread = 8) => {
  if (k <= 0 || k >= 1) return
  const rise = Math.sin(Math.min(1, k / 0.45) * (Math.PI / 2))
  const fall = Math.pow(Math.max(0, k - 0.3), 2) * 30
  for (let i = 0; i < n; i++) {
    const a = (i * 2.399) % Math.PI
    const v = 0.55 + ((i * 29) % 10) / 22
    const py = y + (Math.sin(a) * 6 * v + 2) * rise - fall
    if (py < 0) continue
    g.rect(x + Math.cos(a) * spread * v * Math.min(1, k * 1.6) + Math.sin(k * 9 + i) * 0.5, py, 0.5, (i + Math.floor(k * 8)) % 2 ? 1 : 0.5, CONFETTI[i % CONFETTI.length])
  }
}
