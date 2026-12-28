/*
 * Clawd (Claude Code 첫 화면의 주황 캐릭터)를 픽셀로 그린다. 그림 파일 없이 칸만 칠한다.
 * 터미널 로고 「 ▐▛███▜▌ / ▝▜█████▛▘ / ▘▘ ▝▝ 」의 4분할 블록을 칸으로 옮긴 것:
 *   18×10 칸 — 몸 12×8(가운데), 양옆 팔 2×2, 세로 눈 1×2(몸에 뚫린 구멍), 다리 넷 1×2
 * 몸짓(CLAWD_MOVES)도 코드로: 칸을 옮기고 늘이고, 눈 모양·팔·소품(하트·생각 점·우산…)을 바꾼다.
 * 앱(KiwiStage)과 위젯 그림(scripts/widget-kiwi-frames.py)이 같은 모양을 쓴다.
 * 12/22: 꽃게와 새 친구 여섯은 clawdFriends.ts, 계절 몸짓은 clawdSeason.ts 에
 * 12/25: 마음이 보이는 몸짓(맞힘, 틀림, 연속 정답, 오랜만, 목표 채움, 기다림)은 clawdFeel.ts 에
 * 12/12: 입체 모습(depth) · 색과 무늬(skin) · 새 옷 · 새 눈 · 새 몸짓은 clawdLooks.ts · clawdMoves.ts 에 (여기선 이어 붙이기만)
 */
import { CLAWD_OUTFIT_NAME2, CLAWD_SKINS, fancyEye, isFancyEye, outfits2, shadeOf, tintOf, type ClawdOutfit2, type ClawdSkin } from './clawdLooks'
import { eyesAt } from '../charkit/body'
import { FRIEND_BODY, FRIEND_KINDS, FRIEND_NAME, FRIEND_SPOTS, NO_LEGS, crabBody, type FriendKind } from './clawdFriends'
import { CLAWD_MOVES2, CLAWD_MOVE_NAME2, extras2, movePose2, type ClawdExtra2, type ClawdMove2 } from './clawdMoves'
import { RICH, RICH_SEC, drawRich } from './clawdRich'
import { drawAuto, fineLayer } from '../charkit/fine'
import { CLAWD_MOVES3, CLAWD_MOVE_NAME3, extras3, isSeasonMove, movePose3, type ClawdExtra3, type ClawdMove3 } from './clawdSeason'
import { CLAWD_MOVES4, CLAWD_MOVE_NAME4, extras4, isFeelMove, movePose4, type ClawdExtra4, type ClawdMove4 } from './clawdFeel'
import { dustPuff, type Anchors, type Put } from './motionKit'
export type { Put }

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
// 12/11 귀여운 몸짓 (ClaudeDesk docs/clawd-motion-lab/moves-1211.js 에서 옮김)
const BLUSH = '#FF8FA3'
const YELLOW = '#FFD66B'
const COOKIE = '#D9A066'
const CHOCO = '#6B4A3A'
const LEAF = '#7FC96B'
const ORANGE = '#FFB35C'
/** 눈물: ClaudeDesk 는 파랑 금지라 크림색, Duo 는 하늘색 */
const TEAR = '#9FD0FF'

/** 12/12: 윙크 · 하트 눈 · 반짝 눈 · 뱅글(X) 눈 · 졸린 눈 */
export type ClawdEyes = 'open' | 'closed' | 'happy' | 'wide' | 'wink' | 'heart' | 'star' | 'dizzy' | 'sleepy'
export type ClawdExtra =
  | 'heart' | 'dots' | 'umbrella' | 'sweat' | 'bang' | 'note' | 'headphones' | 'book' | 'zzz' | 'card' | 'can' | 'balloon' | 'puff' | 'drops' | 'yawn'
  // 12/11: 물음표 · 반짝 별 · 꽃가루 · 눈물 · 전구 · 쿠키
  | 'question' | 'stars' | 'confetti' | 'tears' | 'bulb' | 'cookie'
  // 12/12 (clawdMoves.ts) · 12/22 계절 (clawdSeason.ts)
  | ClawdExtra2
  | ClawdExtra3
  // 12/25 마음이 보이는 몸짓 (clawdFeel.ts)
  | ClawdExtra4
/** 머리·몸 꾸미기 (12/8 시안): 학사모·안경·목도리·산타 모자·비니·새싹·리본·왕관 */
export type ClawdOutfit = 'grad' | 'glasses' | 'scarf' | 'santa' | 'beanie' | 'sprout' | 'bow' | 'crown' | ClawdOutfit2
export const CLAWD_OUTFIT_NAME: Record<ClawdOutfit, string> = {
  grad: '학사모',
  glasses: '동그란 안경',
  scarf: '목도리',
  santa: '산타 모자',
  beanie: '방울 비니',
  sprout: '머리 새싹',
  bow: '리본',
  crown: '왕관',
  ...CLAWD_OUTFIT_NAME2,
}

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
  /** 몸 전체를 옆으로 (칸, 춤·덜덜). 화면 기준이라 보는 쪽과 상관없다 */
  dx?: number
  /** 보는 쪽으로 나아간 칸 수 (12/25, 달려오기·결승 테이프). 왼쪽을 보면 왼쪽으로 간다 */
  fwd?: number
  /** 촘촘한 층이 적어 주는 것 (charkit/fine.ts): 오르내리는 빠르기 · 떠 있나 · 착지와 도약의 진행 0~1 · 앞뒤 빠르기 */
  auto?: { vy: number; air: boolean; land?: number; off?: number; vx: number }
  /** 위쪽일수록 옆으로 기울이기 (칸, 바람·춤) */
  lean?: number
  /** 앞으로 숙이기 (칸, 꾸벅 인사·훌쩍) — lean 과 달리 보는 쪽 기준. 옷 'bow'(리본)와 헷갈리지 않게 bend */
  bend?: number
  /** 볼터치 (부끄부끄·쿠키 다 먹고) */
  blush?: boolean
  extra?: ClawdExtra
  /** 꾸미기 (Clawd 만) */
  outfit?: ClawdOutfit
  /** 소품 움직임 0~1 */
  extraT?: number
  /** 지금 하는 몸짓과 진행(0~1): 자벌레처럼 몸짓마다 따로 그리는 친구가 쓴다 */
  move?: ClawdMove
  u?: number
  /** 걷기·숨 시간 (자벌레 몸마디 물결) */
  phase?: number
  /* ---------- 12/12 ---------- */
  /** 입체 모습: 뒤쪽으로 옆면이 보이는 칸 수 (0 = 평면, 2 = 3/4 보기) */
  depth?: number
  /** 몸 색과 무늬 (Clawd 만) · skinT = 반짝이는 무늬의 시간(초) */
  skin?: ClawdSkin
  skinT?: number
  /** 재주넘기: 시계 방향으로 90° 몇 번 (칸이 어긋나지 않게 직각으로만 돈다) */
  rot?: number
  /** 땅속으로 쏙: 아래로 내려가 가려진 줄 수 (까꿍) */
  sink?: number
  /** 모자가 몸보다 한 박자 늦게 따라온다 (줄 · 칸). 떨어질 땐 clawdMovePose 가 저절로 넣는다 */
  hatDy?: number
  hatDx?: number
  /** 착지 먼지 0~1 (세 장면: 발 옆 → 퍼짐 → 흩어짐) */
  dust?: number
  /** 숨: 몸은 그대로 두고 윗줄 색만 밝혀 들숨을 보인다 (칸을 못 옮기는 작은 움직임은 색으로) */
  breath?: boolean
  /** 소품 둘째 값 (줄 높이 · 켜짐 등, 소품마다 뜻이 다름) */
  extraA?: number
  /** 눈싸움 상대까지의 칸 수 (무대가 짝을 지어 줄 때만) */
  gap?: number
  /** 풍부한 몸짓 (12/23, clawdRich.ts): 있으면 drawClawd 가 장면을 통째로 그쪽에 맡긴다 */
  rich?: { m: ClawdMove; t: number; seed: number }
  /** 몸이 뜬 높이(칸): 바닥에 놓인 계절 소품이 몸을 따라 뜨지 않게 (12/22) */
  up?: number
}

/**
 * z = 그리는 층: -2 뒤에 놓는 물건(망토·가방) · -1 먼 쪽 팔 · 0 몸(입체일 때 옆면이 생김) · 1 얼굴·소품(옆면 없음)
 * sr = 기울일 때 기준 줄 (무늬로 잘게 나눈 몸이 한 덩어리처럼 기울게)
 */
type Cell = { c: number; r: number; w: number; h: number; color: string; z?: number; sr?: number }

