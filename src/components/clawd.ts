/*
 * Clawd (Claude Code 첫 화면의 주황 캐릭터)를 픽셀로 그린다. 그림 파일 없이 칸만 칠한다.
 * 터미널 로고 「 ▐▛███▜▌ / ▝▜█████▛▘ / ▘▘ ▝▝ 」의 4분할 블록을 칸으로 옮긴 것:
 *   18×10 칸 — 몸 12×8(가운데), 양옆 팔 2×2, 세로 눈 1×2(몸에 뚫린 구멍), 다리 넷 1×2
 * 몸짓(CLAWD_MOVES)도 코드로: 칸을 옮기고 늘이고, 눈 모양·팔·소품(하트·생각 점·우산…)을 바꾼다.
 * 앱(KiwiStage)과 위젯 그림(scripts/widget-kiwi-frames.py)이 같은 모양을 쓴다.
 */

export const CLAWD_BODY = '#D77757'
export const CLAWD_EYE = '#1b1310'
const HEART = '#ff6b81'
const WHITE = '#fff8ea'
const UMBRELLA = '#7c8cff'
const UMBRELLA_DARK = '#5a67d8'
const HANDLE = '#c9c3b8'
const SWEAT = '#8fd8ff'
const PHONE = '#3a3f4b'
const PHONE_CUP = '#2b2f38'
const PHONE_LIGHT = '#8C9EFF'

export type ClawdEyes = 'open' | 'closed' | 'happy' | 'wide'
export type ClawdExtra = 'heart' | 'dots' | 'umbrella' | 'sweat' | 'bang' | 'note' | 'headphones'

export type ClawdPose = {
  /** 다리 넷(왼쪽부터)이 들린 칸 수 0~1 */
  legs?: [number, number, number, number]
  /** 누움: 다리를 숨기고 몸을 땅에 붙이고 눈을 감는다 */
  lie?: boolean
  /** 앉음: 다리를 숨기고 몸을 땅에 붙인다 (눈은 뜬다) */
  sit?: boolean
  /** 눈 감기 (eyes: 'closed' 와 같음) */
  blink?: boolean
  eyes?: ClawdEyes
  /** 눈을 옆(앞 +1 / 뒤 -1)·위로 */
  look?: number
  lookUp?: boolean
  /** 앞쪽 팔 들기 (손 흔들기) 0 = 내림, 1 = 반쯤, 2 = 머리 옆까지 */
  wave?: number
  /** 양팔 다 들기 (기쁨) */
  cheer?: boolean
  /** 팔 높이 직접 (-1 = 한 칸 아래, 0 = 보통, 2 = 위) — 있으면 wave·cheer 보다 먼저 */
  armF?: number
  armB?: number
  /** 세로로 늘이기·누르기 (숨쉬기·착지), 가로 (빙글 돌기·젤리) */
  sy?: number
  sx?: number
  /** 몸 전체를 옆으로 (칸, 춤·덜덜) */
  dx?: number
  /** 위쪽일수록 옆으로 기울이기 (칸, 바람·춤) */
  lean?: number
  extra?: ClawdExtra
  /** 소품 움직임 0~1 */
  extraT?: number
}

type Cell = { c: number; r: number; w: number; h: number; color: string }

/** 칸 목록. face = 1 이면 오른쪽(앞)을 본다 */
export function clawdCells(pose: ClawdPose, face: 1 | -1 = 1, variant: PixelKind = 'clawd'): Cell[] {
  const out: Cell[] = []
  const flip = (c: number, w: number) => (face === 1 ? c : 17 - c - (w - 1))
  const put = (c: number, r: number, w: number, h: number, color: string) => out.push({ c: flip(c, w), r, w, h, color })
  if (variant === 'mushroom') mushroomBody(pose, put)
  else clawdBody(pose, put)
  extras(pose, put, variant)
  return out
}

type Put = (c: number, r: number, w: number, h: number, color: string) => void

/**
 * 버섯이 (Clawd 의 친구): 보라 갓에 연보라 점, 크림색 기둥 몸, 눈은 Clawd 와 같은 세로 막대 눈,
 * 기둥 옆 작은 팔과 다리 둘. Clawd 만큼 단순한 칸 그림
 */
