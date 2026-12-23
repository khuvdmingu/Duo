/*
 * 단어 팩 그림 (12/23, 사용자: 「카드팩 디자인도 영상 후반부에 나오는 저런 스타일이나 첨부된 이미지 같은 스타일로」).
 * 레퍼런스에서 가져온 원리 (그림은 새로 그렸다):
 *   1) 배경은 색 없이 점의 크기와 밝기로만 그린 풍경, 색은 캐릭터에만
 *   2) 뒷면 캐릭터는 흰 테두리 스티커: 조금 기울고, 옆면이 얇게 보인다
 * 풍경은 철마다 하나. 점 하나의 밝기를 (가로, 높이) 로 셈하므로 어떤 크기에도 맞는다
 */
import { CHARACTERS, cachedCharacter, clawdMovePose, drawClawd, moveSec, type ClawdMove, type ClawdPose, type PixelKind } from '@/components/clawd'
import { charDepthNow, clawdSkinNow, fineMovesNow, seasonOf } from '@/components/looks'

export type PackSeason = ReturnType<typeof seasonOf>
/** 팩 이름과 그 팩에서 노는 몸짓 */
export const PACK_SCENE: Record<PackSeason, { name: string; short: string; act: ClawdMove; drift: string }> = {
  spring: { name: '벚꽃 언덕', short: '봄 팩', act: 'butterfly', drift: '#FFC2D4' },
  summer: { name: '노을 바다', short: '여름 팩', act: 'watermelon', drift: '#FFE3A0' },
  autumn: { name: '달밤 억새', short: '가을 팩', act: 'moon', drift: '#FFB868' },
  winter: { name: '겨울 호수', short: '겨울 팩', act: 'skate', drift: '#FFFFFF' },
}

/* ---------- 점으로 그린 풍경 ---------- */

const h1 = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return s - Math.floor(s)
}
const h2 = (x: number, y: number) => h1(x * 1.73 + y * 57.31)
const frac = (n: number) => n - Math.floor(n)
const clamp01 = (n: number) => Math.max(0, Math.min(1, n))
/** 땅 높이 (점 줄). 캐릭터는 여기에 선다 */
export const PACK_GROUND = 7

/** 뾰족한 산: 봉우리마다 [가로(0~1), 높이, 비탈] */
const peaks = (X: number, W: number, list: readonly (readonly [number, number, number])[]) => Math.max(...list.map(([c, h, k]) => h - Math.abs(X - c * W) * k)) + Math.sin(X * 0.9) * 0.6 + h1(Math.floor(X)) * 0.9
/** 둥근 언덕 */
const hill = (X: number, base: number, amp: number, freq: number, ph: number) => base + amp * Math.sin(X * freq + ph) + amp * 0.35 * Math.sin(X * freq * 2.3 + ph * 2)

/** 침엽수 하나: 층층이 내려오는 잎. 왼쪽 가장자리와 층 끝에 눈이 얹혀 밝다. 나무가 아니면 -1 */
function pine(X: number, Y: number, cx: number, base: number, tall: number) {
  const t = (Y - base) / tall
  if (t < 0 || t > 1) return -1
  // 층 셋: 층마다 아래가 넓고 위가 좁다
  const n = Math.min(2, Math.floor(t * 3))
  const u = t * 3 - n
  const half = (1 - n * 0.27) * tall * 0.36 * (1 - u * 0.72)
  const d = X - cx
  if (Math.abs(d) > half) return t < 0.05 && Math.abs(d) < 1 ? 0.4 : -1
  return d < -half * 0.35 ? 0.95 : d < half * 0.35 ? 0.62 : 0.3
}