/** 칸 목록. face = 1 이면 오른쪽(앞)을 본다 */
export function clawdCells(pose: ClawdPose, face: 1 | -1 = 1, variant: PixelKind = 'clawd'): Cell[] {
  const out: Cell[] = []
  const flip = (c: number, w: number) => (face === 1 ? c : 17 - c - (w - 1))
  const put: Put = (c, r, w, h, color, z, sr) => {
    const k: Cell = { c: flip(c, w), r, w, h, color }
    if (z) k.z = z
    if (sr !== undefined) k.sr = sr
    out.push(k)
  }
  /** 얼굴·소품은 옆면 없이 (입체일 때) */
  const flat: Put = (c, r, w, h, color, z) => put(c, r, w, h, color, z ?? 1)
  if (variant === 'mushroom') mushroomBody(pose, put)
  else if (variant === 'hermit') crabBody(pose, put)
  else if (variant === 'bookworm') bookwormBody(pose, put)
  else if (variant === 'cactus') cactusBody(pose, put)
  else if (variant === 'worm') wormBody(pose, put)
  else if (variant === 'clawd') clawdBody(pose, put)
  else FRIEND_BODY[variant](pose, put)
  if (pose.blush) {
    // 볼터치: 눈 바깥 아래 (Clawd 는 두 칸, 친구는 한 칸)
    const [lc, rc, row, w] = SPOTS[variant].blush
    const ex = variant === 'clawd' && pose.depth ? 1 : 0
    flat(lc + ex, row, w, 1, BLUSH)
    flat(rc + ex, row, w, 1, BLUSH)
  }
  if (variant === 'clawd' && pose.outfit) {
    // 모자(머리 위로 솟은 칸)는 한 박자 늦게 따라올 수 있다. 안경은 얼굴에 붙으니 옆면 없이
    const dy = Math.round(pose.hatDy ?? 0)
    const dx = Math.round(pose.hatDx ?? 0)
    const base = pose.outfit === 'glasses' ? flat : put
    const worn: Put = dy || dx ? (c, r, w, h, color, z) => (r + h <= 0 ? base(c + dx, r - dy, w, h, color, z) : base(c, r, w, h, color, z)) : base
    const skin = pose.skin && pose.skin !== 'classic' ? CLAWD_SKINS[pose.skin] : undefined
    if (!outfits2(pose.outfit, worn, skin?.base ?? CLAWD_BODY, pose.skinT ?? 0)) outfits(pose.outfit, worn)
  }
  if (pose.dust !== undefined) dustPuff(flat, pose.dust)
  if (!extras2(pose, flat, face, SPOTS[variant]) && !extras3(pose, flat, SPOTS[variant]) && !extras4(pose, flat, SPOTS[variant])) extras(pose, flat, variant, face)
  // 땅속으로 쏙: 통째로 내리고 땅 아래는 자른다
  // 몸짓은 Clawd 기준(5줄 내려가면 눈만 보임)으로 적혀 있다 → 친구는 제 눈높이에 맞춰 덜·더 내려간다
  const raw = pose.sink ?? 0
  const peekAt = 7 - SPOTS[variant].eye
  const sink = Math.round(raw <= 5 ? (raw * peekAt) / 5 : peekAt + ((raw - 5) / 5) * (10 - peekAt))
  if (sink > 0) {
    const floor = (pose.lie || pose.sit) && !NO_LEGS.has(variant) ? 8 : 10
    return out.flatMap((k) => (k.r + sink >= floor ? [] : [{ ...k, r: k.r + sink, h: Math.min(k.h, floor - k.r - sink) }]))
  }
  return out
}

/**
 * 친구마다 12/11 소품 자리 (칸): 친구들도 같은 몸짓을 하니 몸에 맞게 옮긴다
 *  blush = [왼 칸, 오른 칸, 줄, 너비] · tear = [왼 칸, 오른 칸, 줄] (감은 눈 바깥 끝 아래)
 *  hand = 쿠키를 Clawd 앞손 자리에서 옮길 [칸, 줄] · head = 머리 꼭대기가 Clawd 보다 아래인 줄 수 (물음표·전구)
 */
const SPOTS: Record<PixelKind, Anchors> = {
  clawd: { blush: [3, 13, 4, 2], tear: [4, 13, 4], hand: [0, 0], head: 0, eye: 2 },
  mushroom: { blush: [6, 11, 7, 1], tear: [6, 11, 7], hand: [-3, 4], head: 0, eye: 5 },
  bookworm: { blush: [6, 11, 3, 1], tear: [6, 10, 3], hand: [-3, 0], head: 0, eye: 1 },
  cactus: { blush: [6, 11, 3, 1], tear: [6, 10, 3], hand: [0, 0], head: 0, eye: 1 },
  worm: { blush: [12, 15, 8, 1], tear: [12, 15, 8], hand: [0, 4], head: 5, eye: 6 },
  // 12/22 꽃게 · 눈사람 · 펭귄 · 순록 · 병아리 · 문어 · 호박이
  ...FRIEND_SPOTS,
}

/**
 * 머리 위 소품(물음표·전구)이 모자와 닿지 않게: 후보 자리를 차례로 보고, 모자 칸과 한 칸 넘게 떨어질 때까지 올린다.
 * 안 올려도 되는 첫 후보를 쓰고, 다 올려야 하면 가장 덜 높아지는 후보를 쓴다. 돌려주는 값 = [칸 옮김, 줄 옮김]
 */
const hatCache = new Map<ClawdOutfit, Cell[]>()
function hatCells(o: ClawdOutfit): Cell[] {
  let cells = hatCache.get(o)
  if (!cells) {
    const acc: Cell[] = []
    const grab: Put = (c, r, w, h, color) => acc.push({ c, r, w, h, color })
    if (!outfits2(o, grab, CLAWD_BODY, 0)) outfits(o, grab)
    // 몸에 겹치는 옷(안경·목도리)은 빼고 머리 위로 솟은 칸만 본다
    cells = acc.filter((k) => k.r < 0)
    hatCache.set(o, cells)
  }
  return cells
}
/** 옷이 머리 위로 솟은 칸 수 (12/28: 홈의 말이 산타 모자, 마법사 모자에 겹쳤다) */
export const hatRows = (o: ClawdOutfit | undefined): number => (o ? Math.max(0, ...hatCells(o).map((k) => -k.r)) : 0)

function clearOfHat(outfit: ClawdOutfit | undefined, glyph: [number, number][], tries: [number, number][]): [number, number] {
  if (!outfit) return tries[0]
  const hat = hatCells(outfit)
  if (!hat.length) return tries[0]
  const near = (c: number, r: number) => hat.some((k) => c >= k.c - 1 && c <= k.c + k.w && r >= k.r - 1 && r <= k.r + k.h)
  let best: [number, number] = tries[0]
  let bestTop = -Infinity
  const top = Math.min(...glyph.map(([, r]) => r))
  for (const [dc, dr] of tries) {
    let up = 0
    while (up < 12 && glyph.some(([c, r]) => near(c + dc, r + dr - up))) up++
    if (up === 0) return [dc, dr]
    if (top + dr - up > bestTop) {
      bestTop = top + dr - up
      best = [dc, dr - up]
    }
  }
  return best
}

/** 물음표 4×6 (왼쪽 위 = 0,0) */
const QUESTION: [number, number][] = [[1, 0], [2, 0], [0, 1], [3, 1], [3, 2], [2, 3], [2, 5]]
/** 전구: 유리 · 꼭지 · 빛살 (번뜩일 때 깜빡) */
const BULB: [number, number][] = [[9, -9], [8, -8], [9, -8], [10, -8], [8, -7], [9, -7], [10, -7], [9, -6]]
const BULB_RAYS: [number, number][] = [[6, -8], [12, -8], [9, -11], [7, -10], [11, -10]]
const THINK_DOTS: [number, number][] = [[10, -2], [12, -2], [14, -2]]
/** 쿠키 12칸: 한 입마다 얼굴 쪽부터 사라지는 차례 (Clawd 앞손 기준) */
const COOKIE_BITES: [number, number][] = [[16, 2], [17, 1], [16, 3], [17, 2], [17, 4], [17, 3], [18, 1], [18, 2], [19, 2], [18, 3], [19, 3], [18, 4]]
/** 반짝 별 다섯 자리 (몸 둘레) */
const STAR_SPOTS: [number, number][] = [[-2, 0], [18, -3], [8, -5], [1, -6], [15, -8]]
const ease = (x: number) => x * x * (3 - 2 * x)

const GOLD = '#F0B25A'
const CAP_BLACK = '#2b2f38'
const SCARF = '#E2504C'
const SANTA = '#D9363E'
const KNIT = ['#8CB8F2', '#6F9BDB']
const SPROUT = ['#9BDB86', '#62BF68']
const BOW = ['#FF8FB1', '#E2678F']
const GLASS = '#FFF1C9'