const CAP = '#8E6BD6'
const CAP_RIM = '#6F4FB8'
const CAP_SPOT = '#E9DDFB'
const STEM = '#F2E6CF'
const STEM_DARK = '#DCCBAA'
function mushroomBody(pose: ClawdPose, put: Put) {
  const E = CLAWD_EYE
  // 갓
  put(6, 0, 6, 1, CAP)
  put(4, 1, 10, 1, CAP)
  put(3, 2, 12, 2, CAP)
  put(3, 4, 12, 1, CAP_RIM)
  put(6, 1, 1, 1, CAP_SPOT)
  put(11, 2, 1, 1, CAP_SPOT)
  put(5, 3, 1, 1, CAP_SPOT)
  // 기둥 몸
  put(6, 5, 6, 3, STEM)
  // 팔 (앞팔 = 12·13칸, 손 흔들면 위로)
  const front = pose.armF ?? (pose.cheer ? 2 : (pose.wave ?? 0))
  const back = pose.armB ?? (pose.cheer ? 2 : 0)
  put(12, 6 - Math.max(-1, front), 2, 1, STEM)
  put(4, 6 - Math.max(-1, back), 2, 1, STEM)
  // 눈: Clawd 와 같은 세로 막대 눈 (기둥 위쪽)
  const eyes: ClawdEyes = pose.lie || pose.blink ? 'closed' : (pose.eyes ?? 'open')
  const lx = Math.round(pose.look ?? 0)
  if (eyes === 'closed') {
    put(6, 6, 2, 1, E)
    put(10, 6, 2, 1, E)
  } else if (eyes === 'happy') {
    for (const [c0, r0] of [
      [6, 6],
      [7, 5],
      [8, 6],
      [9, 6],
      [10, 5],
      [11, 6],
    ])
      put(c0, r0, 1, 1, E)
  } else if (eyes === 'wide') {
    put(7 + lx, 4, 1, 3, E)
    put(10 + lx, 4, 1, 3, E)
  } else {
    put(7 + lx, 5 + (pose.lookUp ? -1 : 0), 1, 2, E)
    put(10 + lx, 5 + (pose.lookUp ? -1 : 0), 1, 2, E)
  }
  // 다리 둘
  if (!pose.lie && !pose.sit) {
    const L = pose.legs ?? [0, 0, 0, 0]
    put(7, 8, 1, L[0] || L[2] ? 1 : 2, STEM_DARK)
    put(10, 8, 1, L[1] || L[3] ? 1 : 2, STEM_DARK)
  }
}

function clawdBody(pose: ClawdPose, put: Put) {
  const B = CLAWD_BODY
  // 몸
  put(3, 0, 12, 8, B)
  // 팔 (앞팔 = 15·16칸)
  const front = pose.armF ?? (pose.cheer ? 2 : (pose.wave ?? 0))
  const back = pose.armB ?? (pose.cheer ? 2 : 0)
  put(15, 4 - front, 2, 2, B)
  put(1, 4 - back, 2, 2, B)
  // 눈
  const E = CLAWD_EYE
  const eyes: ClawdEyes = pose.lie || pose.blink ? 'closed' : (pose.eyes ?? 'open')
  const lx = Math.round(pose.look ?? 0)
  const up = pose.lookUp ? -1 : 0
  if (eyes === 'closed') {
    put(4, 3, 2, 1, E)
    put(12, 3, 2, 1, E)
  } else if (eyes === 'happy') {
    for (const [c0, r0] of [
      [4, 3],
      [5, 2],
      [6, 3],
      [11, 3],
      [12, 2],
      [13, 3],
    ])
      put(c0, r0, 1, 1, E)
  } else if (eyes === 'wide') {
    put(5 + lx, 1, 1, 3, E)
    put(12 + lx, 1, 1, 3, E)
  } else {
    put(5 + lx, 2 + up, 1, 2, E)
    put(12 + lx, 2 + up, 1, 2, E)
  }
  // 다리
  if (!pose.lie && !pose.sit) {
    const L = pose.legs ?? [0, 0, 0, 0]
    ;[4, 6, 11, 13].forEach((c, i) => put(c, 8, 1, L[i] ? 1 : 2, B))
  }
}

