/*
 * Clawd 모습 더하기 (12/12): 색과 무늬(skin) · 새 눈 · 새 옷 · 입체 옆면 색.
 * clawd.ts 가 이어 붙여 쓴다 (여기선 clawd.ts 의 타입만 빌린다 — 서로 물고 물리지 않게 값은 안 가져온다).
 */
import type { ClawdEyes } from './clawd'
import type { Put } from './motionKit'

/* ---------- 색 도우미 ---------- */

function rgb(color: string): [number, number, number, number] | null {
  if (color[0] === '#') {
    const h = color.length === 4 ? color.slice(1).replace(/./g, '$&$&') : color.slice(1)
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1]
  }
  const m = /rgba?\(([^)]+)\)/.exec(color)
  if (!m) return null
  const v = m[1].split(',').map(Number)
  return [v[0], v[1], v[2], v[3] ?? 1]
}
const hex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')
const out = (r: number, g: number, b: number, a: number) => (a < 1 ? `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})` : `#${hex(r)}${hex(g)}${hex(b)}`)

const shadeMemo = new Map<string, string>()
/** 그늘 색 (입체 옆면): k 배로 어둡게, 붉은 쪽으로 살짝 (그늘이 탁해지지 않게) */
export function shadeOf(color: string, k = 0.83): string {
  const key = `${color}|${k}`
  let v = shadeMemo.get(key)
  if (!v) {
    const c = rgb(color)
    v = c ? out(c[0] * (k + 0.02), c[1] * (k - 0.02), c[2] * (k - 0.01), c[3]) : color
    shadeMemo.set(key, v)
  }
  return v
}
/** 밝힌 색 (들숨 윗줄): 흰색을 k 만큼 섞는다 */
export function tintOf(color: string, k = 0.14): string {
  const key = `${color}^${k}`
  let v = shadeMemo.get(key)
  if (!v) {
    const c = rgb(color)
    v = c ? out(c[0] + (255 - c[0]) * k, c[1] + (255 - c[1]) * k, c[2] + (255 - c[2]) * k, c[3]) : color
    shadeMemo.set(key, v)
  }
  return v
}

/* ---------- 색과 무늬 ---------- */

export type ClawdSkin =
  | 'classic' | 'peach' | 'mint' | 'sky' | 'lemon' | 'lavender' | 'cream' | 'ink' | 'choco'
  | 'gold' | 'rainbow' | 'sailor' | 'dots' | 'cow' | 'melon' | 'tiger' | 'night' | 'ice' | 'ghost'