/** 꾸미기: 몸(3~14칸, 0~7줄) 위·둘레에 칸을 더 칠한다 */
function outfits(l: ClawdOutfit, put: Put) {
  switch (l) {
    case 'grad':
      put(5, -1, 8, 1, '#3a3f4b')
      put(1, -2, 16, 1, CAP_BLACK)
      put(16, -1, 1, 2, GOLD)
      put(15, 1, 2, 1, GOLD)
      break
    case 'glasses':
      for (const c0 of [4, 11]) {
        put(c0, 1, 3, 1, GLASS)
        put(c0, 4, 3, 1, GLASS)
        put(c0, 2, 1, 2, GLASS)
        put(c0 + 2, 2, 1, 2, GLASS)
      }
      put(7, 2, 4, 1, GLASS)
      break
    case 'scarf':
      // 몸통 아래쪽을 한 바퀴 (몸보다 한 칸씩 넓게) + 앞으로 늘어진 끝자락 (흰 줄무늬는 이빨처럼 보여 뺌)
      put(2, 5, 14, 1, SCARF)
      put(2, 6, 14, 1, '#B83C39')
      put(12, 7, 2, 2, SCARF)
      put(12, 9, 1, 1, '#B83C39')
      put(13, 9, 1, 1, SCARF)
      break
    case 'santa':
      put(3, -1, 12, 1, WHITE)
      put(4, -2, 10, 1, SANTA)
      put(6, -3, 7, 1, SANTA)
      put(9, -4, 5, 1, SANTA)
      put(13, -5, 2, 1, SANTA)
      put(15, -6, 2, 2, WHITE)
      break
    case 'beanie':
      put(4, -1, 10, 1, KNIT[1])
      for (let c0 = 5; c0 < 14; c0 += 2) put(c0, -1, 1, 1, KNIT[0])
      put(5, -2, 8, 1, KNIT[0])
      put(6, -3, 6, 1, KNIT[0])
      put(8, -5, 2, 2, WHITE)
      break
    case 'sprout':
      put(9, -2, 1, 2, SPROUT[1])
      put(7, -3, 2, 1, SPROUT[0])
      put(8, -2, 1, 1, SPROUT[0])
      put(10, -4, 2, 1, SPROUT[0])
      put(10, -3, 1, 1, SPROUT[1])
      break
    case 'bow':
      put(11, -2, 2, 2, BOW[0])
      put(14, -2, 2, 2, BOW[0])
      put(13, -1, 1, 1, BOW[1])
      put(12, 0, 1, 1, BOW[1])
      put(14, 0, 1, 1, BOW[1])
      break
    case 'crown':
      put(5, -1, 8, 1, '#F6C445')
      put(5, -2, 1, 1, '#F6C445')
      put(8, -3, 2, 2, '#F6C445')
      put(12, -2, 1, 1, '#F6C445')
      put(6, -1, 1, 1, '#E2504C')
      put(11, -1, 1, 1, '#7c8cff')
      break
    default:
      // 12/12 새 옷은 clawdLooks.ts 의 outfits2 가 그린다
      break
  }
}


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
  if (isFancyEye(eyes)) {
    fancyEye(put, eyes, 7, 5, false, E)
    fancyEye(put, eyes, 10, 5, true, E)
  } else if (eyes === 'closed') {
    put(6, 6, 2, 1, E, 1)
    put(10, 6, 2, 1, E, 1)
  } else if (eyes === 'happy') {
    for (const [c0, r0] of [
      [6, 6],
      [7, 5],
      [8, 6],
      [9, 6],
      [10, 5],
      [11, 6],
    ])
      put(c0, r0, 1, 1, E, 1)
  } else if (eyes === 'wide') {
    put(7 + lx, 4, 1, 3, E, 1)
    put(10 + lx, 4, 1, 3, E, 1)
  } else {
    put(7 + lx, 5 + (pose.lookUp ? -1 : 0), 1, 2, E, 1)
    put(10 + lx, 5 + (pose.lookUp ? -1 : 0), 1, 2, E, 1)
  }
  // 다리 둘
  if (!pose.lie && !pose.sit) {
    const L = pose.legs ?? [0, 0, 0, 0]
    put(7, 8, 1, L[0] || L[2] ? 1 : 2, STEM_DARK)
    put(10, 8, 1, L[1] || L[3] ? 1 : 2, STEM_DARK)
  }
}

/**
 * 책벌레 (12/8): 펼친 단어장(왼쪽 쪽 영어 줄·오른쪽 쪽 뜻 줄)에서 고개를 내민 애벌레. 책이 다리로 걷는다
 */
const CARD = '#FFF3E0'
const CARD_LINE = '#7F93D6'
const WORM = '#7CCB6B'
const PAGE = '#F4EBD8'
const COVER = '#4C5FB8'
function bookwormBody(pose: ClawdPose, put: Put) {
  put(7, -1, 4, 1, WORM)
  put(6, 0, 6, 5, WORM)
  put(7, -2, 1, 1, WORM)
  put(10, -2, 1, 1, WORM)
  // 작은 팔 (손 흔들기·기쁨)
  const front = pose.armF ?? (pose.cheer ? 2 : (pose.wave ?? 0))
  const back = pose.armB ?? (pose.cheer ? 2 : 0)
  if (front > 0) put(12, 3 - front, 1, 1, WORM)
  if (back > 0) put(5, 3 - back, 1, 1, WORM)
  eyesAt(pose, put, 7, 1, 3)
  put(2, 5, 6, 2, PAGE)
  put(10, 5, 6, 2, PAGE)
  put(2, 7, 14, 1, COVER)
  put(8, 5, 2, 3, COVER)
  put(3, 5, 3, 1, CARD_LINE)
  put(12, 5, 3, 1, '#F2A98A')
  if (!pose.lie && !pose.sit) {
    const L = pose.legs ?? [0, 0, 0, 0]
    ;[4, 6, 11, 13].forEach((c, i) => put(c, 8, 1, L[i] ? 1 : 2, COVER))
  }
}

/**
 * 춤추는 선인장 (12/8): 화분 위 선인장, 머리에 꽃 한 칸. 화분 밑 작은 바퀴로 굴러 다닌다 (걸을 때 바퀴 가운데가 돈다)
 * 팔: 0 = 아래로, 1 = 쭉 폄, 2 = 위로. 춤(웨이브)은 팔을 번갈아 든다
 */
const CACTUS = '#5DBB63'
const CACTUS_POT = '#D9774A'
const WHEEL = '#3a3f4b'
const HUB = '#C9CED8'
function cactusBody(pose: ClawdPose, put: Put) {
  put(6, 0, 6, 7, CACTUS)
  put(8, -1, 2, 1, '#F28CB8')
  const arm = (left: boolean, h: number) => {
    const x = left ? 3 : 12
    const tip = left ? 3 : 14
    if (h >= 2) {
      put(x, 3, 3, 1, CACTUS)
      put(tip, 0, 1, 3, CACTUS)
    } else if (h === 1) put(left ? 2 : 12, 3, 4, 1, CACTUS)
    else {
      put(x, 3, 3, 1, CACTUS)
      put(tip, 4, 1, 2, CACTUS)
    }
  }
  // 선인장 팔은 세 꼴뿐이라 반 칸 값(촘촘한 층)은 가까운 꼴로
  arm(false, Math.max(0, Math.round(pose.armF ?? (pose.cheer ? 2 : (pose.wave ?? 0)))))
  arm(true, Math.max(0, Math.round(pose.armB ?? (pose.cheer ? 2 : 0))))
  eyesAt(pose, put, 7, 1, 3)
  put(5, 7, 8, 1, CACTUS_POT)
  put(6, 8, 6, 1, CACTUS_POT)
  // 바퀴: 다리가 번갈아 들리면(걷기) 가운데 칸이 옮겨 가며 굴러간다
  const L = pose.legs ?? [0, 0, 0, 0]
  const spin = L[0] || L[2] ? 1 : 0
  for (const wx of [6, 10]) {
    put(wx, 9, 2, 1, WHEEL)
    put(wx + spin, 9, 1, 1, HUB)
  }
}

/**
 * 자벌레 (12/8): 초록 몸마디 애벌레 (더듬이 없음), 네모난 머리에 Clawd 같은 세로 막대 눈 둘.
 * 움직일 땐 자벌레처럼 꼬리를 머리 쪽으로 끌어당기며 등을 활(Ω)처럼 휘었다가 다시 쭉 편다.
 * 공부(type)할 땐 단어 카드를 사과처럼 파먹고(한 입씩 줄고 부스러기), 생각(think·look)할 땐 책 더미 옆에서 고개를 들고 본다
 */