/** 소품 (하트·생각 점·음표·우산·땀·느낌표·헤드폰): Clawd·꽃게 같이 */
function extras(pose: ClawdPose, put: Put, variant: PixelKind) {
  const t = pose.extraT ?? 0
  switch (pose.extra) {
    case 'heart': {
      // 앞쪽 위로 떠오르는 하트
      const r0 = -5 - Math.round(t * 3)
      put(12, r0, 1, 1, HEART)
      put(14, r0, 1, 1, HEART)
      put(11, r0 + 1, 5, 1, HEART)
      put(12, r0 + 2, 3, 1, HEART)
      put(13, r0 + 3, 1, 1, HEART)
      break
    }
    case 'dots': {
      // 생각 중: 점이 하나씩
      const n = Math.floor(t * 8) % 4
      for (let i = 0; i < n; i++) put(10 + i * 2, -2, 1, 1, WHITE)
      break
    }
    case 'note': {
      // 음표: 앞쪽 위로 흔들리며
      const r0 = -6 - Math.round(t * 2)
      const c0 = 13 + (Math.floor(t * 6) % 2)
      put(c0 + 1, r0, 1, 4, WHITE)
      put(c0 + 2, r0, 1, 1, WHITE)
      put(c0, r0 + 3, 2, 1, WHITE)
      break
    }
    case 'umbrella': {
      // 앞팔로 든 우산 (손잡이 15칸)
      put(10, -8, 7, 1, UMBRELLA)
      put(8, -7, 11, 1, UMBRELLA)
      put(7, -6, 13, 1, UMBRELLA_DARK)
      put(15, -5, 1, 7, HANDLE)
      break
    }
    case 'sweat':
      put(1, -3, 1, 1, SWEAT)
      put(0, -2, 3, 2, SWEAT)
      break
    case 'bang':
      put(9, -5, 1, 3, WHITE)
      put(9, -1, 1, 1, WHITE)
      break
    case 'headphones': {
      // 듣기 모드: 머리에 띠 + 양쪽 귀덮개 (꽃게는 눈자루 위로)
      const top = -1
      const cup = variant === 'mushroom' ? 2 : 1
      put(4, top, 10, 1, PHONE)
      put(3, top + 1, 1, cup - top - 1, PHONE)
      put(14, top + 1, 1, cup - top - 1, PHONE)
      put(2, cup, 2, 3, PHONE_CUP)
      put(14, cup, 2, 3, PHONE_CUP)
      put(2, cup + 1, 1, 1, PHONE_LIGHT)
      put(15, cup + 1, 1, 1, PHONE_LIGHT)
      break
    }
  }
}

/** (x, ground) 가 발 가운데. p = 한 칸 크기(px) */
export type PixelKind = 'clawd' | 'mushroom'

export function drawClawd(c: CanvasRenderingContext2D, x: number, ground: number, p: number, pose: ClawdPose, face: 1 | -1 = 1, variant: PixelKind = 'clawd') {
  const rows = pose.lie || pose.sit ? 8 : 10
  const sy = pose.sy ?? 1
  const sxRaw = pose.sx ?? 1
  // 빙글: 가로 크기가 0 을 지나면 뒤돌아선다
  const f = (sxRaw < 0 ? -face : face) as 1 | -1
  const sx = Math.max(0.08, Math.abs(sxRaw))
  const cx = x + (pose.dx ?? 0) * p
  const lean = pose.lean ?? 0
  for (const k of clawdCells(pose, f, variant)) {
    c.fillStyle = k.color
    const top = ground - (rows - k.r) * p * sy
    const y0 = Math.round(top)
    const y1 = Math.round(top + k.h * p * sy)
    const shear = (lean * (rows - (k.r + k.h / 2))) / rows
    const x0 = Math.round(cx + (k.c - 9 + shear) * p * sx)
    const x1 = Math.round(cx + (k.c + k.w - 9 + shear) * p * sx)
    c.fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0))
  }
}

/* ---------- 몸짓 ---------- */