export const CLAWD_SKIN_NAME: Record<ClawdSkin, string> = {
  classic: '기본 주황',
  peach: '딸기 우유',
  mint: '민트',
  sky: '하늘',
  lemon: '레몬',
  lavender: '라벤더',
  cream: '크림',
  ink: '먹물',
  choco: '초코',
  gold: '황금',
  rainbow: '무지개',
  sailor: '줄무늬 티',
  dots: '물방울',
  cow: '젖소',
  melon: '수박',
  tiger: '호랑이',
  night: '밤하늘',
  ice: '얼음',
  ghost: '유령',
}
/** base = 바탕(팔다리도) · eye = 눈 색 · at(칸, 줄, 초) = 무늬 (없으면 바탕). 몸은 3~14칸 × 0~7줄, c < 0 은 팔다리 */
type Skin = { base: string; eye?: string; at?: (c: number, r: number, t: number) => string | undefined }
const cells = (list: [number, number][]) => new Set(list.map(([c, r]) => c * 100 + r))
const RAINBOW = ['#FF6B6B', '#FF9E57', '#FFD25C', '#8FD86B', '#5CC8D8', '#6F9BEB', '#9B7BE8', '#D77BD0']
const DOTS = cells([[4, 0], [9, 0], [13, 1], [7, 5], [11, 6], [4, 6], [14, 5], [9, 7]])
const COW = cells([[3, 0], [4, 0], [5, 0], [3, 1], [4, 1], [9, 5], [10, 5], [11, 5], [9, 6], [10, 6], [10, 7], [13, 0], [14, 0], [14, 5], [14, 6], [6, 7], [7, 7]])
const SEEDS = cells([[8, 1], [10, 4], [7, 4], [13, 5], [4, 5], [14, 1]])
const TIGER = cells([[3, 1], [4, 1], [3, 5], [4, 5], [13, 1], [14, 1], [13, 5], [14, 5], [8, 0], [9, 0], [8, 1]])
const NIGHT: [number, number][] = [[4, 0], [9, 1], [13, 0], [7, 5], [11, 6], [14, 4], [4, 6]]
export const CLAWD_SKINS: Record<ClawdSkin, Skin> = {
  classic: { base: '#D77757' },
  peach: { base: '#F2A0A8' },
  mint: { base: '#7FCFB0' },
  sky: { base: '#8CBDF2' },
  lemon: { base: '#F2D25C' },
  lavender: { base: '#B49AE8' },
  cream: { base: '#F4EBD8' },
  ink: { base: '#3A3F4B', eye: '#FFF8EA' },
  choco: { base: '#8A5A3B', eye: '#FFF1C9' },
  // 황금: 빛 띠가 비스듬히 훑고 지나간다 (2초에 한 번)
  gold: {
    base: '#F0B940',
    at: (c, r, t) => {
      if (c < 0) return undefined
      const k = (((c + r - Math.floor(t * 12)) % 24) + 24) % 24
      return k === 0 ? '#FFF6C9' : k === 1 ? '#FFE27A' : r === 7 ? '#D99A2B' : undefined
    },
  },
  rainbow: { base: RAINBOW[7], at: (_c, r) => RAINBOW[Math.max(0, Math.min(7, r))] },
  // 줄무늬 티: 몸 아래쪽 세 줄
  sailor: { base: '#D77757', at: (c, r) => (c < 0 ? undefined : r === 5 || r === 7 ? '#FFF3E0' : r === 6 ? '#4C5FB8' : undefined) },
  dots: { base: '#D77757', at: (c, r) => (DOTS.has(c * 100 + r) ? '#F6B399' : undefined) },
  cow: { base: '#FFF8EA', at: (c, r) => (COW.has(c * 100 + r) ? '#3a3f4b' : undefined) },
  // 수박: 빨간 속살에 씨, 아래 두 줄은 흰 속껍질과 초록 껍질 (팔다리는 초록)
  melon: { base: '#5DBB63', at: (c, r) => (c < 0 ? undefined : r === 7 ? undefined : r === 6 ? '#F4EBD8' : SEEDS.has(c * 100 + r) ? '#3a2420' : '#F0606A') },
  tiger: { base: '#F0A040', at: (c, r) => (TIGER.has(c * 100 + r) ? '#5a3a22' : undefined) },
  // 밤하늘: 별이 돌아가며 깜빡
  night: {
    base: '#2E3566',
    eye: '#FFF1C9',
    at: (c, r, t) => {
      const i = NIGHT.findIndex(([x, y]) => x === c && y === r)
      return i >= 0 && (Math.floor(t * 2) + i) % 3 !== 0 ? '#FFD66B' : undefined
    },
  },
  ice: { base: '#BFE6FF', at: (c, r) => (c < 0 ? undefined : r < 3 && (c - r === 4 || c - r === 5) ? '#EEF9FF' : r === 7 ? '#9DCFF0' : undefined) },
  ghost: { base: 'rgba(240,244,255,0.78)' },
}

/* ---------- 새 눈 ---------- */

const WHITE = '#fff8ea'
const HEART_EYE = '#D9264B'
export function isFancyEye(e: ClawdEyes): e is 'wink' | 'heart' | 'star' | 'dizzy' | 'sleepy' {
  return e === 'wink' || e === 'heart' || e === 'star' || e === 'dizzy' || e === 'sleepy'
}
/**
 * 눈 하나. (c, r0) = 평소 세로 막대 눈의 윗칸, front = 보는 쪽 눈 (윙크는 이쪽만 감는다)
 *   윙크 = 앞 눈만 ^ · 하트 = 3×3 하트 · 반짝 = 십자에 흰 가운데 · 뱅글 = X · 졸림 = 아래 한 칸만
 */
export function fancyEye(put: Put, eyes: ClawdEyes, c: number, r0: number, front: boolean, E: string) {
  const dot = (dc: number, dr: number, color = E) => put(c + dc, r0 + dr, 1, 1, color, 1)
  switch (eyes) {
    case 'wink':
      if (!front) return put(c, r0, 1, 2, E, 1)
      dot(-1, 1)
      dot(0, 0)
      dot(1, 1)
      break
    case 'heart':
      for (const [dc, dr] of [[-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1], [0, 2]]) dot(dc, dr, HEART_EYE)
      break
    case 'star':
      for (const [dc, dr] of [[0, 0], [-1, 1], [1, 1], [0, 2]]) dot(dc, dr)
      dot(0, 1, WHITE)
      break
    case 'dizzy':
      for (const [dc, dr] of [[-1, 0], [1, 0], [0, 1], [-1, 2], [1, 2]]) dot(dc, dr)
      break
    case 'sleepy':
      dot(0, 1)
      break
  }
}

