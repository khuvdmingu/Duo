/*
 * 계절 몸짓과 소품 (12/22). clawd.ts 가 이어 붙여 쓴다. 새 몸짓을 더하는 법은 docs/char-motion-kit.md
 *   겨울: 눈싸움 · 눈썰매 · 스케이트 · 첫눈 · 붕어빵 (12월 선물 · 종 울리기, 1월 해돋이)
 *   봄: 나비  ·  여름: 수박 · 선풍기  ·  가을: 보름달 · 호박등
 * 눈싸움은 무대에 친구가 둘 이상이면 짝을 지어 서로 던진다 (KiwiStage): 던지는 쪽 = snowfight, 받아치는 쪽 = snowback.
 * 연말 트리(stageTree.ts) 옆에서만 하는 몸짓: 장식 달기 trim · 트리 구경 treegaze (12/23)
 *   눈싸움 둘은 길이가 같고, 공이 닿는 때(SNOW_HIT)가 맞물려 있다. pose.gap = 두 친구 사이 칸 수
 */
import type { ClawdPose } from './clawd'
import { back, disc, ease, hop, q, seg, type Anchors, type Put } from './motionKit'
import { BAUBLE_COLS, TRIM_LAND, TRIM_THROW } from './stageTree'

export type ClawdMove3 =
  | 'snowfight' | 'snowback' | 'sled' | 'skate' | 'firstsnow' | 'bungeo' | 'gift' | 'carol' | 'sunrise'
  | 'butterfly' | 'watermelon' | 'fan' | 'moon' | 'lantern' | 'trim' | 'treegaze' | 'letter'
export type ClawdExtra3 = 'bauble' | 'snowball' | 'sled' | 'skate' | 'snowfall' | 'bungeo' | 'gift' | 'bell' | 'bigsky' | 'butterfly' | 'melon' | 'fan' | 'lantern'

/** 몸짓 길이(초) */
export const CLAWD_MOVES3: Record<ClawdMove3, number> = {
  snowfight: 5.0, snowback: 5.0, sled: 3.6, skate: 3.6, firstsnow: 3.8, bungeo: 3.8, gift: 3.8, carol: 3.0, sunrise: 4.0,
  butterfly: 3.8, watermelon: 3.8, fan: 3.4, moon: 4.0, lantern: 3.8, trim: 3.4, treegaze: 3.4, letter: 3.8,
}
export const CLAWD_MOVE_NAME3: Record<ClawdMove3, string> = {
  snowfight: '눈싸움',
  snowback: '눈싸움 받아치기',
  sled: '눈썰매',
  skate: '스케이트',
  firstsnow: '첫눈 맞기',
  bungeo: '붕어빵 호호',
  gift: '선물 열기',
  carol: '종 울리기',
  sunrise: '새해 해돋이',
  butterfly: '나비 구경',
  watermelon: '수박 냠냠',
  fan: '선풍기 아아',
  moon: '보름달 소원',
  lantern: '호박등 켜기',
  trim: '트리 장식 달기',
  treegaze: '트리 구경',
  letter: '편지 배달',
}
export const isSeasonMove = (m: string): m is ClawdMove3 => m in CLAWD_MOVES3
/** 짝이 있을 때만 나오는 몸짓 (묶음에 넣지 않는다) */
export const PAIR_ONLY: ClawdMove3[] = ['snowback']
/** 연말 트리 옆에서만 나오는 몸짓 (묶음에 넣지 않는다) */
export const TREE_ONLY: ClawdMove3[] = ['trim', 'treegaze']

/** 눈싸움 시간표(초): 먼저 던짐 → 맞음, 받아 던짐 → 맞음 */
export const SNOW_THROW = [1.15, 3.0] as const
export const SNOW_HIT = [1.65, 3.45] as const
/** 짝이 없을 때 눈덩이가 날아가는 칸 수 */
const LONE_GAP = 20

const WHITE = '#fff8ea'
const DARK = '#1b1310'
const SNOW = '#F4F8FF'
const SNOW_D = '#C4D6EC'
const RED = '#E2504C'
const RED_D = '#B83C39'
const YELLOW = '#FFD66B'
const GOLD = '#F0B940'
const GOLD_D = '#C98F2B'
const GREEN = '#5DBB63'
const GREEN_D = '#3C8A4E'
const HANDLE = '#c9c3b8'
const PINK = '#FF8FB1'
const HEART = '#ff6b81'
const SKY = '#8CC4F2'
const ICE = 'rgba(190,226,255,0.55)'
const MIST = 'rgba(255,255,255,0.65)'

/** 눈덩이 2×2 (아래 한 칸은 그늘) */
const ball = (put: Put, c: number, r: number) => {
  put(c, r, 2, 2, SNOW)
  put(c + 1, r + 1, 1, 1, SNOW_D)
}