export type ClawdMove =
  | 'jump' | 'cheer' | 'dance' | 'spin' | 'love' | 'wave' | 'nod' | 'look' | 'think' | 'type'
  | 'stretch' | 'jelly' | 'tapdance' | 'surprise' | 'shiver' | 'umbrella' | 'lean' | 'sweat' | 'sit' | 'sing'

/** 몸짓 길이(초) */
export const CLAWD_MOVES: Record<ClawdMove, number> = {
  jump: 1.4, cheer: 1.6, dance: 2.4, spin: 1.0, love: 1.8, wave: 1.6, nod: 1.4, look: 2.2, think: 2.4, type: 2.0,
  stretch: 1.6, jelly: 1.2, tapdance: 1.6, surprise: 1.2, shiver: 1.6, umbrella: 2.8, lean: 2.0, sweat: 1.6, sit: 3.2, sing: 2.4,
}

/** 상황별 몸짓 묶음 (키위 KiwiPool 과 같은 이름) */
export const CLAWD_POOLS: Record<string, ClawdMove[]> = {
  doze: ['sit', 'nod', 'look', 'stretch'],
  gladhop: ['jump', 'cheer', 'dance', 'spin', 'love', 'jelly', 'wave'],
  any: ['look', 'think', 'type', 'stretch', 'jelly', 'tapdance', 'wave', 'nod', 'sit', 'spin', 'dance', 'sing'],
  oops: ['surprise', 'sweat', 'shiver', 'look', 'nod'],
  study: ['type', 'think', 'look', 'nod'],
  listen: ['sing', 'dance', 'nod', 'tapdance', 'jelly'],
  rain: ['umbrella', 'umbrella', 'shiver', 'sweat'],
  snow: ['shiver', 'jump', 'look', 'tapdance'],
  wind: ['lean', 'lean', 'shiver', 'look'],
  hello: ['wave', 'love', 'cheer', 'jump'],
  tap: ['love', 'jump', 'spin', 'jelly', 'surprise', 'cheer', 'dance'],
  // 학습 중 친구: 맞힘 · 틀림 · 연속 정답
  cheer: ['jump', 'cheer', 'love', 'spin', 'jelly'],
  sorry: ['surprise', 'sweat', 'nod'],
  combo: ['dance', 'spin', 'cheer'],
}