const WORM_A = '#8BD46F'
const WORM_B = '#6FBF57'
function wormBody(pose: ClawdPose, put: Put) {
  const u = pose.u ?? 0
  const eat = pose.move === 'type'
  const read = pose.move === 'think' || pose.move === 'look'
  const ox = eat || read ? -2 : 0
  const walking = !!pose.legs?.some((x) => x)
  const ph = pose.phase ?? 0
  const bob = eat ? Math.floor(u * 16) % 2 : 0
  // 머리 4×5, 눈은 Clawd 처럼 세로 막대 둘 — 작은 화면에서도 알아보게 (12/8)
  const hx = 12 + ox + bob
  const hy = read ? 3 : 5
  // 휜 정도 0~1: 걸을 땐 폈다 휘었다를 되풀이, 쉴 땐 살짝 숨 쉬듯
  const arch = pose.lie || pose.sit ? 0 : eat || read ? 0.15 : walking ? (Math.sin(ph * 0.9) + 1) / 2 : 0.12 + Math.sin(ph * 0.8) * 0.08
  // 몸: 세 칸 굵기 마디(두 칸씩 색을 번갈아). 꼬리가 머리 쪽으로 다가올수록 가운데가 활처럼 솟는다 (칸 사이는 이어 칠함)
  const tail = ox + Math.round(arch * 5)
  const span = Math.max(1, hx - tail)
  let prev = 9
  for (let x = tail; x < hx; x++) {
    const y = 9 - Math.round(arch * 4.5 * Math.sin((Math.PI * (x - tail)) / span))
    const top = Math.min(y, prev) - 2
    const bot = Math.max(y, prev)
    put(x, top, 1, bot - top + 1, Math.floor((x - tail) / 2) % 2 ? WORM_B : WORM_A)
    prev = y
  }
  put(hx, hy, 4, 5, WORM_A)
  if (read) put(hx - 1, hy + 3, 1, 3, WORM_A)
  // 눈이 얼굴 앞 끝에 있어 앞을 볼 땐 그대로 둔다 (한 칸 더 가면 얼굴 밖으로 나가 어두운 바탕에 묻힌다, 12/22)
  eyesAt({ ...pose, look: Math.min(0, read ? 0 : (pose.look ?? 0)) }, put, hx + 1, hy + 1, 2)
  if (eat) {
    // 단어 카드: 왼쪽부터 한 입씩 줄어든다 + 부스러기
    const bites = Math.min(6, Math.floor(u * 7))
    for (let r = 4; r <= 9; r++)
      for (let c = 15; c <= 17; c++) {
        const k = (r - 4) % 3
        if (c === 15 && k + (r > 6 ? 3 : 0) < bites) continue
        if (c === 16 && bites >= 5 && r >= 5 && r <= 7) continue
        put(c, r, 1, 1, r === 6 && c > 15 ? CARD_LINE : CARD)
      }
    if (bob) put(14, 10 - (Math.floor(u * 9) % 3), 1, 1, CARD)
  } else if (read) {
    // 책 더미 셋 (맨 위 책은 펼쳐 둠)
    put(13, 8, 5, 2, COVER)
    put(14, 7, 4, 1, '#E2554F')
    put(13, 6, 4, 1, '#F2C14E')
    put(13, 5, 2, 1, PAGE)
    put(15, 5, 2, 1, PAGE)
  }
}

function clawdBody(pose: ClawdPose, put: Put) {
  const skin = pose.skin && pose.skin !== 'classic' ? CLAWD_SKINS[pose.skin] : undefined
  const B = skin?.base ?? CLAWD_BODY
  const t = pose.skinT ?? 0
  const d3 = (pose.depth ?? 0) > 0
  /** 칸 색: 무늬가 있으면 무늬, 없으면 바탕 (c < 0 = 팔다리) */
  const col = (c: number, r: number) => skin?.at?.(c, r, t) ?? B
  // 몸: 무늬가 있으면 줄마다 같은 색끼리 이어 칠한다 (기울일 땐 한 덩어리처럼, sr = 4)
  if (skin?.at) {
    for (let r = 0; r < 8; r++) {
      let c0 = 3
      for (let c = 4; c <= 15; c++) {
        if (c < 15 && col(c, r) === col(c0, r)) continue
        put(c0, r, c - c0, 1, col(c0, r), 0, 4)
        c0 = c
      }
    }
  } else put(3, 0, 12, 8, B)
  // 숨: 들숨엔 윗줄이 한 톤 밝아진다 (칸은 그대로)
  if (pose.breath) put(3, 0, 12, 1, tintOf(col(8, 0)), 1, 4)
  // 팔 (앞팔 = 15·16칸). 입체일 땐 뒤팔이 몸 뒤로 간다 (z = -1)
  const front = pose.armF ?? (pose.cheer ? 2 : (pose.wave ?? 0))
  const back = pose.armB ?? (pose.cheer ? 2 : 0)
  const arm = (c: number, top: number, z?: number) => {
    if (!skin?.at) return put(c, top, 2, 2, B, z)
    for (let i = 0; i < 2; i++) put(c, top + i, 2, 1, col(-1, top + i), z, top + 1)
  }
  arm(15, 4 - front)
  arm(1, 4 - back, -1)
  // 눈 (입체일 땐 보는 쪽으로 한 칸: 앞 눈이 얼굴 끝에 가까워진다)
  const E = skin?.eye ?? CLAWD_EYE
  const eyes: ClawdEyes = pose.lie || pose.blink ? 'closed' : (pose.eyes ?? 'open')
  const ex = d3 ? 1 : 0
  const lx = Math.round(pose.look ?? 0) + ex
  const up = pose.lookUp ? -1 : 0
  if (isFancyEye(eyes)) {
    fancyEye(put, eyes, 5 + ex, 2, false, E)
    fancyEye(put, eyes, 12 + ex, 2, true, E)
  } else if (eyes === 'closed') {
    put(4 + ex, 3, 2, 1, E, 1)
    put(12 + ex, 3, 2, 1, E, 1)
  } else if (eyes === 'happy') {
    for (const [c0, r0] of [
      [4, 3],
      [5, 2],
      [6, 3],
      [11, 3],
      [12, 2],
      [13, 3],
    ])
      put(c0 + ex, r0, 1, 1, E, 1)
  } else if (eyes === 'wide') {
    put(5 + lx, 1, 1, 3, E, 1)
    put(12 + lx, 1, 1, 3, E, 1)
  } else {
    put(5 + lx, 2 + up, 1, 2, E, 1)
    put(12 + lx, 2 + up, 1, 2, E, 1)
  }
  // 다리. 입체일 땐 맨 뒤 다리가 옆면 아래에 (그늘 색), 다리엔 옆면을 따로 안 만든다
  if (!pose.lie && !pose.sit) {
    const L = pose.legs ?? [0, 0, 0, 0]
    const at = d3 ? [1, 5, 10, 13] : [4, 6, 11, 13]
    at.forEach((c, i) => put(c, 8, 1, L[i] ? 1 : 2, d3 && i === 0 ? shadeOf(col(-1, 8)) : col(-1, 8), d3 ? 1 : 0))
  }
}