/** 계절 소품. 그렸으면 true */
export function extras3(pose: ClawdPose, put: Put, spot: Anchors): boolean {
  const t = pose.extraT ?? 0
  const A = pose.extraA ?? 0
  const [hx, hy] = spot.hand
  const hd = spot.head
  const up = pose.up ?? 0
  /** 손에 든 것 · 머리 위 · 몸 앞 바닥 */
  const H: Put = (c, r, w, h, color, z) => put(c + hx, r + hy, w, h, color, z)
  const U: Put = (c, r, w, h, color, z) => put(c, r + hd, w, h, color, z)
  const G: Put = (c, r, w, h, color, z) => put(c + hx, r + up, w, h, color, z)
  /** 땅 · 하늘 (몸이 떠도 제자리) */
  const E: Put = (c, r, w, h, color, z) => put(c, r + up, w, h, color, z)
  /** 앞팔 윗줄 */
  const ay = 4 - (pose.armF ?? (pose.cheer ? 2 : (pose.wave ?? 0)))
  switch (pose.extra as ClawdExtra3) {
    case 'snowball': {
      // A = 0 먼저 던지는 쪽 · 1 받아치는 쪽
      const me = A ? 1 : 0
      const throwAt = SNOW_THROW[me]
      const landAt = SNOW_HIT[me]
      const hitAt = SNOW_HIT[1 - me]
      const gap = pose.gap ?? LONE_GAP
      const face = Math.round((spot.blush[0] + spot.blush[1] + spot.blush[3] - 1) / 2)
      // 손에서 뭉치는 눈
      if (t < throwAt && t > throwAt - 0.95) {
        if (t < throwAt - 0.5 && t - hitAt > (me ? 0.62 : -9)) {
          G(17, 9, 5, 1, SNOW)
          G(18, 8, 3, 1, SNOW)
        }
        if (t > throwAt - 0.6) ball(H, 16, ay - (pose.armF && pose.armF >= 2 ? 2 : 0))
      }
      /** 포물선: k = 0 손 → 1 상대 얼굴 */
      const fly = (k: number, from: number, to: number) => {
        const c = Math.round(from + (to - from) * k)
        const r = Math.round(1 + k * (spot.eye - 1) - Math.sin(k * Math.PI) * 4)
        ball(put, c, r)
        const d = to > from ? -1 : 1
        put(c + (d < 0 ? -2 : 3), r + 1, 1, 1, MIST)
      }
      const burst = (cx: number, k: number) => {
        // 퍽: 가운데 자국 → 사방으로 튀는 가루
        const s = Math.round(1 + k * 4)
        for (const [dc, dr] of [[-s, -1], [s, -1], [-s + 1, -s], [s - 1, -s], [0, -s - 1], [-s, 2], [s, 2]]) put(cx + dc, spot.eye + dr, 1, 1, SNOW)
      }
      if (t >= throwAt && t < landAt) fly((t - throwAt) / (landAt - throwAt), 17, 9 + gap - 6)
      // 짝이 없으면 상대가 안 보이니 멀리서 퍽 하고 흩어지는 것만
      if (pose.gap === undefined && t >= landAt && t < landAt + 0.25) burst(9 + gap - 4, (t - landAt) / 0.25)
      // 날아오는 눈덩이는 짝이 있으면 짝이 그린다
      if (pose.gap === undefined && t < hitAt && t >= hitAt - 0.45) fly((t - hitAt + 0.45) / 0.45, 9 + gap, face + 3)
      const since = t - hitAt
      if (since >= 0 && since < 0.3) burst(face, since / 0.3)
      if (since >= 0 && since < 0.62) {
        // 얼굴에 붙은 눈 (미끄러져 내린다)
        const dy = Math.floor(since * 3)
        put(face - 2, spot.eye - 1 + dy, 5, 1, SNOW)
        put(face - 3, spot.eye + dy, 7, 2, SNOW)
        put(face - 2, spot.eye + 2 + dy, 4, 1, SNOW_D)
      } else if (since >= 0.62 && since < 1.05) {
        // 도리도리 털면 양옆으로 떨어진다
        const k = (since - 0.62) / 0.43
        for (const [d, r] of [[-1, 1], [1, 0], [-1, 4], [1, 3]]) put(Math.round(face + d * (6 + k * 5)), Math.round(spot.eye + r + k * 4), 1, 1, SNOW)
      }
      return true
    }
    case 'bauble': {
      // 손에 든 방울과 고리: A = 색 번호
      const [hi, mid, lo] = BAUBLE_COLS[Math.round(A) % BAUBLE_COLS.length]
      H(17, ay - 3, 1, 1, GOLD)
      H(16, ay - 2, 3, 3, mid)
      H(16, ay - 2, 1, 1, hi)
      H(18, ay, 1, 1, lo)
      return true
    }
    case 'sled': {
      // 빨간 썰매: 발판이 발을 덮고 앞이 위로 말린다 + 손에 쥔 줄 + 뒤로 튀는 눈
      put(1, 8, 17, 1, RED)
      put(18, 7, 1, 1, RED)
      put(19, 6, 1, 1, RED_D)
      put(3, 9, 15, 1, HANDLE)
      put(18, 8, 1, 1, HANDLE)
      H(17, ay + 1, 1, 1, WHITE)
      put(18, Math.round((ay + 7) / 2), 1, 1, WHITE)
      for (let i = 0; i < 6; i++) {
        const k = (q(t, 16) * 2.6 + i / 6) % 1
        put(Math.round(-k * 8), Math.round(9 - Math.sin(k * Math.PI) * (2 + (i % 3))), 1, 1, i % 2 ? SNOW : SNOW_D)
      }
      for (const [c, r, w] of [[-7, 2, 4], [-9, 5, 5]] as const) if (Math.floor(t * 8 + r) % 3) put(c, r, w, 1, MIST)
      return true
    }
    case 'skate': {
      // 얼음판 + 스케이트 날 + 지나간 자국
      E(-4, 10, 26, 1, ICE)
      put(4, 9, 4, 1, HANDLE)
      put(11, 9, 4, 1, HANDLE)
      for (let i = 0; i < 3; i++) if ((Math.floor(t * 6) + i) % 3) E(-3 + i * 9, 10, 4, 1, WHITE)
      if (A > 0) for (const [c, r] of [[1, 2], [17, 1], [0, 6], [18, 6]]) put(c, r, 1, 1, Math.floor(t * 12 + c) % 2 ? WHITE : SKY)
      return true
    }
    case 'snowfall': {
      // 함박눈이 흔들리며 내린다. A > 0 = 한 송이가 머리에 앉음
      for (let i = 0; i < 12; i++) {
        const fall = (q(t) * 2.6 + i * 3.1) % 19
        const r = Math.round(-10 + fall)
        const c = ((i * 11) % 27) - 4 + Math.round(Math.sin(t * 1.6 + i * 1.7) * 1.4)
        if (c >= 1 && c <= 16 && r >= -2) continue
        if (i % 3 === 0) {
          for (const [dc, dr] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) put(c + dc, r + dr, 1, 1, SNOW)
        } else put(c, r, 1, 1, i % 2 ? SNOW : SNOW_D)
      }
      if (A > 0) {
        U(8, -1, 3, 1, SNOW)
        U(9, -2, 1, 1, SNOW)
      }
      return true
    }
    case 'bungeo': {
      // 붕어빵: A = 베어 문 횟수(0~2). 입 쪽(왼쪽)부터 없어진다 + 김
      const cut = Math.round(A) * 2
      // 베어 문 만큼 당겨 쥔다 (손에서 떨어져 뜨지 않게)
      const c0 = 16 - cut
      const r0 = ay - 2
      const T = '#E0A050'
      const D = '#B57730'
      const cells: [number, number, number, number, string][] = [
        [0, 1, 1, 2, T], [1, 0, 1, 4, T], [2, 0, 1, 4, T], [3, 0, 1, 4, T], [4, 1, 1, 2, T], [5, 0, 1, 4, T], [6, 0, 1, 1, T], [6, 3, 1, 1, T],
      ]
      for (const [c, r, w, h, col] of cells) if (c >= cut) H(c0 + c, r0 + r, w, h, col)
      if (cut === 0) H(c0 + 1, r0 + 1, 1, 1, DARK)
      if (cut <= 2) H(c0 + 3, r0 + 1, 1, 2, D)
      H(c0 + 5, r0 + 1, 1, 2, D)
      if (cut > 0) H(c0 + cut, r0 + 1, 1, 2, '#6B3A2A')
      for (let i = 0; i < 2; i++) {
        const k = (t * 0.7 + i / 2) % 1
        if (k < 0.8) H(c0 + 3 + i * 2 + Math.round(Math.sin(k * 6 + i)), r0 - 1 - Math.round(k * 4), 1, 1, MIST)
      }
      return true
    }
    case 'gift': {
      // 선물 상자: A = 0 닫힘 · 0~1 뚜껑이 날아가고 별이 떠오름. 흔들 땐 t 로 덜컥
      const j = A <= 0 && t > 0 ? (Math.floor(t * 14) % 2 ? 1 : 0) : 0
      G(17 + j, 6, 7, 4, SKY)
      G(20 + j, 6, 1, 4, YELLOW)
      if (A <= 0) {
        G(16 + j, 5, 9, 1, '#6AA5CF')
        G(20 + j, 5, 1, 1, YELLOW)
        G(18 + j, 4, 2, 1, YELLOW)
        G(21 + j, 4, 2, 1, YELLOW)
        G(20 + j, 3, 1, 2, GOLD)
      } else {
        const lid = Math.min(1, A * 1.6)
        G(Math.round(20 + lid * 5), Math.round(5 - Math.sin(lid * Math.PI) * 7 + lid * 4), 6, 1, '#6AA5CF')
        const y = Math.round(5 - back(Math.min(1, A * 1.8), 1.4) * 10)
        // 떠오르는 큰 별
        G(20, y - 2, 1, 1, YELLOW)
        G(18, y - 1, 5, 1, YELLOW)
        G(19, y, 3, 1, YELLOW)
        G(19, y + 1, 1, 1, YELLOW)
        G(21, y + 1, 1, 1, YELLOW)
        G(20, y - 1, 1, 1, WHITE)
        const cols = [HEART, SKY, GREEN, PINK, WHITE, YELLOW]
        if (A < 0.9)
          for (let i = 0; i < 6; i++) {
            const a = -Math.PI * (0.12 + i * 0.152)
            G(Math.round(20 + Math.cos(a) * A * 9), Math.round(4 + Math.sin(a) * A * 9 + A * A * 4), 1, 1, cols[i])
          }
      }
      return true
    }
    case 'bell': {
      // 손에 매단 종(빨간 리본): A = ±1 흔들림, 바깥으로 갈 때 소리 선 + 떠오르는 음표
      const c = 18 + Math.round(A)
      H(17, ay, 5, 1, RED)
      H(18, ay - 1, 1, 1, RED)
      H(20, ay - 1, 1, 1, RED)
      H(19, ay, 1, 1, RED_D)
      H(c, ay + 1, 3, 3, GOLD)
      H(c, ay + 1, 1, 2, '#FFE9A0')
      H(c - 1, ay + 4, 5, 1, GOLD_D)
      H(c + 1 + Math.round(A), ay + 5, 1, 1, YELLOW)
      // 울리는 쪽으로 소리 선
      const s = A > 0 ? c + 5 : c - 3
      if (A > 0) for (const r of [1, 3]) H(s, ay + r, 1, 1, WHITE)
      for (let i = 0; i < 2; i++) {
        const k = (t * 0.55 + i / 2) % 1
        if (k > 0.85) continue
        const nc = 3 + i * 5 + Math.round(Math.sin(k * 5 + i) * 1.2)
        const nr = Math.round(-3 - k * 6)
        U(nc + 1, nr - 3, 1, 4, i ? SKY : YELLOW)
        U(nc + 2, nr - 3, 1, 1, i ? SKY : YELLOW)
        U(nc, nr, 2, 1, i ? SKY : YELLOW)
      }
      return true
    }
    case 'bigsky': {
      // A = 0 보름달 · 1, 2 새해 첫 해 (햇살 두 장면). t = 떠오른 정도 0~1 (몸 앞쪽 위로)
      const cy = Math.round(8 - t * 13)
      const cx = 23
      if (A) {
        disc((c, r, w, h, col) => r <= 9 && E(c, r, w, h, col), cx, cy, 4.5, '#FF8A4C')
        disc((c, r, w, h, col) => r <= 9 && E(c, r, w, h, col), cx, cy, 3.5, '#FFC04D')
        if (t > 0.75)
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4
            const R = A === 2 ? 8 : 7
            E(Math.round(cx + Math.cos(a) * R), Math.round(cy + Math.sin(a) * R), 1, 1, YELLOW)
          }
        E(16, 9, 14, 1, 'rgba(255,170,110,0.5)')
      } else {
        disc((c, r, w, h, col) => r <= 9 && E(c, r, w, h, col), cx, cy, 4.5, '#FFE9A0')
        if (cy < 6) {
          // 달 토끼 그림자: 귀 둘 · 몸
          E(cx - 2, cy - 3, 1, 2, '#E0BC58')
          E(cx, cy - 3, 1, 2, '#E0BC58')
          E(cx - 2, cy - 1, 3, 2, '#E0BC58')
          E(cx - 1, cy + 1, 4, 2, '#E0BC58')
        }
      }
      return true
    }
    case 'butterfly': {
      // 나비: A = 0 날아다님 · 1 머리에 앉음
      const open = Math.floor(t * (A ? 3 : 9)) % 2 === 0
      const c = A ? 9 : Math.round(15 + Math.sin(t * 1.9) * 7)
      const r = A ? -2 + hd : Math.round(-4 + hd + Math.sin(t * 3.7) * 2.4)
      put(c, r - 1, 1, 3, '#A8703F')
      const w = open ? 2 : 1
      put(c - w, r - 2, w, 2, PINK)
      put(c + 1, r - 2, w, 2, PINK)
      put(c - w, r, w, 1, '#FFC2D4')
      put(c + 1, r, w, 1, '#FFC2D4')
      if (open) for (const d of [-2, 2]) put(c + d, r - 2, 1, 1, YELLOW)
      if (!A) for (let i = 1; i <= 3; i++) put(Math.round(15 + Math.sin(t * 1.9 - i * 0.35) * 7), Math.round(-3 + hd + Math.sin(t * 3.7 - i * 0.6) * 2.4), 1, 1, 'rgba(255,255,255,0.35)')
      return true
    }
    case 'melon': {
      // 수박 한 쪽: A = 베어 문 횟수(0~3), t ≥ 0 이면 씨를 퉤 뱉는다
      const r0 = ay - 3
      const n = Math.round(A)
      const top = [[3, 2], [2, 4], [1, 6], [0, 8]]
      top.forEach(([c, w], i) => {
        const cut = i < 3 ? Math.max(0, n * 2 - (3 - i)) : Math.max(0, n * 2 - 2)
        if (w - cut > 0) H(15 + c + cut, r0 + i, w - cut, 1, '#FF6B62')
      })
      for (const [c, r] of [[3, 2], [5, 1], [5, 3], [6, 2]]) if (c > n * 2) H(15 + c, r0 + r, 1, 1, DARK)
      H(15, r0 + 4, 8, 1, '#DDF2C0')
      H(15, r0 + 5, 8, 1, GREEN_D)
      if (t >= 0)
        for (let i = 0; i < 3; i++) {
          const k = t * 1.5 - i * 0.22
          if (k > 0 && k < 1) put(Math.round(17 + k * 12), Math.round(4 - Math.sin(k * Math.PI * 0.8) * 5 + k * 5), 1, 1, i % 2 ? WHITE : '#6B4A3A')
        }
      return true
    }
    case 'fan': {
      // 선풍기: 도는 날개 + 이쪽으로 부는 바람 선
      disc(G, 21, 1, 4.5, '#C9D2DE')
      disc(G, 21, 1, 3.5, '#8FB6DD')
      const s = Math.floor(t * 14) % 2
      for (const [dc, dr] of s ? [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, 0], [1, 0], [0, -1], [0, 1]] : [[-2, -2], [2, 2], [2, -2], [-2, 2], [-1, -1], [1, 1], [1, -1], [-1, 1]]) G(21 + dc, 1 + dr, 1, 1, WHITE)
      G(21, 1, 1, 1, RED)
      G(21, 6, 1, 3, '#C9D2DE')
      G(19, 9, 5, 1, '#8892A6')
      for (let i = 0; i < 6; i++) {
        const k = (q(t, 16) * 1.8 + i * 0.37) % 1
        const c = Math.round(15 - k * 20)
        const r = -3 + i * 2
        if (c >= 2 && c <= 14 && r >= 0) continue
        put(c, r, 2, 1, MIST)
      }
      return true
    }
    case 'lantern': {
      // 호박등: A = 0 꺼짐 · 1 켜짐(일렁임) · 1~2 꼬마 유령이 뿅
      const on = A > 0
      const fl = Math.floor(t * 9) % 3
      G(18, 5, 6, 1, '#F2913D')
      G(17, 6, 8, 3, '#F2913D')
      G(18, 9, 6, 1, '#D9742A')
      G(20, 4, 2, 1, GREEN)
      const lit = on ? (fl ? '#FFE98A' : YELLOW) : '#7A3E1C'
      G(18, 6, 2, 1, lit)
      G(22, 6, 2, 1, lit)
      for (const c of [18, 20, 22]) G(c, 8, 1, 1, lit)
      G(19, 7, 1, 1, on ? '#F2913D' : '#D9742A')
      for (const c of [19, 21, 23]) G(c, 8, 1, 1, on ? '#FFC04D' : '#D9742A')
      if (on) for (const [c, r] of [[15, 6], [26, 6], [16, 4], [25, 4]]) if ((fl + c) % 3) G(c, r, 1, 1, 'rgba(255,214,107,0.6)')
      if (A > 1) {
        const k = Math.min(1, A - 1)
        const y = Math.round(3 - back(k, 1.6) * 8)
        const c = 19 + (Math.floor(t * 4) % 2)
        G(c + 1, y, 3, 1, WHITE)
        G(c, y + 1, 5, 3, WHITE)
        for (const d of [0, 2, 4]) G(c + d, y + 4, 1, 1, WHITE)
        G(c + 1, y + 2, 1, 1, DARK)
        G(c + 3, y + 2, 1, 1, DARK)
      }
      return true
    }
    default:
      return false
  }
}

