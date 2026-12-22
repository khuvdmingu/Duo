/*
 * 반 칸 판 (12/23): 소품과 효과를 한 칸의 절반 크기로 찍는다. 좌표는 칸 단위, x = 몸 가운데에서 앞으로, y = 땅에서 위로.
 * 몸을 기울이거나 돌려도 점은 격자에 맞춰 떨어지므로 흐려지지 않는다
 */
/** 판의 왼쪽 끝 · 아래 끝 (칸), 크기 (반 칸 수) */
const X0 = -30
const Y0 = -1
const GW = 128
const GH = 46

/** 자리 바꾸기: 돌리고(시계 방향 °) 늘인 뒤 옮긴다. 가운데 (px, py) 를 축으로 */
export interface Xf { cos: number; sin: number; sx: number; sy: number; px: number; py: number; dx: number; dy: number }
export const xf = (deg = 0, px = 0, py = 0, dx = 0, dy = 0, sx = 1, sy = 1): Xf => {
  const a = (deg * Math.PI) / 180
  return { cos: Math.cos(a), sin: Math.sin(a), sx, sy, px, py, dx, dy }
}
export const apply = (m: Xf, x: number, y: number): [number, number] => {
  const u = (x - m.px) * m.sx
  const v = (y - m.py) * m.sy
  return [m.px + m.dx + u * m.cos + v * m.sin, m.py + m.dy - u * m.sin + v * m.cos]
}

export class Raster {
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