/** 소품 (하트·생각 점·음표·우산·땀·느낌표·헤드폰): Clawd·꽃게 같이 */
function extras(pose: ClawdPose, put: Put, variant: PixelKind, face: 1 | -1 = 1) {
  const t = pose.extraT ?? 0
  const spot = SPOTS[variant]
  switch (pose.extra) {
    // ---------- 12/11 ----------
    case 'question': {
      // 갸우뚱 물음표 (머리 앞쪽 위). 모자를 쓰면 모자 뒤쪽·옆으로 비키거나 위로 올린다
      // 왼쪽을 보면 칸이 통째로 뒤집히니 글자는 미리 뒤집어 둔다 (거울 물음표가 되지 않게)
      const glyph: [number, number][] = face === 1 ? QUESTION : QUESTION.map(([c, r]) => [3 - c, r])
      const [dc, dr] = clearOfHat(variant === 'clawd' ? pose.outfit : undefined, glyph, [
        [11, -8 + spot.head],
        [3, -8 + spot.head],
        [-2, -6 + spot.head],
      ])
      for (const [c, r] of glyph) put(dc + c, dr + r, 1, 1, WHITE)
      break
    }
    case 'bulb': {
      // 처음엔 생각 점 → 번뜩! 머리 위 전구 + 빛살 깜빡 (t = 진행 0~1)
      const hat = variant === 'clawd' ? pose.outfit : undefined
      if (t < 0.35) {
        const [, dr] = clearOfHat(hat, THINK_DOTS, [[0, spot.head]])
        const n = Math.floor(t * 12) % 4
        for (let i = 0; i < n; i++) put(THINK_DOTS[i][0], THINK_DOTS[i][1] + dr, 1, 1, WHITE)
        break
      }
      const [, dr] = clearOfHat(hat, [...BULB, [9, -5]], [[0, spot.head]])
      for (const [c, r] of BULB) put(c, r + dr, 1, 1, YELLOW)
      put(9, -5 + dr, 1, 1, HANDLE)
      put(8, -8 + dr, 1, 1, WHITE)
      if (Math.floor(t * 10) % 2 === 0) for (const [c, r] of BULB_RAYS) put(c, r + dr, 1, 1, YELLOW)
      break
    }
    case 'cookie': {
      // 동그란 쿠키(12칸)를 앞손에. t = 진행 0~1, 한 입마다 얼굴 쪽 칸부터 사라지고 부스러기가 떨어진다
      const [hx, hy] = spot.hand
      const gone = t < 0.22 ? 0 : t < 0.47 ? 2 : t < 0.72 ? 5 : t < 0.93 ? 8 : 12
      for (let i = gone; i < COOKIE_BITES.length; i++) {
        const [c, r] = COOKIE_BITES[i]
        const chip = (c === 18 && r === 2) || (c === 17 && r === 3) || (c === 19 && r === 3)
        put(c + hx, r + hy, 1, 1, chip ? CHOCO : COOKIE)
      }
      for (const b of [0.22, 0.47, 0.72, 0.93]) {
        const k = (t - b) / 0.12
        if (k <= 0 || k >= 1) continue
        put(15 + hx, Math.min(9, 5 + hy + Math.round(k * 3)), 1, 1, COOKIE)
        put(17 + hx, Math.min(9, 5 + hy + Math.round(k * 4)), 1, 1, COOKIE)
      }
      break
    }
    case 'stars':
      // 몸 둘레 별 다섯이 차례로 반짝 (점 → 십자 → 점 → 꺼짐)
      STAR_SPOTS.forEach(([c, r], i) => {
        const k = (t * 0.9 + i * 0.37) % 1
        if (k < 0.18 || (k >= 0.55 && k < 0.72)) put(c, r, 1, 1, YELLOW)
        else if (k < 0.55) {
          put(c, r, 1, 1, WHITE)
          put(c - 1, r, 1, 1, YELLOW)
          put(c + 1, r, 1, 1, YELLOW)
          put(c, r - 1, 1, 1, YELLOW)
          put(c, r + 1, 1, 1, YELLOW)
        }
      })
      break
    case 'confetti': {
      // 꽃가루 10조각이 하늘하늘 (가로·세로로 뒤집히며). 몸에 겹치는 조각은 안 그림 → 몸 뒤로 지나가는 것처럼
      const COLS = [HEART, YELLOW, ORANGE, LEAF, WHITE]
      for (let i = 0; i < 10; i++) {
        const fall = (t * 4.5 + i * 1.73) % 19
        const r = Math.round(-10 + fall)
        const c = ((i * 7) % 22) - 2 + Math.round(Math.sin(t * 3 + i) * 0.8)
        const flip = Math.floor(t * 4 + i) % 2 === 0
        const w = flip ? 2 : 1
        const h = flip ? 1 : 2
        if (c + w - 1 >= 3 && c <= 14 && r + h - 1 >= 0 && r <= 7) continue
        put(c, r, w, h, COLS[i % 5])
      }
      break
    }
    case 'tears': {
      // 감은 눈 바깥 끝에서 눈물 줄기가 주르륵 (길어졌다 짧아짐) + Clawd 는 몸 아래로 똑
      const [lc, rc, row] = spot.tear
      const len = Math.min(10 - row, 1 + (Math.floor(t * 2.5) % 3))
      put(lc, row, 1, len, TEAR)
      put(rc, row, 1, len, TEAR)
      const k = (t * 1.2) % 1
      if (variant === 'clawd' && k < 0.6) {
        const r = 8 + Math.round(k * 3)
        put(2, r, 1, 1, TEAR)
        put(15, r, 1, 1, TEAR)
      }
      break
    }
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
    case 'book': {
      // 펼친 책 (앞쪽 아래), 1.6초마다 한 장 넘김
      put(11, 3, 3, 3, CARD)
      put(14, 3, 3, 3, '#E9DFC8')
      put(11, 6, 6, 1, '#4C5FB8')
      put(12, 4, 1, 1, '#B9C3E6')
      put(15, 4, 1, 1, '#B9C3E6')
      if (t > 0.75) put(16 - Math.floor(((t - 0.75) / 0.25) * 4), 2, 1, 4, CARD)
      break
    }
    case 'zzz': {
      // z 둘이 번갈아 비스듬히 떠오른다
      for (let i = 0; i < 2; i++) {
        const k = (t + i / 2) % 1
        const r0 = -1 - Math.round(k * 7)
        const c0 = 13 + Math.round(k * 4)
        if (k > 0.8) continue
        put(c0, r0, 3, 1, WHITE)
        put(c0 + 1, r0 + 1, 1, 1, WHITE)
        put(c0, r0 + 2, 3, 1, WHITE)
      }
      break
    }
    case 'card': {
      // 단어 카드를 머리 위로 들어 보인다
      put(12, -4, 7, 5, CARD)
      put(13, -3, 5, 1, '#7F93D6')
      put(13, -1, 3, 1, '#B9C3E6')
      break
    }
    case 'can': {
      // 물뿌리개 (앞팔) + 떨어지는 물방울
      put(16, 3, 3, 3, '#7FB7E6')
      put(16, 2, 1, 1, '#5A93C8')
      put(19, 3, 2, 1, '#5A93C8')
      put(21, 2, 1, 1, '#5A93C8')
      for (let i = 0; i < 3; i++) {
        const k = (t * 1.6 + i / 3) % 1
        put(21 + (i % 2), 4 + Math.round(k * 6), 1, 1, SWEAT)
      }
      break
    }
    case 'balloon': {
      // 풍선 (앞팔에 줄), 살랑
      const dx = Math.round(Math.sin(t * 2.2) * 0.8)
      put(14 + dx, -10, 4, 4, '#ff6b81')
      put(15 + dx, -9, 1, 1, WHITE)
      put(15 + dx, -6, 2, 1, '#E2504C')
      put(16, -5, 1, 7, HANDLE)
      break
    }
    case 'puff': {
      // 재채기 구름
      if (t > 0.45 && t < 0.95) {
        const k = (t - 0.45) / 0.5
        const c0 = 17 + Math.round(k * 3)
        put(c0, 3, 2, 2, WHITE)
        put(c0 + 2, 2, 1, 1, WHITE)
        put(c0 + 2, 5, 1, 1, WHITE)
        put(c0 + 3, 4, 1, 1, WHITE)
      }
      break
    }
    case 'drops': {
      // 몸을 털면 물방울이 양옆으로
      for (let i = 0; i < 4; i++) {
        const k = (t * 3 + i / 4) % 1
        const side = i % 2 ? 1 : -1
        put(side > 0 ? 16 + Math.round(k * 4) : 1 - Math.round(k * 4), 1 + i - Math.round(k * 2), 1, 1, SWEAT)
      }
      break
    }
    case 'yawn': {
      // 하품: 입이 크게 벌어졌다 닫힘 + 눈물 한 방울 (입은 Clawd 몸에만)
      if (variant !== 'clawd') break
      const open = Math.round(t * 3)
      if (open > 0) put(8, 5, 2, Math.min(2, open), '#5a2b22')
      if (t > 0.6) put(14, 4, 1, 1, SWEAT)
      break
    }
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
export type PixelKind = 'clawd' | 'mushroom' | 'hermit' | 'bookworm' | 'cactus' | 'worm' | FriendKind

export function drawClawd(c: CanvasRenderingContext2D, x: number, ground: number, p: number, pose: ClawdPose, face: 1 | -1 = 1, variant: PixelKind = 'clawd') {
  if (pose.rich && drawRich(c, x, ground, p, pose, face, variant)) return
  // 촘촘하게(12/25): 보통 몸짓도 반 칸 장면으로 (charkit/fine.ts). 입체 모습은 큰 칸 그리기에만 있어 그대로 둔다
  if (pose.auto && !pose.depth && drawAuto(c, x, ground, p, pose, face, variant)) return
  // 앉거나 누우면 다리를 숨기고 땅에 붙는다 (선인장은 바퀴 달린 화분, 눈사람은 눈덩이라 그대로)
  const rows = (pose.lie || pose.sit) && !NO_LEGS.has(variant) ? 8 : 10
  const sy = pose.sy ?? 1
  const sxRaw = pose.sx ?? 1
  // 빙글: 가로 크기가 0 을 지나면 뒤돌아선다
  const f = (sxRaw < 0 ? -face : face) as 1 | -1
  const sx = Math.max(0.08, Math.abs(sxRaw))
  const cx = x + ((pose.dx ?? 0) + (pose.fwd ?? 0) * face) * p
  // 숙이기(bend)는 보는 쪽으로: 왼쪽을 보면 왼쪽으로 숙인다
  const lean = (pose.lean ?? 0) + (pose.bend ?? 0) * f
  const rot = ((Math.round(pose.rot ?? 0) % 4) + 4) % 4
  const cells = clawdCells(pose, f, variant)
  /** 칸 하나. back = 뒤쪽으로 늘이는 칸 수 (옆면), shift = 통째로 뒤로 옮기는 칸 수 */
  const rect = (k: Cell, color: string, back = 0, shift = 0) => {
    const shear = rot ? 0 : (lean * (rows - (k.sr ?? k.r + k.h / 2))) / rows
    let a0 = k.c - 9 + shear - f * shift
    let a1 = a0 + k.w
    if (back) f === 1 ? (a0 -= back) : (a1 += back)
    // 땅에서 잰 높이 (칸): b0 = 아래, b1 = 위
    let b1 = rows - k.r
    let b0 = b1 - k.h
    for (let i = 0; i < rot; i++) {
      // 몸 가운데(0, rows / 2)를 축으로 시계 방향 90°: (가로, 높이) → (높이, -가로)
      const [p0, p1, q0, q1] = [b0 - rows / 2, b1 - rows / 2, -a1, -a0]
      a0 = p0
      a1 = p1
      b0 = q0 + rows / 2
      b1 = q1 + rows / 2
    }
    const x0 = Math.round(cx + a0 * p * sx)
    const x1 = Math.round(cx + a1 * p * sx)
    const y0 = Math.round(ground - b1 * p * sy)
    const y1 = Math.round(ground - b0 * p * sy)
    c.fillStyle = color
    c.fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0))
  }
  const d = Math.max(0, pose.depth ?? 0)
  // 뒤에 놓는 것부터: 망토·가방(-2) → 먼 쪽 팔(-1)
  for (const k of cells) if (k.z === -2) rect(k, k.color, 0, d)
  for (const k of cells) if (k.z === -1) rect(k, d ? shadeOf(k.color, 0.74) : k.color, 0, d ? 1 : 0)
  // 입체: 몸·모자의 옆면 (뒤쪽으로 d 칸, 한 톤 어둡게)
  if (d) for (const k of cells) if (!k.z) rect(k, shadeOf(k.color), d)
  for (const k of cells) if (!k.z || k.z > 0) rect(k, k.color)
}