/** 계절 몸짓의 t초 째 모습. T = 몸짓 길이 */
export function movePose3(m: ClawdMove3, t: number, seed: number, T: number): { pose: ClawdPose; lift: number } {
  const u = Math.min(1, t / T)
  const tick = (hz: number) => Math.floor(t * hz) % 2 === 1
  const blink = (t + seed * 0.37) % 3.4 < 0.13
  switch (m) {
    case 'snowfight':
    case 'snowback':
      return snowPose(m === 'snowback' ? 1 : 0, t, blink)
    case 'sled': {
      // 밀려 나가다(뒤로 젖힘) 둔덕에서 폴짝, 착지하며 만세
      const h = hop(seg(u, 0.42, 0.72), 0.16)
      const jump = u > 0.42 && u < 0.72
      return {
        pose: {
          armF: 1, armB: u > 0.42 && u < 0.9 ? 2 : 0, look: 1, eyes: u > 0.42 ? 'happy' : 'open', blink: u < 0.42 && blink,
          dx: -2 + ease(seg(u, 0, 0.3)) * 4 - ease(seg(u, 0.8, 1)) * 2 + (tick(18) ? 0.08 : -0.08), lean: -0.5 + (jump ? 0.3 : 0),
          sy: jump ? h.sy : 1, extra: 'sled', extraT: t,
        },
        lift: jump ? h.lift : 0,
      }
    }
    case 'skate': {
      // 좌우로 미끄러지다 가운데서 빙그르르, 두 팔 벌려 마무리
      if (u > 0.5 && u < 0.78) {
        const k = seg(u, 0.5, 0.78)
        return { pose: { sx: Math.cos(ease(k) * Math.PI * 4), armF: 2, armB: 2, eyes: 'happy', extra: 'skate', extraT: t, extraA: 1 }, lift: 0 }
      }
      if (u >= 0.78) return { pose: { armF: 1, armB: 1, eyes: 'wink', lean: 0.2, legs: [1, 0, 0, 0], extra: 'skate', extraT: t }, lift: 0 }
      const s = Math.sin(seg(u, 0, 0.5) * Math.PI * 2)
      const v = Math.cos(seg(u, 0, 0.5) * Math.PI * 2)
      return { pose: { dx: s * 2.6, lean: v * 0.7, legs: v > 0 ? [1, 0, 1, 0] : [0, 1, 0, 1], armF: v > 0 ? 1 : 0, armB: v > 0 ? 0 : 1, look: v > 0 ? 1 : -1, blink, extra: 'skate', extraT: t }, lift: 0 }
    }
    case 'firstsnow':
      return {
        pose: { armF: u > 0.2 ? 1 : 0, armB: u > 0.2 ? 1 : 0, lookUp: u < 0.62, eyes: u > 0.62 ? 'happy' : u < 0.16 ? 'wide' : 'open', blink: u < 0.62 && blink, blush: u > 0.62, lean: Math.sin(t * 1.6) * 0.2, extra: 'snowfall', extraT: t, extraA: u > 0.62 ? 1 : 0 },
        lift: 0,
      }
    case 'bungeo': {
      // 호호 불고 → 한 입 → 뜨거워서 발 동동 → 한 입 → 볼이 발그레
      const bites = u < 0.36 ? 0 : u < 0.72 ? 1 : 2
      const biting = (u > 0.33 && u < 0.4) || (u > 0.69 && u < 0.76)
      const hot = u > 0.42 && u < 0.6
      return {
        pose: {
          armF: biting ? 2 : 1, look: 1, bend: biting ? 0.4 : 0, eyes: u < 0.3 ? (tick(1.6) ? 'closed' : 'open') : hot ? 'wide' : biting ? 'closed' : 'happy', blush: u > 0.78,
          legs: hot ? (tick(9) ? [1, 0, 1, 0] : [0, 1, 0, 1]) : undefined, sy: 1 + (u > 0.78 ? Math.abs(Math.sin(t * Math.PI * 4)) * 0.03 : 0), extra: 'bungeo', extraT: t, extraA: bites,
        },
        lift: 0,
      }
    }
    case 'gift': {
      // 귀 대고 흔들어 보고 → 두근두근 → 펑!
      if (u < 0.32) return { pose: { armF: 1, look: 1, bend: 0.5, eyes: 'open', blink, extra: 'gift', extraT: t, extraA: 0 }, lift: 0 }
      if (u < 0.46) return { pose: { armF: 0, armB: 0, sy: 0.93, look: 1, eyes: 'wide', dx: tick(20) ? 0.08 : -0.08, extra: 'gift', extraT: 0, extraA: 0 }, lift: 0 }
      const k = seg(u, 0.46, 0.8)
      return { pose: { armF: 2, armB: 2, look: k < 0.5 ? 1 : 0, eyes: k < 0.25 ? 'wide' : 'star', extra: 'gift', extraT: t, extraA: Math.max(0.02, k) }, lift: Math.abs(Math.sin(seg(u, 0.5, 1) * Math.PI * 3)) * 0.07 }
    }
    case 'carol': {
      const b = Math.floor(t * 4)
      return { pose: { armF: 2, armB: b % 2 ? 1 : 0, eyes: b % 8 > 5 ? 'closed' : 'happy', lean: b % 2 ? 0.25 : -0.25, sy: 1 - (t * 4 % 1 < 0.25 ? 0.04 : 0), extra: 'bell', extraT: t, extraA: b % 2 ? 1 : -1 }, lift: 0 }
    }
    case 'sunrise': {
      const up = ease(seg(u, 0.05, 0.6))
      const yay = u > 0.66
      return { pose: { look: 1, lookUp: up > 0.5 && !yay, armF: yay ? 2 : 0, armB: yay ? 2 : 0, eyes: yay ? 'happy' : 'open', blink: !yay && blink, extra: 'bigsky', extraT: up, extraA: tick(4) ? 2 : 1 }, lift: yay ? Math.abs(Math.sin(seg(u, 0.66, 1) * Math.PI * 2)) * 0.08 : 0 }
    }
    case 'moon': {
      const up = ease(seg(u, 0.03, 0.45))
      const wish = u > 0.52 && u < 0.84
      return { pose: { look: 1, lookUp: !wish && u < 0.52, armF: wish ? 1 : 0, armB: wish ? 1 : 0, bend: wish ? 0.35 : 0, eyes: wish ? 'closed' : u >= 0.84 ? 'happy' : 'open', blink: !wish && blink, blush: u >= 0.84, extra: 'bigsky', extraT: up, extraA: 0 }, lift: 0 }
    }
    case 'trim': {
      // 방울을 들어 보고 → 움츠렸다 → 폴짝 뛰며 던지고 → 가지에 걸리면 손뼉 (날아가는 방울은 무대가 그린다)
      if (t < TRIM_THROW - 0.45) return { pose: { look: 1, armF: 1, eyes: tick(2) ? 'happy' : 'open', extra: 'bauble', extraT: t, extraA: seed }, lift: 0 }
      if (t < TRIM_THROW - 0.15) return { pose: { look: 1, lookUp: true, armF: 0, sy: 0.88, extra: 'bauble', extraT: t, extraA: seed }, lift: 0 }
      const j = seg(t, TRIM_THROW - 0.15, TRIM_THROW + 0.35)
      if (j < 1) return { pose: { look: 1, lookUp: true, armF: 2, eyes: 'open', extra: t < TRIM_THROW ? 'bauble' : undefined, extraT: t, extraA: seed }, lift: Math.sin(j * Math.PI) * 0.26 }
      if (t < TRIM_LAND) return { pose: { look: 1, lookUp: true, armF: 1, armB: 1, eyes: 'wide' }, lift: 0 }
      return { pose: { look: 1, armF: tick(7) ? 2 : 1, armB: tick(7) ? 1 : 2, eyes: 'happy' }, lift: Math.abs(Math.sin((t - TRIM_LAND) * Math.PI * 2.2)) * 0.09 }
    }
    case 'treegaze':
      // 우와 → 두 손 모으고 살랑살랑
      if (u < 0.4) return { pose: { look: 1, lookUp: true, eyes: u < 0.14 ? 'wide' : 'open', blink: u >= 0.14 && blink, armF: 1, armB: u < 0.14 ? 1 : 0 }, lift: u < 0.14 ? Math.sin((u / 0.14) * Math.PI) * 0.08 : 0 }
      return { pose: { look: 1, eyes: 'happy', blush: true, armF: -1, armB: -1, lean: Math.sin(t * Math.PI * 1.1) * 0.4, extra: u > 0.5 ? 'heart' : undefined, extraT: seg(u, 0.5, 1) }, lift: 0 }
    case 'butterfly': {
      // 눈으로 좇다 폴짝 → 머리에 살포시 앉으면 숨죽이고 웃음
      if (u > 0.66) return { pose: { eyes: 'happy', blush: true, armF: -1, armB: -1, sy: 1 + Math.sin(t * 2) * 0.01, extra: 'butterfly', extraT: t, extraA: 1 }, lift: 0 }
      const h = hop(seg(u, 0.36, 0.58), 0.13)
      const j = u > 0.36 && u < 0.58
      return { pose: { look: Math.sin(t * 1.9) > -0.3 ? 1 : -1, lookUp: true, armF: j ? 2 : 1, blink, sy: j ? h.sy : 1, sx: j ? h.sx : 1, dust: j ? h.dust : undefined, extra: 'butterfly', extraT: t, extraA: 0 }, lift: j ? h.lift : 0 }
    }
    case 'watermelon': {
      // 아삭 세 입, 볼이 볼록 → 씨를 퉤퉤퉤
      const bites = u < 0.16 ? 0 : u < 0.36 ? 1 : u < 0.56 ? 2 : 3
      const biting = [0.13, 0.33, 0.53].some((b) => u > b && u < b + 0.06)
      const spit = u > 0.7
      return {
        pose: { armF: biting ? 2 : 1, look: 1, bend: biting ? 0.4 : spit && u < 0.86 ? 0.5 : 0, eyes: spit ? (u < 0.86 ? 'closed' : 'happy') : biting ? 'closed' : bites ? 'happy' : 'open', blush: bites >= 2, sy: 1 + (!spit && bites && !biting ? Math.abs(Math.sin(t * Math.PI * 5)) * 0.035 : 0), extra: 'melon', extraT: spit ? t - 0.7 * T : -1, extraA: bites },
        lift: 0,
      }
    }
    case 'fan':
      // 바람 앞에서 아아~ : 뒤로 살짝 밀리며 떨린다
      return { pose: { look: 1, armF: 1, armB: 1, eyes: u < 0.15 ? 'open' : u > 0.82 ? 'happy' : 'closed', lean: -(0.6 + (tick(12) ? 0.12 : 0)) * ease(seg(u, 0.05, 0.2)), dx: tick(20) && u > 0.2 && u < 0.8 ? 0.07 : 0, extra: 'fan', extraT: t }, lift: 0 }
    case 'lantern': {
      // 불을 붙이면 환해지고, 꼬마 유령이 뿅 → 깜짝 → 같이 인사
      if (u < 0.3) return { pose: { armF: tick(5) ? 1 : 0, look: 1, bend: 0.4, blink, extra: 'lantern', extraT: t, extraA: 0 }, lift: 0 }
      if (u < 0.52) return { pose: { armF: 0, look: 1, eyes: 'happy', extra: 'lantern', extraT: t, extraA: 1 }, lift: 0 }
      const boo = u < 0.7
      return {
        pose: { armF: boo ? 2 : tick(5) ? 2 : 1, armB: boo ? 2 : 0, look: 1, lean: boo ? -0.4 : 0, eyes: boo ? 'wide' : 'happy', extra: 'lantern', extraT: t, extraA: 1 + seg(u, 0.52, 0.64) },
        lift: boo ? Math.sin(seg(u, 0.52, 0.62) * Math.PI) * 0.1 : 0,
      }
    }
    case 'letter':
      // 장면은 clawdRich.ts 가 그린다. 여기는 촘촘한 장면을 못 그리는 자벌레 몫: 선물 상자로 대신한다
      return { pose: { armF: tick(6) ? 2 : 1, armB: tick(6) ? 1 : 2, look: 1, eyes: u > 0.5 ? 'happy' : 'open', blink, extra: 'gift', extraT: u }, lift: 0 }
  }
}