/** (X, Y) 점의 밝기 0~1. X = 왼쪽부터, Y = 바닥부터 (점 수), W · H = 판 크기 (점 수) */
export function dotLum(season: PackSeason, X: number, Y: number, W: number, H: number): number {
  const g = PACK_GROUND
  const sky = 0.05 + 0.05 * (1 - Y / H)
  const star = h2(X, Y) > 0.99 ? 0.75 : sky
  const disc = (cx: number, cy: number, r: number, glow = 2) => {
    const d = Math.hypot(X - cx, Y - cy)
    return d <= r ? 1 : d < r * glow ? 0.3 * (1 - (d - r) / (r * (glow - 1))) : 0
  }
  if (season === 'winter') {
    // 얼음: 가로로 긴 빛줄기, 물가에 쌓인 눈
    if (Y < g) return Y >= g - 1 ? 0.85 : h2(Math.floor(X / 6 + Y * 0.7), Y) > 0.66 ? 0.6 : 0.2
    for (const [c, b, t] of [[0.07, g, 21], [0.96, g, 17], [0.83, g + 1, 12], [0.21, g + 2, 11]] as const) {
      const v = pine(X, Y, c * W, b, t)
      if (v >= 0) return v
    }
    // 눈 덮인 둔덕: 능선만 밝고 안쪽은 어둡다 (나무와 친구가 떠 보이게)
    const near = hill(X, g + 5, 2, 0.11, 1)
    if (Y < near) return near - Y < 1.2 ? 0.8 : 0.2
    const m = g + peaks(X, W, [[0.34, 24, 0.95], [0.68, 17, 0.8], [0.02, 14, 0.7], [1.02, 13, 0.6]])
    if (Y < m) {
      const lit = Math.sin(X * 0.55 + Y * 0.8) > -0.1
      return m - Y < 4 + h1(X) * 3 ? (lit ? 0.9 : 0.6) : lit ? 0.42 : 0.22
    }
    return Math.max(star, disc(W * 0.8, Math.min(H - 14, g + 33), 4))
  }
  if (season === 'spring') {
    if (Y < g) return h2(X, Y) > 0.86 ? 0.9 : 0.28 + 0.1 * h2(Y, X)
    // 벚나무: 줄기와 뭉게뭉게 꽃
    const tx = W * 0.2 + (Y - g) * 0.12
    const blobs = [[0.18, 25, 9], [0.05, 21, 7], [0.36, 22, 7.5], [0.24, 32, 6.5], [0.1, 30, 5.5]] as const
    const inBlob = Math.max(...blobs.map(([c, y, r]) => 1 - Math.hypot(X - c * W, Y - g - y) / r))
    if (inBlob > 0) return h2(X * 3, Y * 2) > 0.24 ? 0.6 + 0.4 * clamp01(inBlob * 2) : 0.25
    if (Y < g + 18 && Math.abs(X - tx) < 1.7 - (Y - g) * 0.05) return 0.45
    const a = hill(X, g + 7, 3, 0.07, 0.5)
    if (Y < a) return 0.5 - 0.2 * ((a - Y) / 9)
    const b = hill(X, g + 14, 4, 0.06, 3.2)
    if (Y < b) return 0.26
    return Math.max(sky, disc(W * 0.78, Math.min(H - 12, g + 30), 4.5, 2.6) * 0.9)
  }
  if (season === 'summer') {
    if (Y < g) return 0.42 + 0.3 * h2(X, Y)
    const sea = g + 13
    const cx = W * 0.55
    if (Y < sea) {
      const near = Math.exp(-(((X - cx) / (5 + (sea - Y) * 0.9)) ** 2))
      const wave = Math.sin(Y * 2.1 + Math.sin(X * 0.32 + Y * 1.7) * 1.4)
      return 0.12 + (wave > 0.25 ? 0.2 : 0) + near * (wave > -0.2 ? 0.64 : 0.1)
    }
    // 섬 둘
    const isle = Math.max(4 - Math.abs(X - W * 0.12) * 0.45, 3 - Math.abs(X - W * 0.9) * 0.4)
    if (Y - sea < isle) return 0.24
    // 수평선에 걸린 해: 아래쪽이 띠로 끊긴다
    const d = Math.hypot(X - cx, Y - sea)
    if (d < 13) return Y - sea < 7 && frac((Y - sea) / 2.4) < 0.36 ? 0.08 : 0.95 - 0.25 * (1 - (Y - sea) / 13)
    const cloud = Math.max(1 - Math.hypot((X - W * 0.22) / 9, (Y - sea - 19) / 2.2), 1 - Math.hypot((X - W * 0.86) / 8, (Y - sea - 14) / 1.8))
    if (cloud > 0) return 0.45
    return Math.max(sky, d < 24 ? 0.24 * (1 - (d - 13) / 11) : 0)
  }
  if (Y < g) return h2(X, Y) > 0.88 ? 0.8 : 0.2 + 0.1 * h2(Y, X)
  // 억새: 바람 쪽으로 휜 대와 보송한 이삭
  for (let i = 0; i < 11; i++) {
    const side = i % 2 ? 1 - h1(i) * 0.24 : h1(i) * 0.26
    const tall = 11 + h1(i + 40) * 10
    const t = (Y - g) / tall
    if (t < 0 || t > 1) continue
    const bend = side * W + t * t * 5
    const d = Math.abs(X - bend)
    if (t > 0.62 && d < 1.7 - (t - 0.62) * 2.6) return 0.95
    if (d < 0.55) return 0.5
  }
  const a = hill(X, g + 6, 2.5, 0.08, 2)
  if (Y < a) return 0.34 - 0.14 * ((a - Y) / 8)
  const b = hill(X, g + 13, 3.5, 0.07, 0.4)
  if (Y < b) return 0.2
  const mx = W * 0.6
  const my = Math.min(H - 15, g + 30)
  const m = disc(mx, my, 9, 1.8)
  if (m === 1) return [[-3, 2, 2.2], [2.5, -2, 2.8], [3, 4, 1.5]].some(([x, y, r]) => Math.hypot(X - mx - x, Y - my - y) < r) ? 0.66 : 1
  return Math.max(star, m)
}