/* ---------- 새 옷 ---------- */

export type ClawdOutfit2 =
  | 'shades' | 'chef' | 'party' | 'wizard' | 'straw' | 'cat' | 'bunny' | 'halo' | 'flowers' | 'headband' | 'tie'
  | 'bowtie' | 'cape' | 'earmuff' | 'cap' | 'pirate' | 'astro' | 'detective' | 'backpack' | 'sleepmask' | 'leaf'
export const CLAWD_OUTFIT_NAME2: Record<ClawdOutfit2, string> = {
  shades: '선글라스',
  chef: '요리사 모자',
  party: '고깔모자',
  wizard: '마법사 모자',
  straw: '밀짚모자',
  cat: '고양이 귀',
  bunny: '토끼 귀',
  halo: '천사 고리',
  flowers: '꽃 화관',
  headband: '합격 머리띠',
  tie: '넥타이',
  bowtie: '나비넥타이',
  cape: '망토',
  earmuff: '귀마개',
  cap: '야구 모자',
  pirate: '해적 두건',
  astro: '우주 헬멧',
  detective: '탐정 모자',
  backpack: '책가방',
  sleepmask: '수면 안대',
  leaf: '머리 위 낙엽',
}

const DARK = '#1b1310'
const RED = '#E2504C'
const RED_D = '#B83C39'
const PINK = '#FF8FB1'
const YELLOW = '#FFD66B'
const GOLD = '#F0B25A'
const CREAM = '#FFF8EA'
const GLINT = '#8C9EFF'

/**
 * 12/12 새 옷. 그렸으면 true (아니면 clawd.ts 의 옛 옷이 그린다).
 * 몸은 3~14칸 × 0~7줄, 눈은 5·12칸 2~3줄. 얼굴에 붙는 것은 z = 1(옆면 없음), 등 뒤에 놓는 것은 z = -2
 */