/** 눈싸움 (role 0 = 먼저 던짐, 1 = 맞고 받아침). 시간표는 SNOW_THROW · SNOW_HIT */
function snowPose(role: 0 | 1, t: number, blink: boolean): { pose: ClawdPose; lift: number } {
  const X = { extra: 'snowball' as const, extraT: t, extraA: role }
  const throwAt = SNOW_THROW[role]
  const landAt = SNOW_HIT[role]
  const hitAt = SNOW_HIT[1 - role]
  const since = t - hitAt
  // 맞음: 뒤로 휘청 → 도리도리
  if (since >= 0 && since < 0.3) return { pose: { ...X, eyes: 'closed', lean: -0.9 * (1 - since / 0.3) - 0.2, sy: 0.92, armF: 1, armB: 1 }, lift: 0 }
  if (since >= 0.3 && since < 0.62) return { pose: { ...X, eyes: 'closed', sy: 0.96, armF: -1, armB: -1 }, lift: 0 }
  if (role === 0 && since >= 0.62 && since < 1.05) {
    const s = Math.floor(t * 18) % 2 ? 0.4 : -0.4
    return { pose: { ...X, eyes: 'closed', dx: s * 0.7, lean: s }, lift: 0 }
  }
  // 눈 뭉치기 → 뒤로 젖혔다 → 던지기
  if (t >= throwAt - 0.95 && t < throwAt - 0.45 && (role === 0 || since > 0)) return { pose: { ...X, look: 1, bend: 0.9, sy: 0.9, armF: Math.floor(t * 10) % 2 ? -1 : 0, armB: -1, eyes: role ? 'open' : 'happy' }, lift: 0 }
  if (t >= throwAt - 0.45 && t < throwAt) return { pose: { ...X, look: 1, armF: 2, lean: -0.8 * ease(seg(t, throwAt - 0.45, throwAt - 0.12)), legs: [0, 0, 0, 1], eyes: 'open' }, lift: 0 }
  if (t >= throwAt && t < landAt) return { pose: { ...X, look: 1, armF: 1, bend: 1.1 * (1 - seg(t, throwAt + 0.15, landAt)), eyes: 'open' }, lift: 0 }
  // 명중: 깔깔 웃으며 통통
  if (t >= landAt && (role === 1 || t < hitAt - 0.4)) return { pose: { ...X, armF: Math.floor(t * 6) % 2 ? 2 : 1, armB: Math.floor(t * 6) % 2 ? 1 : 2, eyes: 'happy' }, lift: Math.abs(Math.sin((t - landAt) * Math.PI * 2.4)) * 0.08 * (t < landAt + 1.2 ? 1 : 0) }
  // 날아오는 걸 봤다
  if (since < 0 && since > -0.4) return { pose: { ...X, look: 1, eyes: 'wide', armF: 1, armB: 1 }, lift: 0 }
  if (role === 0 && since >= 1.05) return { pose: { ...X, eyes: 'happy', armF: Math.floor(t * 8) % 2 ? 2 : 1 }, lift: 0 }
  // 받아치는 쪽은 처음에 아무것도 모르고 딴청
  return { pose: { ...X, look: role ? (t < 0.6 ? -1 : 0) : 1, blink }, lift: 0 }
}