/** 점 풍경을 한 번 그려 둔다 (움직이지 않는 것). step = 점 사이 (화면 점), quiet = 왼쪽 위에서 글자가 놓일 [너비, 높이] (여기는 점을 재운다) */
export function drawDots(c: CanvasRenderingContext2D, W: number, H: number, step: number, season: PackSeason, ink: string, strength = 1, quiet?: readonly [number, number]) {
  const cols = Math.ceil(W / step)
  const rows = Math.ceil(H / step)
  c.fillStyle = ink
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      let v = dotLum(season, i, j, cols, rows)
      if (quiet) {
        const far = Math.max((i + 0.5) * step - quiet[0], H - (rows - j - 0.5) * step < 0 ? 0 : (rows - j - 0.5) * step - quiet[1])
        if (far < step * 6) v *= far <= 0 ? 0.12 : 0.12 + 0.88 * (far / (step * 6))
      }
      const r = step * (0.13 + 0.31 * Math.sqrt(v))
      c.globalAlpha = clamp01((0.1 + 0.8 * v) * strength)
      c.beginPath()
      c.arc((i + 0.5) * step, H - (j + 0.5) * step, r, 0, Math.PI * 2)
      c.fill()
    }
  c.globalAlpha = 1
}

/** 떠다니는 것: 눈 · 꽃잎 · 잎. 여름은 물결 위 반짝임 */
export function drawDrift(c: CanvasRenderingContext2D, W: number, H: number, step: number, season: PackSeason, t: number, ink?: string) {
  c.fillStyle = ink ?? PACK_SCENE[season].drift
  const n = Math.max(6, Math.round((W * H) / (step * step * 170)))
  for (let i = 0; i < n; i++) {
    if (season === 'summer') {
      const on = Math.sin(t * (1.4 + h1(i) * 1.6) + i * 2.1)
      if (on < 0.35) continue
      const y = PACK_GROUND + 1 + h1(i + 30) * 10
      const s = step * 0.5 * on
      c.fillRect(Math.round(W * (0.3 + h1(i + 60) * 0.5) - s / 2), Math.round(H - y * step - s / 2), Math.max(1, Math.round(s)), Math.max(1, Math.round(s)))
      continue
    }
    const sp = 0.05 + h1(i) * 0.05
    const k = frac(h1(i + 9) + t * sp)
    const sway = Math.sin(t * (0.8 + h1(i + 3)) + i) * step * (season === 'winter' ? 1 : 2)
    const s = Math.round(step * (season === 'winter' ? 0.45 + h1(i + 5) * 0.4 : 0.7))
    c.globalAlpha = Math.min(1, (1 - k) * 4, k * 8) * 0.9
    c.fillRect(Math.round(W * h1(i + 77) + sway + (season === 'winter' ? 0 : k * W * 0.15)), Math.round(k * (H - PACK_GROUND * step)), s, season === 'winter' ? s : Math.max(1, Math.round(s * 0.6)))
  }
  c.globalAlpha = 1
}

/* ---------- 점 숫자 ---------- */

const DIGIT: Record<string, string> = {
  '0': '01110100011001110101110011000101110', '1': '00100011000010000100001000010001110', '2': '01110100010000100010001000100011111',
  '3': '11110000010000101110000010000111110', '4': '00010001100101010010111110001000010', '5': '11111100001111000001000011000101110',
  '6': '00110010001000011110100011000101110', '7': '11111000010001000100010000100001000', '8': '01110100011000101110100011000101110',
  '9': '01110100011000101111000010001001100', x: '00000000001000101010001000101010001',
}
/** 5×7 점 숫자. 오른쪽 끝을 x 에 맞춘다. 너비를 돌려준다 */
export function drawDigits(c: CanvasRenderingContext2D, text: string, x: number, y: number, p: number, color: string) {
  const w = text.length * 6 - 1
  c.fillStyle = color
  ;[...text].forEach((ch, n) => {
    const bits = DIGIT[ch] ?? ''
    for (let i = 0; i < bits.length; i++) if (bits[i] === '1') c.fillRect(x - (w - n * 6 - (i % 5)) * p, y + Math.floor(i / 5) * p, p, p)
  })
  return w * p
}

/* ---------- 스티커 ---------- */