/* ---------- 몸짓 ---------- */

export type ClawdMove =
  | 'jump' | 'cheer' | 'dance' | 'spin' | 'love' | 'wave' | 'nod' | 'look' | 'think' | 'type'
  | 'stretch' | 'jelly' | 'tapdance' | 'surprise' | 'shiver' | 'umbrella' | 'lean' | 'sweat' | 'sit' | 'sing'
  // 12/8 시안
  | 'read' | 'sleep' | 'yawn' | 'card' | 'water' | 'sneeze' | 'balloon' | 'shake'
  // 12/11 귀여운 몸짓 (ClaudeDesk 에서 옮김). 꾸벅 인사는 옷 'bow'(리본)와 헷갈리지 않게 greet
  | 'blush' | 'tilt' | 'greet' | 'sparkle' | 'confetti' | 'sniff' | 'idea' | 'snack'
  // 12/12 (clawdMoves.ts) · 12/22 계절 (clawdSeason.ts)
  | ClawdMove2
  | ClawdMove3
  // 12/25 마음이 보이는 몸짓 (clawdFeel.ts)
  | ClawdMove4

/** 몸짓 길이(초) */
export const CLAWD_MOVES: Record<ClawdMove, number> = {
  jump: 1.4, cheer: 1.6, dance: 2.4, spin: 1.0, love: 1.8, wave: 1.6, nod: 1.4, look: 2.2, think: 2.4, type: 2.0,
  stretch: 1.6, jelly: 1.2, tapdance: 1.6, surprise: 1.2, shiver: 1.6, umbrella: 2.8, lean: 2.0, sweat: 1.6, sit: 3.2, sing: 2.4,
  read: 4.8, sleep: 4.0, yawn: 2.2, card: 2.4, water: 3.0, sneeze: 1.8, balloon: 3.2, shake: 1.4,
  blush: 2.6, tilt: 2.4, greet: 2.0, sparkle: 2.4, confetti: 2.8, sniff: 2.6, idea: 2.2, snack: 3.6,
  ...CLAWD_MOVES2,
  ...CLAWD_MOVES3,
  ...CLAWD_MOVES4,
}
export const CLAWD_MOVE_NAME: Partial<Record<ClawdMove, string>> = {
  read: '책 읽기',
  sleep: '쿨쿨 자기',
  yawn: '하품',
  card: '단어 카드 들어 보이기',
  water: '물 주기',
  sneeze: '재채기',
  balloon: '풍선 들고 둥실',
  shake: '몸 털기',
  blush: '부끄부끄',
  tilt: '갸우뚱',
  greet: '꾸벅 인사',
  sparkle: '반짝반짝',
  confetti: '빵빠레',
  sniff: '훌쩍',
  idea: '번뜩 아이디어',
  snack: '쿠키 냠냠',
  ...CLAWD_MOVE_NAME2,
  ...CLAWD_MOVE_NAME3,
  ...CLAWD_MOVE_NAME4,
}

/** 상황별 몸짓 묶음 (키위 KiwiPool 과 같은 이름) */
export const CLAWD_POOLS: Record<string, ClawdMove[]> = {
  // 12/8: 새 몸짓(책 읽기·하품·카드·풍선·재채기·몸 털기)을 상황에 맞게 섞음. 물 주기는 화분이 옆에서만 (KiwiStage)
  // 12/11: 부끄부끄·갸우뚱·꾸벅 인사·반짝반짝·빵빠레·훌쩍·번뜩 아이디어·쿠키 냠냠
  // 12/12: 새 몸짓 46가지를 주제에 맞게 (clawdMoves.ts 의 CLAWD_MOVE_THEMES 참고)
  doze: ['sit', 'nod', 'look', 'stretch', 'yawn', 'yawn', 'read', 'snack', 'dozeoff', 'coffee', 'zen', 'telescope'],
  gladhop: ['jump', 'cheer', 'dance', 'spin', 'love', 'jelly', 'wave', 'balloon', 'card', 'sparkle', 'rope', 'juggle', 'hula', 'clap', 'tumble', 'wink', 'disco'],
  any: [
    'look', 'think', 'type', 'stretch', 'jelly', 'tapdance', 'wave', 'nod', 'sit', 'spin', 'dance', 'sing', 'read', 'card', 'balloon', 'yawn', 'sneeze',
    'yoyo', 'plane', 'gum', 'magnify', 'coffee', 'bubbles', 'hiccup', 'fish', 'moonwalk', 'write', 'selfie', 'magic', 'header', 'juggle', 'squat', 'lift', 'sidebend', 'sneak', 'peek', 'books', 'watch',
  ],
  oops: ['surprise', 'sweat', 'shiver', 'look', 'nod', 'sneeze', 'dizzy', 'hiccup'],
  study: ['type', 'think', 'look', 'nod', 'read', 'read', 'card', 'tilt', 'idea', 'write', 'magnify', 'teach', 'fish', 'books'],
  listen: ['sing', 'dance', 'nod', 'tapdance', 'jelly', 'hula', 'moonwalk', 'clap', 'dj', 'dj', 'disco'],
  rain: ['umbrella', 'umbrella', 'shiver', 'sweat', 'shake', 'gloom'],
  snow: ['shiver', 'jump', 'look', 'sneeze', 'shake', 'snowman', 'snowman', 'snowfight', 'snowfight', 'firstsnow', 'firstsnow', 'sled', 'sled', 'skate', 'skate'],
  wind: ['lean', 'lean', 'shiver', 'look', 'sneeze', 'kite', 'plane'],
  hello: ['wave', 'love', 'cheer', 'jump', 'card', 'greet', 'blush', 'flower', 'wink', 'salute', 'alarm'],
  tap: ['love', 'jump', 'spin', 'jelly', 'surprise', 'cheer', 'dance', 'sneeze', 'balloon', 'blush', 'wink', 'smitten', 'highfive', 'tumble', 'gum', 'peek', 'selfie'],
  // 학습 중 친구: 맞힘 · 틀림 · 연속 정답
  // 12/25: 마음이 보이는 몸짓(clawdFeel.ts)은 두 번씩 넣어 셋에 한 번꼴로 나오게
  cheer: ['jump', 'cheer', 'love', 'spin', 'jelly', 'card', 'sparkle', 'clap', 'wink', 'stamp', 'highfive', 'salute', 'fist', 'fist', 'nodnod', 'nodnod', 'ahem', 'ahem'],
  // 훌쩍은 한 번만 (틀릴 때마다 울면 기운 빠지니 5번에 1번꼴). 먹구름 · 어질어질도 한 번씩
  sorry: ['surprise', 'sweat', 'nod', 'tilt', 'sniff', 'gloom', 'dizzy', 'hiccup', 'droop', 'droop', 'scratch', 'scratch', 'exhale', 'exhale'],
  combo: ['dance', 'spin', 'cheer', 'balloon', 'confetti', 'fire', 'fire', 'trophy', 'rocket', 'flag', 'tumble', 'disco', 'fever', 'fever', 'starjump', 'starjump', 'drum', 'drum'],
  // 12/25 새 순간: 겨우 맞힘 · 오래 쉬다 돌아옴 · 목표를 채움 · 기다림
  relief: ['phew', 'phew', 'phew', 'nodnod', 'blush'],
  back: ['runhug', 'runhug', 'tearjoy', 'tearjoy', 'dustoff', 'dustoff', 'greet', 'wave', 'love'],
  goal: ['finish', 'finish', 'gourd', 'gourd', 'firework', 'firework', 'trophy', 'confetti', 'flag'],
  // 기다림은 재촉으로 보이지 않게 (시계 보기는 홈에서 쉴 때만: any)
  wait: ['toetap', 'toetap', 'hum', 'hum', 'lookfor', 'lookfor', 'look', 'stretch'],
}
/** 계절 몸짓 (12/12, 12/22 늘림): 평소 묶음 사이에 가끔 섞는다 (KiwiStage) */
export const CLAWD_SEASON_MOVES: Record<'spring' | 'summer' | 'autumn' | 'winter', ClawdMove[]> = {
  spring: ['petals', 'kite', 'flower', 'bubbles', 'butterfly', 'butterfly'],
  summer: ['tube', 'bubbles', 'kite', 'watermelon', 'watermelon', 'fan', 'fan'],
  autumn: ['leaves', 'leaves', 'kite', 'telescope'],
  winter: ['snowman', 'snowman', 'coffee', 'shiver', 'snowfight', 'snowfight', 'snowfight', 'sled', 'sled', 'skate', 'skate', 'firstsnow', 'bungeo', 'bungeo'],
}
/** 그 달에만 더하는 몸짓 (12/22): 1월 해돋이, 9~10월 보름달과 호박등, 12월 선물과 종 */
export const CLAWD_MONTH_MOVES: Partial<Record<number, ClawdMove[]>> = {
  1: ['sunrise', 'sunrise', 'letter'],
  9: ['moon', 'moon'],
  10: ['lantern', 'lantern', 'moon'],
  12: ['gift', 'gift', 'gift', 'carol', 'carol', 'carol', 'letter', 'letter', 'letter'],
}
/** 이번 달에 어울리는 계절 몸짓 */
export function seasonMoves(season: keyof typeof CLAWD_SEASON_MOVES, month: number): ClawdMove[] {
  return [...CLAWD_SEASON_MOVES[season], ...(CLAWD_MONTH_MOVES[month] ?? [])]
}