/** 몸짓의 t초 째 모습과 뜬 높이(칸 크기 k 배) */
export function clawdMovePose(m: ClawdMove, t: number, seed = 0): { pose: ClawdPose; lift: number } {
  const T = CLAWD_MOVES[m]
  const u = Math.min(1, t / T)
  const tick = (hz: number) => Math.floor(t * hz) % 2 === 1
  const blink = (t + seed * 0.37) % 3.4 < 0.13
  switch (m) {
    case 'jump': {
      const h = Math.abs(Math.sin(t * Math.PI * 2.2))
      return { pose: { cheer: h > 0.3, eyes: h > 0.3 ? 'happy' : 'open', sy: h < 0.12 ? 0.92 : 1 }, lift: h * 0.28 }
    }
    case 'cheer':
      return { pose: { armF: tick(6) ? 2 : 1, armB: tick(6) ? 1 : 2, eyes: 'happy' }, lift: Math.abs(Math.sin(t * Math.PI * 3)) * 0.08 }
    case 'dance': {
      const s = Math.sin(t * Math.PI * 2)
      return {
        pose: { dx: s * 0.6, lean: s * 0.8, legs: tick(6) ? [1, 0, 1, 0] : [0, 1, 0, 1], armF: tick(3) ? 2 : 0, armB: tick(3) ? 0 : 2, eyes: 'happy' },
        lift: Math.abs(Math.sin(t * Math.PI * 4)) * 0.04,
      }
    }
    case 'spin':
      return { pose: { sx: Math.cos(u * Math.PI * 2), eyes: 'happy' }, lift: Math.sin(u * Math.PI) * 0.14 }
    case 'love':
      return { pose: { eyes: 'happy', extra: 'heart', extraT: u, sy: 1 + Math.sin(t * Math.PI * 4) * 0.025 }, lift: 0 }
    case 'wave':
      return { pose: { wave: tick(8) ? 2 : 1, blink }, lift: 0 }
    case 'nod': {
      const d = Math.abs(Math.sin(t * Math.PI * 2))
      return { pose: { sy: 1 - d * 0.1, blink: d > 0.6 }, lift: 0 }
    }
    case 'look':
      return { pose: { look: u < 0.35 ? -1 : u < 0.7 ? 1 : 0, blink }, lift: 0 }
    case 'think':
      return { pose: { look: 1, lookUp: true, extra: 'dots', extraT: u, armF: 1 }, lift: 0 }
    case 'type':
      return { pose: { armF: tick(10) ? -1 : 0, armB: tick(10) ? 0 : -1, look: 1, blink }, lift: 0 }
    case 'stretch': {
      const s = Math.sin(u * Math.PI)
      return { pose: { sy: 1 + s * 0.18, cheer: s > 0.4, blink: s > 0.5 }, lift: 0 }
    }
    case 'jelly': {
      const w = Math.sin(t * Math.PI * 6) * (1 - u) * 0.14
      return { pose: { sy: 1 + w, sx: 1 - w, eyes: 'happy' }, lift: 0 }
    }
    case 'tapdance': {
      const i = Math.floor(t * 10) % 4
      const legs: [number, number, number, number] = [0, 0, 0, 0]
      legs[i] = 1
      return { pose: { legs, eyes: 'happy', dx: Math.sin(t * Math.PI * 2) * 0.3 }, lift: 0 }
    }
    case 'surprise':
      return { pose: { eyes: 'wide', cheer: u < 0.5, extra: u < 0.8 ? 'bang' : undefined }, lift: u < 0.3 ? Math.sin((u / 0.3) * Math.PI) * 0.15 : 0 }
    case 'shiver':
      return { pose: { dx: tick(24) ? 0.15 : -0.15, blink: true, armF: -1, armB: -1 }, lift: 0 }
    case 'umbrella':
      return { pose: { armF: 2, extra: 'umbrella', blink, sy: 1 + Math.sin(t * Math.PI * 2) * 0.015 }, lift: 0 }
    case 'lean':
      return { pose: { lean: -(0.9 + Math.sin(t * Math.PI * 4) * 0.3), blink: true, armF: 1, armB: 1 }, lift: 0 }
    case 'sweat':
      return { pose: { blink: true, extra: 'sweat', extraT: u, sy: 0.96 }, lift: 0 }
    case 'sit':
      return { pose: { sit: true, blink, sy: 1 + Math.sin(t * 1.6) * 0.015 }, lift: 0 }
    case 'sing':
      return { pose: { eyes: tick(2) ? 'happy' : 'closed', extra: 'note', extraT: u, sy: 1 + Math.abs(Math.sin(t * Math.PI * 2)) * 0.04 }, lift: 0 }
  }
}

/** 고른 캐릭터를 바로 꺼내 쓰려고 기기에 적어 둔다 (설정은 비동기라 첫 화면이 깜빡이지 않게) */
export type Character = 'kiwi' | 'clawd' | 'mushroom' | 'both'
export const CHARACTER_NAME: Record<Exclude<Character, 'both'>, string> = { kiwi: '키위', clawd: 'Clawd', mushroom: '버섯이' }
export function cachedCharacter(): Character {
  try {
    const v = localStorage.getItem('duo-character')
    return v === 'clawd' || v === 'mushroom' || v === 'both' ? v : 'kiwi'
  } catch {
    return 'kiwi'
  }
}
export function cacheCharacter(c: Character | undefined) {
  try {
    localStorage.setItem('duo-character', c ?? 'kiwi')
  } catch {
    /* 저장이 막혀도 괜찮다 */
  }
}

/** 글 속 「키위」를 고른 캐릭터 이름으로 (Clawd 를 고르면 「Clawd 동네」·「Clawd가 춤춰요」) */
export function palText(s: string): string {
  const ch = cachedCharacter()
  if (ch === 'kiwi' || ch === 'both') return s
  const name = CHARACTER_NAME[ch]
  return s.replaceAll('키위랑', `${name}랑`).replaceAll('키위', name)
}