/** 스티커가 될 수 있는 친구 (자벌레는 몸이 가로로 길어 뺀다) */
export const STICKER_KINDS = CHARACTERS.filter((k): k is PixelKind => !['kiwi', 'plant', 'both', 'worm'].includes(k))
/** 단어마다 늘 같은 친구가 나온다 */
export function stickerOf(id: string): PixelKind {
  let n = 7
  for (const ch of id) n = (n * 31 + ch.charCodeAt(0)) >>> 0
  // 위아래 비트를 섞는다. 안 섞으면 친구가 31명일 때 마지막 글자 하나로만 갈린다 (12/23 시험이 잡음)
  n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d)
  n = (n ^ (n >>> 13)) >>> 0
  return STICKER_KINDS[n % STICKER_KINDS.length]
}
/** 스티커마다 다른 자세 */
export const STICKER_POSES: readonly ClawdPose[] = [
  { armF: 2 }, { eyes: 'happy', armF: 2, armB: 2, blush: true }, { eyes: 'wink', armF: 1 }, { eyes: 'star', armB: 2 }, { eyes: 'heart', blush: true }, { armF: 2, legs: [1, 0, 0, 0], eyes: 'happy' },
]

/** 스티커 한 장. p = 한 칸 (화면 점), deg = 기울기. (x, y) = 가운데 */
export function drawSticker(c: CanvasRenderingContext2D, x: number, y: number, p: number, kind: PixelKind, pose: ClawdPose, deg = 0) {
  const w = Math.ceil(p * 28)
  const h = Math.ceil(p * 26)
  const make = () => {
    const cv = document.createElement('canvas')
    cv.width = w
    cv.height = h
    return cv
  }
  const art = make()
  drawClawd(art.getContext('2d')!, w / 2, h - p * 6, p, kind === 'clawd' ? { ...pose, skin: clawdSkinNow() } : pose, 1, kind)
  // 비치는 칸(라면 김)은 스티커에서 뺀다. 두면 흰 테두리가 뿔처럼 솟는다
  const px = art.getContext('2d')!.getImageData(0, 0, w, h)
  for (let i = 3; i < px.data.length; i += 4) if (px.data[i] < 230) px.data[i] = 0
  art.getContext('2d')!.putImageData(px, 0, 0)
  /** 한 가지 색으로 물들인 윤곽 */
  const flat = (color: string) => {
    const cv = make()
    const g = cv.getContext('2d')!
    g.drawImage(art, 0, 0)
    g.globalCompositeOperation = 'source-in'
    g.fillStyle = color
    g.fillRect(0, 0, w, h)
    return cv
  }
  const side = flat('#A9AFBC')
  const edge = flat('#FFFFFF')
  c.save()
  c.translate(x, y)
  c.rotate((deg * Math.PI) / 180)
  c.imageSmoothingEnabled = true
  const at = (im: HTMLCanvasElement, dx: number, dy: number) => c.drawImage(im, -w / 2 + dx, -h * 0.58 + dy)
  const r = p * 1.05
  const ring = (im: HTMLCanvasElement, ox: number, oy: number) => {
    for (let i = 0; i < 24; i++) at(im, ox + Math.cos((i * Math.PI) / 12) * r, oy + Math.sin((i * Math.PI) / 12) * r)
  }
  // 옆면: 오른쪽 아래로 얇게
  ring(side, p * 0.45, p * 0.6)
  ring(edge, 0, 0)
  at(edge, 0, 0)
  at(art, 0, 0)
  c.restore()
}

/* ---------- 팩 안에서 노는 친구 ---------- */

/** 홈에서 고른 대표 친구 (키위 · 화분이면 클라드) */
export function packFriend(): PixelKind {
  const k = cachedCharacter()
  return k === 'kiwi' || k === 'plant' || k === 'both' || k === 'worm' ? 'clawd' : k
}

export type PackMood = 'season' | 'think' | 'right' | 'gold' | 'miss'
const MOOD_ACT: Record<Exclude<PackMood, 'season'>, ClawdMove> = { think: 'tilt', right: 'confetti', gold: 'sparkle', miss: 'blush' }

/** t 초 때의 친구를 그린다. 몸짓이 끝나면 잠깐 서 있다가 다시 한다 */
export function drawPackFriend(c: CanvasRenderingContext2D, x: number, ground: number, p: number, kind: PixelKind, season: PackSeason, mood: PackMood, t: number) {
  const m = mood === 'season' ? PACK_SCENE[season].act : MOOD_ACT[mood]
  const fine = fineMovesNow()
  const T = moveSec(m, fine)
  const rest = mood === 'think' ? 1.6 : 0.9
  const u = t % (T + rest)
  const r = u < T ? clawdMovePose(m, u, 0, fine) : { pose: { blink: u - T > 0.4 && u - T < 0.54 } as ClawdPose, lift: 0 }
  const pose: ClawdPose = { ...r.pose }
  if (kind === 'clawd') pose.skin = clawdSkinNow()
  if (charDepthNow()) pose.depth = 2
  if (mood === 'gold') pose.outfit = 'crown'
  drawClawd(c, x, ground - (r.lift * p) / 0.075, p, pose, 1, kind)
}