/** 몸짓 길이(초). fine = 촘촘하게 그릴 때 (설정 「움직임 그림」, clawdRich.ts) */
export const moveSec = (m: ClawdMove, fine = false): number => (fine && RICH_SEC[m]) || CLAWD_MOVES[m]
/** 촘촘한 장면을 그릴 수 있는 친구인가 (자벌레는 몸이 길어 못 그린다) */
export const canFine = (kind: string | undefined) => kind !== 'worm'

/**
 * 몸짓의 t초 째 모습과 뜬 높이(칸 크기 k 배). fine = 촘촘한 장면이 있으면 그것으로.
 * fine 이 'layer' 면 따로 그린 장면이 있는 몸짓도 사이 장면 층으로 그린다 (견주기 화면 /dev/fine.html 에서만 쓴다)
 */
export function clawdMovePose(m: ClawdMove, t: number, seed = 0, fine: boolean | 'layer' = false): { pose: ClawdPose; lift: number } {
  // 촘촘하게: 장면이 따로 있는 몸짓(RICH)은 그것으로, 나머지는 사이 장면을 채우는 층을 얹는다 (charkit/fine.ts, 12/25)
  const rich = fine === true && !!RICH[m]
  const r = fine && !rich ? fineLayer((x) => movePose(m, x, seed), t, CLAWD_MOVES[m]) : movePose(m, t, seed)
  const pose: ClawdPose = { ...r.pose, move: m, u: Math.min(1, t / moveSec(m, rich)) }
  if (rich) pose.rich = { m, t, seed }
  if (r.lift > 0) pose.up = r.lift / 0.075
  // 따라오기: 떨어지는 동안엔 모자가 한 칸 늦게 내려온다 (머리 위 소품이 있을 땐 닿을 수 있어 뺀다)
  if (pose.hatDy === undefined && !pose.extra && t > 0.07 && movePose(m, t - 0.07, seed).lift - r.lift > 0.012) pose.hatDy = 1
  return { pose, lift: pose.rich ? 0 : r.lift }
}

function movePose(m: ClawdMove, t: number, seed: number): { pose: ClawdPose; lift: number } {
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
    case 'read':
      return { pose: { sit: true, armF: -1, look: 1, blink, extra: 'book', extraT: (t % 1.6) / 1.6, sy: 1 + Math.sin(t * 1.4) * 0.012 }, lift: 0 }
    case 'sleep':
      return { pose: { lie: true, extra: 'zzz', extraT: (t % 2.4) / 2.4, sy: 1 + Math.sin(t * 1.6) * 0.03 }, lift: 0 }
    case 'yawn': {
      const open = u < 0.25 ? u / 0.25 : u < 0.7 ? 1 : Math.max(0, 1 - (u - 0.7) / 0.2)
      return { pose: { eyes: 'closed', sy: 1 + open * 0.1, cheer: open > 0.6, extra: 'yawn', extraT: u < 0.7 ? open * 0.99 : 0.6 + (u - 0.7) }, lift: 0 }
    }
    case 'card':
      return { pose: { armF: 2, armB: tick(4) ? 1 : 0, eyes: 'happy', extra: 'card' }, lift: Math.abs(Math.sin(t * Math.PI * 2)) * 0.05 }
    case 'water':
      return { pose: { armF: 1, look: 1, blink, extra: 'can', extraT: t, lean: 0.3 }, lift: 0 }
    case 'sneeze': {
      if (u < 0.45) return { pose: { eyes: 'closed', lookUp: true, sy: 1 + (u / 0.45) * 0.08, lean: -(u / 0.45) * 0.4, extra: 'puff', extraT: u }, lift: 0 }
      if (u < 0.6) return { pose: { eyes: 'closed', sy: 0.88, dx: -0.4, lean: 0.6, extra: 'puff', extraT: u }, lift: 0 }
      return { pose: { blink, extra: 'puff', extraT: u, eyes: 'wide' }, lift: 0 }
    }
    case 'balloon':
      return { pose: { armF: 2, eyes: 'happy', extra: 'balloon', extraT: t, legs: [1, 1, 1, 1] }, lift: 0.1 + Math.sin(t * 2.2) * 0.05 }
    case 'shake':
      return { pose: { dx: tick(16) ? 0.3 : -0.3, lean: tick(16) ? 0.5 : -0.5, blink: true, extra: 'drops', extraT: u }, lift: 0 }
    // ---------- 12/11 ----------
    case 'blush': {
      // 볼 빨개져 몸을 배배 꼼 (손은 아래로 모음)
      const s = Math.sin(t * Math.PI * 1.2)
      return { pose: { blush: true, eyes: 'happy', armF: -1, armB: -1, lean: s * 0.35, sy: 1 + Math.abs(s) * 0.02 }, lift: 0 }
    }
    case 'tilt': {
      // 고개(몸 위쪽)를 한쪽으로 기울이며 물음표
      const k = ease(Math.min(1, u / 0.25)) * (u > 0.8 ? 1 - ease((u - 0.8) / 0.2) : 1)
      const dir = Math.round(seed) % 2 === 0 ? 1 : -1
      return { pose: { lean: dir * k * 1.2, look: 1, lookUp: true, blink, extra: u > 0.12 && u < 0.88 ? 'question' : undefined }, lift: 0 }
    }
    case 'greet': {
      // 꾸벅: 천천히 숙였다(눈 감고) 잠깐 멈췄다 올라와 웃음
      const k = u < 0.3 ? ease(u / 0.3) : u < 0.6 ? 1 : u < 0.9 ? 1 - ease((u - 0.6) / 0.3) : 0
      return { pose: { bend: k * 1.8, sy: 1 - k * 0.12, eyes: k > 0.5 ? 'closed' : u > 0.6 ? 'happy' : 'open', armF: -1, armB: -1 }, lift: 0 }
    }
    case 'sparkle': {
      const up = Math.floor(t * 1.5) % 2 === 1
      return {
        pose: { eyes: 'happy', armF: up ? 2 : 1, armB: up ? 1 : 2, extra: 'stars', extraT: t, sy: 1 + Math.sin(t * Math.PI * 2) * 0.02 },
        lift: (1 - Math.cos(t * Math.PI * 2)) * 0.03,
      }
    }
    case 'confetti': {
      // 펑! (잠깐 눈 동그랗게) → 만세하며 통통, 꽃가루
      const popping = u < 0.15
      return {
        pose: { cheer: !popping, armF: popping ? 1 : undefined, eyes: popping ? 'wide' : 'happy', extra: 'confetti', extraT: t },
        lift: popping ? 0 : Math.abs(Math.sin(t * Math.PI * 1.6)) * 0.08,
      }
    }
    case 'sniff': {
      // 훌쩍: 눈 감고 눈물, 앞손으로 눈가를 문지르고 어깨가 들썩
      const sob = Math.abs(Math.sin(t * Math.PI * 1.5))
      return { pose: { eyes: 'closed', armF: Math.floor(t * 1.2) % 2 ? 2 : 1, armB: -1, extra: 'tears', extraT: t, sy: 1 - sob * 0.035, bend: 0.25 }, lift: 0 }
    }
    case 'idea': {
      // 골똘히(생각 점) → 번뜩! 한 팔 번쩍 + 전구
      const aha = u > 0.35
      return {
        pose: { look: 1, lookUp: true, eyes: !aha ? 'open' : u < 0.55 ? 'wide' : 'happy', armF: aha ? 2 : 1, extra: 'bulb', extraT: u },
        lift: aha && u < 0.5 ? Math.sin(((u - 0.35) / 0.15) * Math.PI) * 0.08 : 0,
      }
    }
    case 'snack': {
      // 쿠키를 네 입에 냠냠 (한 입마다 앞으로 숙이고, 씹을 땐 통통), 다 먹으면 볼 빨개짐
      let since = 9
      for (const b of [0.22, 0.47, 0.72, 0.93]) if (u >= b) since = u - b
      const biting = since < 0.05
      const chewing = since < 0.2
      const done = u >= 0.93
      return {
        pose: {
          armF: biting ? 2 : 1,
          bend: biting ? 0.4 : 0,
          look: 1,
          blink: blink && !chewing && !done,
          eyes: done ? 'happy' : chewing ? (Math.floor(t * 6) % 2 ? 'happy' : 'closed') : 'open',
          extra: 'cookie',
          extraT: u,
          blush: done,
          sy: 1 + (chewing ? Math.abs(Math.sin(t * Math.PI * 5)) * 0.035 : 0),
        },
        lift: 0,
      }
    }
    default:
      // 12/22 계절 몸짓 (clawdSeason.ts) · 12/12 새 몸짓 (clawdMoves.ts)
      return isFeelMove(m) ? movePose4(m, t, seed, T) : isSeasonMove(m) ? movePose3(m, t, seed, T) : movePose2(m, t, seed, T)
  }
}