export function outfits2(o: string, put: Put, B: string, _t: number): boolean {
  switch (o as ClawdOutfit2) {
    case 'shades':
      put(4, 2, 3, 2, DARK, 1)
      put(11, 2, 3, 2, DARK, 1)
      put(7, 2, 4, 1, DARK, 1)
      put(4, 2, 1, 1, GLINT, 1)
      put(11, 2, 1, 1, GLINT, 1)
      return true
    case 'chef':
      put(4, -4, 10, 3, CREAM)
      put(5, -5, 3, 1, CREAM)
      put(9, -5, 4, 1, CREAM)
      put(8, -4, 1, 2, '#E9E2D0', 1)
      put(5, -1, 8, 1, '#E3DCCB')
      return true
    case 'party':
      put(6, -1, 6, 1, PINK)
      put(7, -2, 4, 1, '#8CC4F2')
      put(7, -3, 4, 1, PINK)
      put(8, -4, 2, 1, '#8CC4F2')
      put(8, -5, 2, 1, PINK)
      put(8, -7, 2, 2, YELLOW)
      return true
    case 'wizard':
      put(2, -1, 14, 1, '#43378C')
      put(5, -2, 8, 1, GOLD)
      put(6, -3, 6, 1, '#5B4BB5')
      put(7, -4, 5, 1, '#5B4BB5')
      put(8, -5, 4, 1, '#5B4BB5')
      put(10, -6, 3, 1, '#5B4BB5')
      put(12, -7, 2, 1, '#5B4BB5')
      put(8, -4, 1, 1, YELLOW, 1)
      put(10, -5, 1, 1, YELLOW, 1)
      return true
    case 'straw':
      put(1, -1, 16, 1, '#D9B45F')
      put(5, -3, 8, 1, '#F2D98C')
      put(5, -2, 8, 1, RED)
      return true
    case 'cat':
      // 세모 귀 (몸 색) + 분홍 속귀
      put(3, -1, 3, 1, B)
      put(3, -2, 2, 1, B)
      put(3, -3, 1, 1, B)
      put(12, -1, 3, 1, B)
      put(13, -2, 2, 1, B)
      put(14, -3, 1, 1, B)
      put(4, -1, 1, 1, PINK, 1)
      put(13, -1, 1, 1, PINK, 1)
      return true
    case 'bunny':
      put(4, -6, 3, 6, B)
      put(11, -6, 3, 6, B)
      put(5, -5, 1, 4, PINK, 1)
      put(12, -5, 1, 4, PINK, 1)
      return true
    case 'halo':
      put(7, -4, 4, 1, '#FFE27A')
      put(6, -3, 1, 1, '#FFE27A')
      put(11, -3, 1, 1, '#FFE27A')
      put(7, -2, 4, 1, '#F6C445')
      return true
    case 'flowers':
      put(3, -1, 12, 1, '#62BF68')
      ;[PINK, CREAM, '#C9B8FF', '#FFB35C'].forEach((col, i) => {
        put(3 + i * 3, -2, 2, 2, col)
        put(3 + i * 3, -1, 1, 1, YELLOW, 1)
      })
      return true
    case 'headband':
      put(3, 0, 12, 1, CREAM, 1)
      put(8, 0, 2, 1, RED, 1)
      put(1, 0, 2, 1, CREAM, -2)
      put(0, 1, 2, 1, CREAM, -2)
      return true
    case 'tie':
      put(6, 4, 2, 1, CREAM, 1)
      put(10, 4, 2, 1, CREAM, 1)
      put(8, 4, 2, 1, RED_D, 1)
      put(8, 5, 2, 3, RED, 1)
      return true
    case 'bowtie':
      put(6, 5, 2, 2, RED, 1)
      put(10, 5, 2, 2, RED, 1)
      put(8, 5, 2, 2, RED_D, 1)
      return true
    case 'cape':
      // 등 뒤로 흘러내리는 망토 (뒤에 놓는다) + 목 앞 금 단추
      put(2, 1, 1, 8, '#D9363E', -2)
      put(1, 3, 1, 6, '#D9363E', -2)
      put(0, 6, 1, 3, '#B32A32', -2)
      put(3, 0, 3, 1, '#D9363E', 1)
      put(5, 1, 1, 1, GOLD, 1)
      return true
    case 'earmuff':
      put(4, -1, 10, 1, '#C9C3B8')
      put(2, 1, 2, 3, PINK, 1)
      put(14, 1, 2, 3, PINK, 1)
      return true
    case 'cap':
      put(4, -2, 9, 1, '#4C7FD9')
      put(3, -1, 12, 1, '#4C7FD9')
      put(15, -1, 3, 1, '#365FAE')
      put(8, -3, 2, 1, '#365FAE')
      put(11, -2, 1, 1, CREAM, 1)
      return true
    case 'pirate':
      put(3, -1, 12, 1, RED)
      put(4, -2, 10, 1, RED)
      put(6, -1, 1, 1, CREAM, 1)
      put(10, -2, 1, 1, CREAM, 1)
      put(12, -1, 1, 1, CREAM, 1)
      put(1, -1, 2, 1, RED, -2)
      put(1, 0, 1, 2, RED_D, -2)
      // 앞 눈에 안대
      put(11, 2, 3, 2, DARK, 1)
      put(10, 1, 1, 1, DARK, 1)
      put(14, 1, 1, 1, DARK, 1)
      return true
    case 'astro':
      // 유리 헬멧: 테두리 + 비치는 유리 + 안테나
      put(2, -1, 14, 1, '#E9EEF5')
      put(2, 0, 1, 5, '#E9EEF5', 1)
      put(15, 0, 1, 4, '#E9EEF5', 1)
      put(3, 0, 12, 5, 'rgba(150,210,255,0.26)', 1)
      put(2, 5, 14, 1, '#C9D2DE', 1)
      put(4, 1, 2, 1, '#FFFFFF', 1)
      put(4, 2, 1, 1, '#FFFFFF', 1)
      put(12, -3, 1, 2, '#C9C3B8')
      put(12, -4, 1, 1, RED)
      return true
    case 'detective':
      put(4, -2, 10, 1, '#B08A5E')
      put(3, -1, 12, 1, '#B08A5E')
      put(15, -1, 2, 1, '#7A5A3A')
      put(1, -1, 2, 1, '#7A5A3A', -2)
      put(8, -3, 2, 1, '#7A5A3A')
      for (const [c, r] of [[6, -2], [10, -2], [5, -1], [9, -1], [13, -1]]) put(c, r, 1, 1, '#7A5A3A', 1)
      return true
    case 'backpack':
      put(0, 2, 3, 5, '#4C5FB8', -2)
      put(0, 3, 3, 1, '#7F93D6', -2)
      put(1, 5, 1, 1, '#F6C445', -2)
      return true
    case 'sleepmask':
      put(3, 2, 12, 2, '#5a67d8', 1)
      put(4, 3, 3, 1, '#2b2f6e', 1)
      put(11, 3, 3, 1, '#2b2f6e', 1)
      return true
    case 'leaf':
      put(7, -1, 1, 1, '#8A5A3B')
      put(8, -1, 3, 1, '#E8913A')
      put(9, -2, 2, 1, '#F6C25B')
      put(11, -2, 1, 1, '#C9642E')
      return true
    default:
      return false
  }
}