/** 고른 캐릭터를 바로 꺼내 쓰려고 기기에 적어 둔다 (설정은 비동기라 첫 화면이 깜빡이지 않게) */
export type Character = 'kiwi' | PixelKind | 'plant' | 'both'
export const CHARACTERS: Character[] = ['kiwi', 'clawd', 'mushroom', 'hermit', 'bookworm', 'worm', 'cactus', ...FRIEND_KINDS, 'plant', 'both']
export const CHARACTER_NAME: Record<Exclude<Character, 'both'>, string> = {
  kiwi: '키위',
  // 화면 글은 「클라드」 (12/19 사용자 결정, QA S7). 영어 이름은 캐릭터 고르는 목록에만 (CHARACTER_EN)
  clawd: '클라드',
  mushroom: '버섯이',
  // 12/22: 소라게는 눈이 안 보여 꽃게로 바꿨다. 저장된 설정이 그대로 쓰이게 이름표(hermit)는 둔다
  hermit: '꽃게',
  bookworm: '책벌레',
  worm: '자벌레',
  cactus: '선인장',
  ...FRIEND_NAME,
  plant: '화분이',
}
/** 아무것도 고르지 않았을 때의 홈 캐릭터 (12/19 사용자: 「홈 캐릭터 기본도 클로드로」, 예전엔 키위) */
export const DEFAULT_CHARACTER: CharKind = 'clawd'

/** 마지막으로 저장해 둔 대표 캐릭터 (없으면 undefined) */
function storedCharacter(): Character | undefined {
  try {
    const v = localStorage.getItem('duo-character') as Character | null
    return v && CHARACTERS.includes(v) ? v : undefined
  } catch {
    return undefined
  }
}
/** 캐릭터 고르는 목록에만 같이 적는 영어 이름 */
export const CHARACTER_EN: Partial<Record<Exclude<Character, 'both'>, string>> = { clawd: 'Clawd' }

export function cachedCharacter(): Character {
  return storedCharacter() ?? DEFAULT_CHARACTER
}
export function cacheCharacter(c: Character | undefined) {
  try {
    localStorage.setItem('duo-character', c ?? DEFAULT_CHARACTER)
  } catch {
    /* 저장이 막혀도 괜찮다 */
  }
}

/* ---------- 홈 친구 고르기 (12/8): 캐릭터마다 마릿수를 정한다 ---------- */

export type CharKind = Exclude<Character, 'both'>
export type PartyItem = { kind: CharKind; n: number }
/** 무대에 한꺼번에 나오는 친구 수 (화분이는 하나만) */
export const PARTY_MAX = 6

/** 예전 설정(캐릭터 하나 + 친구 수)에서 친구 목록 만들기 */
function legacyParty(character?: Character, friends?: 'auto' | number): CharKind[] {
  // 아무것도 고르지 않았으면 기본 캐릭터(Clawd) 셋
  if (!character) return Array<CharKind>(typeof friends === 'number' ? friends : 3).fill(DEFAULT_CHARACTER)
  const c = character
  const base: CharKind[] =
    c === 'both' ? ['kiwi', 'clawd', 'hermit'] : c === 'clawd' ? ['clawd', 'mushroom', 'clawd'] : c === 'mushroom' ? ['mushroom', 'clawd', 'mushroom'] : c === 'plant' ? ['plant', 'cactus', 'worm'] : [c, c, c]
  return base.slice(0, typeof friends === 'number' ? friends : 3)
}

/** 설정의 친구 목록을 무대에 세울 차례로 펼친다 (고른 순서대로, 최대 PARTY_MAX) */
export function partyList(s: { party?: PartyItem[]; character?: Character; friends?: 'auto' | number }): CharKind[] {
  if (!s.party?.length) return legacyParty(s.character, s.friends)
  const out: CharKind[] = []
  // 화분이는 내 공부로 자라는 나무 하나뿐
  for (const p of s.party) for (let i = 0; i < (p.kind === 'plant' ? Math.min(1, p.n) : p.n) && out.length < PARTY_MAX; i++) out.push(p.kind)
  return out.length ? out : [DEFAULT_CHARACTER]
}

/** 같은 친구가 이어 서지 않게 섞어 세운다 (고른 순서는 지키며 번갈아) */
export function interleave(list: CharKind[]): CharKind[] {
  const groups = new Map<CharKind, number>()
  for (const k of list) groups.set(k, (groups.get(k) ?? 0) + 1)
  const out: CharKind[] = []
  while (out.length < list.length)
    for (const [k, n] of groups)
      if (n > 0) {
        out.push(k)
        groups.set(k, n - 1)
      }
  return out
}

export function cachedParty(): CharKind[] {
  try {
    const v = JSON.parse(localStorage.getItem('duo-party') ?? 'null') as CharKind[] | null
    if (Array.isArray(v) && v.length && v.every((k) => CHARACTERS.includes(k))) return v.filter((k, i) => k !== 'plant' || v.indexOf('plant') === i)
  } catch {
    /* 없으면 예전 캐릭터로 */
  }
  return legacyParty(storedCharacter())
}

export function cacheParty(list: CharKind[]) {
  try {
    localStorage.setItem('duo-party', JSON.stringify(list))
  } catch {
    /* 저장이 막혀도 괜찮다 */
  }
}

/** palText 조사: 받침 있는 이름 / 없는 이름 */
const JOSA_JONG: Record<string, string> = { 이랑: '이랑', 랑: '이랑', 가: '이', 는: '은', 를: '을', 와: '과', 도: '도' }
const JOSA_OPEN: Record<string, string> = { 이랑: '랑', 랑: '랑', 가: '가', 는: '는', 를: '를', 와: '와', 도: '도' }

/** 글 속 「키위」를 고른 캐릭터 이름으로 (Clawd 를 고르면 「Clawd 동네」·「Clawd가 춤춰요」) */
export function palText(s: string): string {
  const ch = cachedCharacter()
  if (ch === 'kiwi' || ch === 'both') return s
  const name = CHARACTER_NAME[ch]
  // 받침 있는 이름(선인장)이면 조사도 바꾼다 (12/20 K10: 「선인장가 기다려요」·「선인장는」이 나오던 것)
  const c = name.charCodeAt(name.length - 1) - 0xac00
  const jong = c >= 0 && c <= 11171 && c % 28 !== 0
  return s.replace(/키위(이랑|랑|가|는|를|와|도)?/g, (_m, p?: string) => name + (p ? (jong ? JOSA_JONG[p] : JOSA_OPEN[p]) : ''))
}
