/*
 * 마음이 보이는 몸짓 (12/25). 순간마다 다른 몸짓이 나오게 한 벌을 더했다. clawd.ts 가 이어 붙여 쓴다.
 *   맞힘: 주먹 불끈 fist · 끄덕끄덕 nodnod · 에헴 뿌듯 ahem      겨우 맞힘: 휴 다행 phew
 *   틀림: 축 처졌다 으쌰 droop · 머쓱 긁적 scratch · 후유 한숨 exhale
 *   연속 정답: 신나서 발 구르기 fever · 별 따기 starjump · 두구두구 짠 drum
 *   오랜만: 와락 달려오기 runhug · 글썽 반가움 tearjoy · 먼지 털고 준비 dustoff
 *   목표 채움: 결승 테이프 finish · 박 터뜨리기 gourd · 폭죽 구경 firework
 *   기다림: 발 까딱까딱 toetap · 흥얼흥얼 hum · 두리번두리번 lookfor      평소(홈에서 쉴 때): 시계 보기 watch
 * 기다림 몸짓은 재촉으로 보이지 않게 골랐다. 시계 보기는 「빨리 해」로 읽혀서 학습 화면에는 내지 않고 홈에서 쉴 때만 한다.
 * 규격은 docs/char-system.md 6절: 예비는 짧게, 꼭대기와 부딪힌 순간에 잠깐 멈추고, 시작과 끝은 땅에 선 자세.
 * 감정은 한 번 꺾이게 짰다 (굳었다 풀림, 처졌다 일어남, 조마조마하다 터짐). 몸짓 하나가 한 가지 표정으로만 끝나지 않게.
 * 앞뒤는 bend(숙이기)와 fwd(앞으로 나아감)로 적는다. lean 과 dx 는 화면 기준이라 왼쪽을 보면 반대로 간다.
 */
import type { ClawdPose } from './clawd'
import { back, clamp01, ease, hop, seg, twinkle, type Anchors, type Put } from './motionKit'

export type ClawdMove4 =
  | 'fist' | 'nodnod' | 'ahem' | 'phew'
  | 'droop' | 'scratch' | 'exhale'
  | 'fever' | 'starjump' | 'drum'
  | 'runhug' | 'tearjoy' | 'dustoff'
  | 'finish' | 'gourd' | 'firework'
  | 'toetap' | 'hum' | 'lookfor' | 'watch'
export type ClawdExtra4 = 'glint' | 'phewfx' | 'sighpuff' | 'vigor' | 'sparks' | 'catchstar' | 'dusty' | 'tape' | 'gourdfx' | 'fireworkfx' | 'watchfx'

/** 몸짓 길이(초) */
export const CLAWD_MOVES4: Record<ClawdMove4, number> = {
  fist: 1.5, nodnod: 1.5, ahem: 1.9, phew: 2.0,
  droop: 2.4, scratch: 2.0, exhale: 2.0,
  fever: 2.4, starjump: 2.4, drum: 2.2,
  runhug: 2.8, tearjoy: 2.8, dustoff: 2.8,
  finish: 2.8, gourd: 2.8, firework: 3.0,
  toetap: 2.4, hum: 2.6, lookfor: 2.6, watch: 2.6,
}
export const CLAWD_MOVE_NAME4: Record<ClawdMove4, string> = {
  fist: '주먹 불끈',
  nodnod: '끄덕끄덕',
  ahem: '에헴 뿌듯',
  phew: '휴 다행이다',
  droop: '축 처졌다 으쌰',
  scratch: '머쓱 긁적',
  exhale: '후유 한숨',
  fever: '신나서 발 구르기',
  starjump: '별 따기',
  drum: '두구두구 짠',
  runhug: '와락 달려오기',
  tearjoy: '글썽 반가움',
  dustoff: '먼지 털고 준비',
  finish: '결승 테이프 끊기',
  gourd: '박 터뜨리기',
  firework: '폭죽 구경',
  toetap: '발 까딱까딱',
  hum: '흥얼흥얼',
  watch: '시계 보기',
  lookfor: '두리번두리번',
}
export const isFeelMove = (m: string): m is ClawdMove4 => m in CLAWD_MOVES4

/** 어느 순간의 몸짓인가 (고르기 화면과 문서) */
export const FEEL_MOMENTS: { key: string; name: string; when: string; moves: ClawdMove4[] }[] = [
  { key: 'cheer', name: '맞혔을 때', when: '답을 맞힌 바로 뒤', moves: ['fist', 'nodnod', 'ahem'] },
  { key: 'relief', name: '겨우 맞혔을 때', when: '뜻은 알았는데 철자를 틀렸을 때처럼 「겨우」로 맞은 뒤', moves: ['phew'] },
  { key: 'sorry', name: '틀렸을 때', when: '답을 틀린 바로 뒤', moves: ['droop', 'scratch', 'exhale'] },
  { key: 'combo', name: '연속 정답', when: '3연속과 그 뒤 5연속마다', moves: ['fever', 'starjump', 'drum'] },
  { key: 'back', name: '오래 쉬다 돌아왔을 때', when: '사흘 넘게 쉬고 홈을 열었을 때 한 번', moves: ['runhug', 'tearjoy', 'dustoff'] },
  { key: 'goal', name: '목표를 채웠을 때', when: '오늘 첫 판을 끝낸 화면', moves: ['finish', 'gourd', 'firework'] },
  { key: 'wait', name: '기다릴 때', when: '학습 중 25초쯤 답이 없을 때 한 번', moves: ['toetap', 'hum', 'lookfor'] },
  { key: 'any', name: '평소', when: '홈에서 쉴 때 가끔', moves: ['watch'] },
]

const WHITE = '#fff8ea'
const YELLOW = '#FFD66B'
const ORANGE = '#FFB35C'
const GOLD = '#F0B940'
const PINK = '#FF8FB1'
const GREEN = '#7BD88F'
const RED = '#E2504C'
const BLUE = '#7C8CFF'
const SWEAT = '#8fd8ff'
const MIST = 'rgba(255,255,255,0.7)'
const DUST = 'rgba(216,206,188,0.85)'
const HANDLE = '#c9c3b8'
const DARK = '#1b1310'

/** 작은 별 (십자 다섯 칸, 가운데는 흰색) */
const star = (put: Put, c: number, r: number, color = YELLOW) => {
  put(c, r - 1, 1, 1, color)
  put(c - 1, r, 3, 1, color)
  put(c, r + 1, 1, 1, color)
  put(c, r, 1, 1, WHITE)
}

/** 폭죽이 터지는 때(초)와 자리 [때, 칸, 줄(머리 위), 색, 크기]. 뒤, 앞, 머리 위 순서로 점점 크게 */
export const FIREWORK_AT: readonly [number, number, number, string, number][] = [
  [0.95, 0, -4, YELLOW, 3],
  [1.6, 17, -4, PINK, 3],
  [2.15, 9, -7, WHITE, 4],
]
/** 결승 테이프: 뒤로 물러난 칸 수, 달려 나간 칸 수, 테이프 기둥이 선 칸 */
export const TAPE_BACK = 2
export const TAPE_RUN = 4
const TAPE_C = 21
/** 박 터뜨리기: 콩주머니를 던지는 때와 박에 맞는 때(초). 첫 번째는 흔들리기만 하고 두 번째에 열린다 */
export const GOURD_THROW: readonly [number, number][] = [
  [0.45, 0.78],
  [1.06, 1.4],
]

/** 이 벌의 소품. 그렸으면 true */
export function extras4(pose: ClawdPose, put: Put, spot: Anchors): boolean {
  const t = pose.extraT ?? 0
  const A = pose.extraA ?? 0
  const [hx, hy] = spot.hand
  const hd = spot.head
  const up = pose.up ?? 0
  const fwd = pose.fwd ?? 0
  /** 손에 든 것 · 머리 위 · 땅(몸이 뜨거나 앞으로 가도 제자리) */
  const H: Put = (c, r, w, h, color, z) => put(c + hx, r + hy, w, h, color, z)
  const U: Put = (c, r, w, h, color, z) => put(c, r + hd, w, h, color, z)
  const E: Put = (c, r, w, h, color, z) => put(c - fwd, r + up, w, h, color, z)
  /** 앞팔 윗줄 */
  const ay = 4 - (pose.armF ?? (pose.cheer ? 2 : (pose.wave ?? 0)))
  switch (pose.extra as ClawdExtra4) {
    case 'glint':
      // 반짝 한 번: A = 0 쥔 주먹 위 · 1 머리 앞쪽 위
      if (A) twinkle(U, 16, -2, t)
      else twinkle(H, 18, ay - 2, t)
      return true
    case 'phewfx': {
      // 이마에서 땀 한 방울이 포물선으로 튀고, 입김이 앞으로 퍼진다
      if (t < 0.7) {
        const k = t / 0.7
        U(Math.round(14 + k * 5), Math.round(0 - Math.sin(k * Math.PI) * 3 + k * 2), 1, k < 0.5 ? 2 : 1, SWEAT)
      }
      if (t > 0.25) {
        const k = seg(t, 0.25, 1)
        const c = Math.round(17 + k * 3)
        H(c, 5, k < 0.5 ? 2 : 1, 1, MIST)
        if (k > 0.3 && k < 0.85) H(c + 2, 4, 1, 1, MIST)
      }
      return true
    }
    case 'sighpuff': {
      // 한숨: 입김 뭉치가 앞 아래로 흘러가며 흩어진다 (세 장면)
      const c = Math.round(16 + t * 4)
      const r = Math.round(4 + t * 2)
      if (t < 0.34) H(c, r, 2, 1, MIST)
      else if (t < 0.7) {
        H(c, r, 3, 1, MIST)
        H(c + 1, r - 1, 2, 1, MIST)
      } else if (t < 0.95) {
        H(c, r, 1, 1, MIST)
        H(c + 3, r - 1, 1, 1, MIST)
        H(c + 2, r + 1, 1, 1, MIST)
      }
      return true
    }
    case 'vigor': {
      // 으쌰: 머리 양옆 위로 짧은 줄 (가까이 → 멀리)
      if (t >= 1) return true
      const d = t < 0.5 ? 0 : 1
      U(1 - d, -1 - d, 1, 1, WHITE)
      U(0 - d, -2 - d, 1, 1, WHITE)
      U(16 + d, -1 - d, 1, 1, WHITE)
      U(17 + d, -2 - d, 1, 1, WHITE)
      U(8, -3 - d, 2, 1, WHITE)
      return true
    }
    case 'sparks':
      // 발밑에서 튀어 오르는 불씨 여섯 (양옆으로 번갈아)
      for (let i = 0; i < 6; i++) {
        const k = (t * 1.7 + i / 6) % 1
        if (k > 0.85) continue
        const left = i % 2 === 0
        const c = (left ? 1 - (i >> 1) : 16 + (i >> 1)) + Math.round(Math.sin(k * 6 + i) * 0.6)
        E(c, 9 - Math.round(k * 7), 1, 1, k < 0.45 ? YELLOW : ORANGE)
      }
      return true
    case 'catchstar':
      // A = 0 하늘에 떠 있는 별(제자리에서 깜빡) · 1 손에 잡힌 별 · 2 번쩍 든 별과 반짝
      if (A < 1) {
        star(E, 16, -6 + (Math.floor(t * 3) % 2 ? 0 : -1))
        if (Math.floor(t * 6) % 3 === 0) E(18, -8, 1, 1, WHITE)
      } else {
        star(H, 16, ay - 2)
        if (A >= 2) {
          twinkle(H, 19, ay - 4, (t * 1.6) % 1.3)
          twinkle(H, 13, ay - 5, (t * 1.6 + 0.6) % 1.3)
        }
      }
      return true
    case 'dusty':
      // A = 0 머리에 내려앉은 먼지 · 1 털려 나가는 먼지 (양옆과 위로, 세 장면)
      if (!A) {
        U(5, -1, 2, 1, DUST)
        U(10, -1, 1, 1, DUST)
        U(13, -1, 2, 1, DUST)
      } else if (t < 0.95) {
        const d = Math.round(t * 4)
        const r = Math.round(1 - t * 3)
        U(2 - d, r, t < 0.5 ? 2 : 1, 1, DUST)
        U(15 + d, r, t < 0.5 ? 2 : 1, 1, DUST)
        U(8, -2 - d, t < 0.5 ? 2 : 1, 1, DUST)
        if (t > 0.3) {
          U(1 - d, r - 2, 1, 1, DUST)
          U(17 + d, r - 2, 1, 1, DUST)
        }
      }
      return true
    case 'tape': {
      // 결승 테이프: 앞에 선 기둥과 바둑무늬 띠. A = 0 팽팽함 · 그 뒤 = 끊겨 날림 (t = 끊긴 뒤 진행 0~1)
      E(TAPE_C, 3, 1, 7, HANDLE)
      E(TAPE_C, 2, 1, 1, GOLD)
      const check = (c: number, r: number, n: number) => {
        for (let i = 0; i < n; i++) {
          E(c + i, r, 1, 1, i % 2 ? WHITE : RED, 1)
          E(c + i, r + 1, 1, 1, i % 2 ? RED : WHITE, 1)
        }
      }
      if (!A) check(TAPE_C - 6, 4, 6)
      else {
        // 기둥 쪽 조각은 아래로 늘어지고, 몸 쪽 조각은 머리 위로 휘날려 뒤로 넘어간다
        const d = Math.min(3, Math.round(t * 5))
        check(TAPE_C - 2, 4 + Math.min(1, d), 2)
        E(TAPE_C - 1, 6 + Math.min(1, d), 1, 1 + d, RED, 1)
        if (t < 1) {
          const c = TAPE_C - 6 - Math.round(t * 12)
          const r = 3 - Math.round(Math.sin(t * Math.PI) * 6)
          E(c, r, 2, 1, RED, 1)
          E(c + 2, r + (t < 0.5 ? 1 : -1), 2, 1, WHITE, 1)
        }
      }
      return true
    }
    case 'gourdfx': {
      // 운동회 박: 머리 위에 매달린 두 쪽짜리 공. 콩주머니가 날아가 맞고, 두 번째에 갈라져 꽃가루와 띠가 쏟아진다 (t = 초)
      const [[, h1], [, h2]] = GOURD_THROW
      /** 머리 위, 몸이 뛰어도 제자리 */
      const W: Put = (c, r, w, h, color, z) => put(c, r + hd + up, w, h, color, z)
      for (const [rel, hit] of GOURD_THROW) {
        const k = seg(t, rel, hit)
        if (k <= 0 || k >= 1) continue
        // 손(앞팔 끝)에서 박까지 살짝 휘어 날아간다
        const [x0, y0, y1] = [16 + hx, 2 + hy + up, -4 + hd + up]
        put(Math.round(x0 + (9 - x0) * k), Math.round(y0 + (y1 - y0) * k - Math.sin(k * Math.PI) * 1.5), 1, 1, ORANGE)
      }
      W(8, -11, 2, 1, HANDLE)
      if (t < h2) {
        const sw = t >= h1 && t < h1 + 0.4 ? (Math.floor((t - h1) * 12) % 2 ? 1 : -1) : 0
        W(7 + sw, -10, 2, 1, RED)
        W(9 + sw, -10, 2, 1, BLUE)
        W(6 + sw, -9, 3, 3, RED)
        W(9 + sw, -9, 3, 3, BLUE)
        W(7 + sw, -6, 2, 1, RED)
        W(9 + sw, -6, 2, 1, BLUE)
        W(7 + sw, -9, 1, 1, WHITE)
        if (t >= h1 && t < h1 + 0.1) W(8, -5, 2, 1, WHITE)
        return true
      }
      // 갈라진 두 쪽이 양옆으로 벌어져 매달려 있다
      const d = seg(t, h2, h2 + 0.18) < 1 ? 1 : 3
      W(8 - d, -10, 1, 1, HANDLE)
      W(9 + d, -10, 1, 1, HANDLE)
      W(6 - d, -10, 2, 1, RED)
      W(5 - d, -9, 3, 3, RED)
      W(6 - d, -6, 2, 1, RED)
      W(10 + d, -10, 2, 1, BLUE)
      W(10 + d, -9, 3, 3, BLUE)
      W(10 + d, -6, 2, 1, BLUE)
      // 가운데서 띠 두 줄이 풀려 내려온다 (머리에 닿기 전까지)
      const len = Math.min(8, 1 + Math.floor(seg(t, h2, h2 + 0.5) * 8))
      for (let i = 0; i < len; i++) {
        const wob = i > 1 && Math.floor(t * 4 + i) % 2 ? 1 : 0
        W(8 - wob, -10 + i, 1, 1, YELLOW)
        W(9 + wob, -10 + i, 1, 1, PINK)
      }
      // 쏟아지는 꽃가루 열두 조각
      const COLORS = [YELLOW, PINK, BLUE, GREEN, WHITE]
      for (let i = 0; i < 12; i++) {
        const k = (t - h2 - i * 0.04) / 1.1
        if (k <= 0 || k >= 1) continue
        const dir = i % 2 ? 1 : -1
        const x = 8.5 + dir * (1 + k * (2 + (i % 6) * 1.5)) + Math.sin(k * 9 + i) * 0.6
        const y = -8 + hd + up + k * k * (17 - hd - up) - Math.sin(Math.min(1, k * 2.2) * Math.PI) * 2
        put(Math.round(x), Math.round(y), 1, 1, COLORS[i % 5])
      }
      return true
    }
    case 'fireworkfx': {
      // 몸 옆 땅에서 쏘아 올린 불꽃이 차례로 터진다 (점 → 십자 → 고리 → 흩어짐). 마지막 것은 머리 위에서 크게
      for (const [at, c, r, color, size] of FIREWORK_AT) {
        const rise = seg(t, at - 0.45, at)
        const side = c < 3 || c > 14
        // 옆에서 쏜 것만 올라가는 줄기를 그린다 (머리 위 것은 몸에 가려 안 보이는 셈)
        if (side && rise > 0 && rise < 1) put(c, Math.round(8 + up + (r + hd - 8 - up) * rise), 1, 2, WHITE)
        const k = seg(t, at, at + 0.8)
        if (k <= 0 || k >= 1) continue
        if (k < 0.18) U(c, r, 1, 1, WHITE)
        else if (k < 0.4) star(U, c, r, color)
        else {
          const d = k < 0.7 ? size - 1 : size
          const dim = k < 0.7 ? color : k < 0.88 ? WHITE : DUST
          const e = Math.max(1, Math.round(d * 0.7))
          for (const [dc, dr] of [[d, 0], [-d, 0], [0, d], [0, -d], [e, e], [-e, e], [e, -e], [-e, -e]]) U(c + dc, r + dr, 1, 1, dim)
          if (size > 3 && k < 0.7) star(U, c, r, YELLOW)
        }
      }
      return true
    }
    case 'watchfx': {
      // 회중시계: 줄 달린 동그란 시계, 초침이 똑딱
      H(17, ay - 1, 1, 1, HANDLE)
      H(17, ay, 3, 3, WHITE)
      H(18, ay - 1, 1, 1, GOLD)
      H(18, ay + 1, 1, 1, DARK)
      H(Math.floor(t * 2) % 2 ? 19 : 18, Math.floor(t * 2) % 2 ? ay + 1 : ay, 1, 1, DARK)
      return true
    }
    default:
      return false
  }
}

/** 이 벌의 자세 */
export function movePose4(m: ClawdMove4, t: number, seed: number, T: number): { pose: ClawdPose; lift: number } {
  const u = Math.min(1, t / T)
  const tick = (hz: number) => Math.floor(t * hz) % 2 === 1
  const blink = (t + seed * 0.37) % 3.4 < 0.13
  switch (m) {
    /* ---------- 맞혔을 때 ---------- */
    case 'fist': {
      // 움츠림(예비) → 한 팔 번쩍, 지나쳤다 돌아옴 → 꼭대기에서 잠깐 반짝 → 다지며 내림
      if (u < 0.16) {
        const a = ease(u / 0.16)
        return { pose: { sy: 1 - 0.1 * a, sx: 1 + 0.05 * a, armF: -1, armB: -1, eyes: 'closed' }, lift: 0 }
      }
      if (u < 0.34) {
        const k = seg(u, 0.16, 0.34)
        return { pose: { armF: k < 0.25 ? 1 : k < 0.75 ? 3 : 2, armB: -1, sy: 1.07 - 0.07 * k, sx: 0.97, eyes: 'happy', bend: -0.3 }, lift: Math.sin(k * Math.PI) * 0.09 }
      }
      if (u < 0.66) return { pose: { armF: 2, armB: -1, eyes: 'happy', bend: -0.3, extra: 'glint', extraT: seg(u, 0.34, 0.6) }, lift: 0 }
      const k = seg(u, 0.66, 1)
      return { pose: { armF: k < 0.55 ? 1 : 0, armB: k < 0.55 ? -1 : 0, eyes: k < 0.8 ? 'happy' : 'open', sy: 1 - Math.abs(Math.sin(k * Math.PI * 2)) * 0.05 * (1 - k) }, lift: 0 }
    }
    case 'nodnod': {
      // 끄덕, 끄덕: 내려갈 땐 빠르게, 바닥에서 잠깐, 올라올 땐 천천히
      const one = (k: number) => (k < 0.22 ? ease(k / 0.22) : k < 0.5 ? 1 : 1 - ease(seg(k, 0.5, 1)))
      const n = u < 0.46 ? one(u / 0.46) : u < 0.92 ? one((u - 0.46) / 0.46) : 0
      return { pose: { bend: 1.1 * n, sy: 1 - 0.07 * n, eyes: u > 0.92 ? 'open' : 'happy', armF: u < 0.92 ? 1 : 0, blush: u > 0.4 && u < 0.92 }, lift: 0 }
    }
    case 'ahem': {
      // 살짝 움츠렸다 가슴을 쭉: 뒤로 젖히고 눈 감고 에헴, 반짝 하나. 끝에 웃으며 제자리
      if (u < 0.12) return { pose: { sy: 1 - 0.06 * ease(u / 0.12) }, lift: 0 }
      if (u < 0.82) {
        const k = seg(u, 0.12, 0.3)
        const rock = u > 0.3 ? Math.sin((u - 0.3) * Math.PI * 4) * 0.12 : 0
        return { pose: { bend: -0.8 * back(k) + rock, sy: 0.94 + 0.12 * back(k), armF: -1, armB: -1, eyes: u < 0.58 ? 'closed' : 'happy', extra: 'glint', extraT: seg(u, 0.36, 0.66), extraA: 1 }, lift: 0 }
      }
      const k = ease(seg(u, 0.82, 1))
      return { pose: { bend: -0.8 * (1 - k), sy: 1.06 - 0.06 * k, eyes: k < 0.7 ? 'happy' : 'open' }, lift: 0 }
    }
    case 'phew': {
      // 조마조마(굳음) → 휴, 어깨가 내려가며 이마를 쓱 → 방긋
      if (u < 0.22) return { pose: { eyes: 'wide', armF: -1, armB: -1, sy: 1.03, dx: tick(22) ? 0.07 : -0.07 }, lift: 0 }
      if (u < 0.66) {
        const k = ease(seg(u, 0.22, 0.34))
        return { pose: { eyes: 'closed', sy: 1.03 - 0.11 * k, bend: 0.3 * k, armF: u > 0.34 ? (tick(5) ? 3 : 2) : 1, extra: 'phewfx', extraT: seg(u, 0.3, 0.66) }, lift: 0 }
      }
      const k = seg(u, 0.66, 0.84)
      return { pose: { eyes: u < 0.95 ? 'happy' : 'open', sy: 0.92 + 0.08 * back(k), armF: u < 0.84 ? 1 : 0, blush: u < 0.95 }, lift: 0 }
    }

    /* ---------- 틀렸을 때 ---------- */
    case 'droop': {
      // 앗 → 축 처짐(잠깐 머묾) → 도리도리 → 더 움츠렸다 으쌰! 두 팔 번쩍
      if (u < 0.1) return { pose: { eyes: 'wide', sy: 1.03 }, lift: 0 }
      if (u < 0.5) {
        const k = ease(seg(u, 0.1, 0.24))
        return { pose: { eyes: u < 0.3 ? 'closed' : 'sleepy', sy: 1.03 - 0.14 * k, bend: 0.9 * k, armF: -1, armB: -1 }, lift: 0 }
      }
      if (u < 0.64) return { pose: { eyes: 'closed', sy: 0.89, bend: 0.5, armF: -1, armB: -1, dx: Math.sin(seg(u, 0.5, 0.64) * Math.PI * 4) * 0.4 }, lift: 0 }
      if (u < 0.72) return { pose: { eyes: 'closed', sy: 0.89 - 0.05 * ease(seg(u, 0.64, 0.72)), sx: 1.05, armF: -1, armB: -1 }, lift: 0 }
      const k = seg(u, 0.72, 0.86)
      const on = u < 0.93
      return { pose: { eyes: 'open', sy: 0.84 + 0.16 * back(k, 2.4), armF: on ? 2 : 0, armB: on ? 2 : 0, extra: on ? 'vigor' : undefined, extraT: seg(u, 0.74, 0.93) }, lift: Math.sin(clamp01(k) * Math.PI) * 0.07 }
    }
    case 'scratch': {
      // 머쓱: 딴 데를 보며 머리를 긁적긁적, 볼이 빨개지고 땀 한 방울 → 헤헤
      if (u < 0.12) return { pose: { eyes: 'wide', look: -1 }, lift: 0 }
      if (u < 0.74) return { pose: { look: -1, blink, armF: tick(7) ? 3 : 2, bend: -0.3, blush: true, extra: 'sweat', sy: 0.98 }, lift: 0 }
      return { pose: { eyes: u < 0.94 ? 'happy' : 'open', armF: u < 0.86 ? 1 : 0, blush: u < 0.94, sy: 1 - Math.abs(Math.sin(seg(u, 0.74, 1) * Math.PI * 2)) * 0.03 }, lift: 0 }
    }
    case 'exhale': {
      // 들이쉬고(키가 커짐, 잠깐 멈춤) → 후유, 어깨가 내려가며 입김 → 고개 들고 제자리
      if (u < 0.3) return { pose: { eyes: 'closed', sy: 1 + 0.06 * ease(clamp01(u / 0.2)), breath: true }, lift: 0 }
      if (u < 0.78) {
        const k = ease(seg(u, 0.3, 0.44))
        return { pose: { eyes: 'closed', sy: 1.06 - 0.16 * k, bend: 0.6 * k, armF: -1, armB: -1, extra: 'sighpuff', extraT: seg(u, 0.32, 0.78) }, lift: 0 }
      }
      const k = seg(u, 0.78, 0.94)
      return { pose: { eyes: u < 0.9 ? 'closed' : 'open', sy: 0.9 + 0.1 * back(k, 1.2), bend: 0.6 * (1 - ease(k)) }, lift: 0 }
    }

    /* ---------- 연속 정답 ---------- */
    case 'fever': {
      // 발 구르기가 점점 빨라지다 폴짝! 발밑에서 불씨가 튄다
      if (u < 0.8) {
        const p = t * 3 + t * t * 1.2
        const s = Math.floor(p) % 2 === 1
        return { pose: { legs: s ? [1, 0, 1, 0] : [0, 1, 0, 1], armF: s ? 2 : 1, armB: s ? 1 : 2, sy: p % 1 < 0.3 ? 0.95 : 1.01, dx: s ? 0.15 : -0.15, eyes: u < 0.4 ? 'happy' : 'star', extra: 'sparks', extraT: t }, lift: 0 }
      }
      const h = hop(seg(u, 0.8, 1), 0.2)
      return { pose: { armF: 2, armB: 2, eyes: 'star', sy: h.sy, sx: h.sx, dust: h.dust, extra: 'sparks', extraT: t }, lift: h.lift }
    }
    case 'starjump': {
      // 올려다봄 → 깊게 움츠림 → 쭉 뛰어 꼭대기에서 별을 잡음(잠깐 멈춤) → 착지 눌림과 먼지 → 별을 번쩍
      if (u < 0.14) return { pose: { lookUp: true, look: 1, armF: 1, extra: 'catchstar', extraT: t }, lift: 0 }
      if (u < 0.24) {
        const a = ease(seg(u, 0.14, 0.24))
        return { pose: { lookUp: true, look: 1, sy: 1 - 0.14 * a, sx: 1 + 0.07 * a, armF: -1, armB: -1, extra: 'catchstar', extraT: t }, lift: 0 }
      }
      if (u < 0.56) {
        const k = seg(u, 0.24, 0.56)
        const got = k >= 0.4
        const lift = (k < 0.4 ? Math.sin((k / 0.4) * (Math.PI / 2)) : k < 0.62 ? 1 : Math.cos(((k - 0.62) / 0.38) * (Math.PI / 2))) * 0.3
        return { pose: { lookUp: !got, look: 1, eyes: got ? 'happy' : 'open', armF: 3, armB: got ? 2 : 0, sy: k < 0.3 ? 1.1 : 1, sx: k < 0.3 ? 0.95 : 1, legs: [1, 1, 1, 1], extra: 'catchstar', extraT: t, extraA: got ? 1 : 0 }, lift }
      }
      if (u < 0.66) {
        const a = seg(u, 0.56, 0.66)
        return { pose: { eyes: 'closed', armF: 2, sy: 0.86 + 0.06 * a, sx: 1.07, dust: a, extra: 'catchstar', extraT: t, extraA: 1 }, lift: 0 }
      }
      const k = seg(u, 0.66, 0.78)
      const on = u < 0.94
      return { pose: { eyes: on ? 'star' : 'open', armF: on ? 3 : 0, armB: u < 0.9 ? 1 : 0, sy: 0.92 + 0.08 * back(k), extra: on ? 'catchstar' : undefined, extraT: t, extraA: 2 }, lift: u > 0.78 && on ? Math.abs(Math.sin(seg(u, 0.78, 0.94) * Math.PI * 2)) * 0.05 : 0 }
    }
    case 'drum': {
      // 두구두구(잔떨림, 팔을 번갈아 다다다) → 숨 멈춤 → 짠! 두 팔 번쩍, 꽃가루
      if (u < 0.5) return { pose: { eyes: 'wide', look: 1, armF: tick(11) ? 1 : 0, armB: tick(11) ? 0 : 1, sy: 0.96, dx: tick(22) ? 0.06 : -0.06 }, lift: 0 }
      if (u < 0.6) return { pose: { eyes: 'closed', armF: -1, armB: -1, sy: 0.9, sx: 1.05 }, lift: 0 }
      const k = seg(u, 0.6, 0.74)
      const on = u < 0.93
      return { pose: { eyes: on ? 'happy' : 'open', armF: on ? 2 : 0, armB: on ? 2 : 0, sy: 0.9 + 0.1 * back(k, 2.4), extra: on ? 'confetti' : undefined, extraT: t }, lift: on ? Math.abs(Math.sin(seg(u, 0.6, 0.93) * Math.PI * 2)) * 0.09 : 0 }
    }

    /* ---------- 오래 쉬다 돌아왔을 때 ---------- */
    case 'runhug': {
      // 어! (눈이 커지며 폴짝) → 와다다 달려옴 → 하트 퐁퐁, 폴짝폴짝 → 제자리로
      const X = 2.2
      if (u < 0.13) return { pose: { eyes: 'wide', look: 1, extra: 'bang' }, lift: Math.sin((u / 0.13) * Math.PI) * 0.07 }
      if (u < 0.4) {
        const k = seg(u, 0.13, 0.4)
        return { pose: { fwd: ease(k) * X, bend: 0.8, legs: tick(10) ? [1, 0, 1, 0] : [0, 1, 0, 1], armF: 2, armB: 2, eyes: 'happy', look: 1 }, lift: 0 }
      }
      if (u < 0.82) {
        const k = seg(u, 0.4, 0.82)
        return { pose: { fwd: X, armF: tick(4) ? 2 : 1, armB: tick(4) ? 1 : 2, eyes: k < 0.5 ? 'heart' : 'happy', blush: true, extra: 'hearts', extraT: t - T * 0.4 }, lift: Math.abs(Math.sin(k * Math.PI * 3)) * 0.07 }
      }
      const k = ease(seg(u, 0.82, 1))
      return { pose: { fwd: X * (1 - k), legs: k < 1 && tick(8) ? [0, 1, 0, 1] : undefined, eyes: k < 0.9 ? 'happy' : 'open', blush: k < 0.9 }, lift: 0 }
    }
    case 'tearjoy': {
      // 어…? (굳음) → 눈물이 글썽, 어깨가 들썩 → 쓱 닦고 → 활짝, 손 흔들기
      if (u < 0.16) return { pose: { eyes: 'wide', look: 1 }, lift: 0 }
      if (u < 0.5) {
        const sob = Math.abs(Math.sin(t * Math.PI * 2.2))
        return { pose: { eyes: 'closed', bend: 0.4, sy: 0.97 - sob * 0.035, armF: -1, armB: -1, extra: 'tears', extraT: t }, lift: 0 }
      }
      if (u < 0.66) return { pose: { eyes: 'closed', armF: tick(6) ? 3 : 2, bend: 0.2 }, lift: 0 }
      const k = seg(u, 0.66, 1)
      return { pose: { eyes: k > 0.92 ? 'open' : 'happy', blush: k <= 0.92, armF: k > 0.92 ? 0 : tick(5) ? 2 : 1 }, lift: k < 0.8 ? Math.abs(Math.sin(k * Math.PI * 2.5)) * 0.06 : 0 }
    }
    case 'dustoff': {
      // 꾸벅꾸벅(머리에 먼지) → 번쩍 → 부르르 털기(먼지가 날림) → 기지개 → 준비 완료
      if (u < 0.22) return { pose: { eyes: 'sleepy', bend: 0.5 + Math.sin(t * 3) * 0.2, sy: 0.97, extra: 'dusty' }, lift: 0 }
      if (u < 0.3) return { pose: { eyes: 'wide', sy: 1.04, extra: 'dusty' }, lift: 0 }
      if (u < 0.56) return { pose: { eyes: 'closed', dx: tick(16) ? 0.3 : -0.3, lean: tick(16) ? 0.3 : -0.3, extra: 'dusty', extraT: seg(u, 0.3, 0.56), extraA: 1 }, lift: 0 }
      if (u < 0.8) {
        const k = seg(u, 0.56, 0.68)
        return { pose: { eyes: 'closed', armF: 2, armB: 2, sy: 1 + 0.1 * back(k), bend: -0.3 }, lift: 0 }
      }
      const on = u < 0.96
      return { pose: { eyes: 'open', armF: on ? 2 : 0, armB: on ? -1 : 0, sy: 1.1 - 0.1 * ease(seg(u, 0.8, 0.9)), extra: on ? 'vigor' : undefined, extraT: seg(u, 0.8, 0.96) }, lift: 0 }
    }

    /* ---------- 목표를 채웠을 때 ---------- */
    case 'finish': {
      // 뒤로 물러나 움츠림(예비) → 다다다 달려 테이프를 끊음 → 두 팔 번쩍, 폴짝폴짝 → 뒷걸음으로 제자리
      const [B, X] = [TAPE_BACK, TAPE_RUN]
      // 가슴이 테이프에 닿는 곳: 몸 앞쪽 끝(14칸)이 테이프 가운데(TAPE_C - 3)를 지날 때
      const cutAt = TAPE_C - 3 - 14
      if (u < 0.14) return { pose: { fwd: -B * ease(u / 0.14), bend: -0.3, look: 1, legs: tick(8) ? [1, 0, 1, 0] : undefined, extra: 'tape' }, lift: 0 }
      if (u < 0.22) return { pose: { fwd: -B, bend: 0.6, sy: 0.93, sx: 1.04, armF: -1, armB: -1, look: 1, extra: 'tape' }, lift: 0 }
      if (u < 0.42) {
        const k = seg(u, 0.22, 0.42)
        const f = -B + (X + B) * k * k
        const done = f >= cutAt
        const since = done ? seg(u, 0.22 + 0.2 * Math.sqrt((cutAt + B) / (X + B)), 0.7) : 0
        return { pose: { fwd: f, bend: 0.9, legs: tick(11) ? [1, 0, 1, 0] : [0, 1, 0, 1], armF: done ? 2 : 0, armB: 1, look: 1, eyes: done ? 'happy' : 'open', extra: 'tape', extraT: since, extraA: done ? 1 : 0 }, lift: 0 }
      }
      const since = seg(u, 0.22 + 0.2 * Math.sqrt((cutAt + B) / (X + B)), 0.7)
      if (u < 0.82) {
        const k = seg(u, 0.42, 0.82)
        return { pose: { fwd: X, armF: 2, armB: 2, eyes: 'happy', extra: 'tape', extraT: since, extraA: 1 }, lift: Math.abs(Math.sin(k * Math.PI * 3)) * 0.09 }
      }
      const k = ease(seg(u, 0.82, 1))
      return { pose: { fwd: X * (1 - k), legs: k < 1 && tick(8) ? [0, 1, 0, 1] : undefined, eyes: 'happy', armF: 0, extra: 'tape', extraT: 1, extraA: 1 }, lift: 0 }
    }
    case 'gourd': {
      // 올려다봄 → 콩주머니 휙(박이 흔들리기만 함) → 어라? → 더 크게 휙 → 펑! 움찔 → 두 팔 번쩍, 꽃가루 속에서 폴짝
      const [[r1, h1], [r2, h2]] = GOURD_THROW
      const fx = { extra: 'gourdfx' as const, extraT: t }
      if (t < r1 - 0.17) return { pose: { lookUp: true, blink, ...fx }, lift: 0 }
      if (t < r1) return { pose: { lookUp: true, armF: -1, bend: -0.5, sy: 0.95, ...fx }, lift: 0 }
      if (t < r1 + 0.15) return { pose: { lookUp: true, armF: 3, bend: 0.4, sy: 1.05, ...fx }, lift: 0 }
      if (t < h1) return { pose: { lookUp: true, armF: 1, ...fx }, lift: 0 }
      if (t < r2 - 0.17) return { pose: { lookUp: true, eyes: 'wide', lean: 0.3, ...fx }, lift: 0 }
      if (t < r2) return { pose: { eyes: 'closed', armF: -1, bend: -0.6, sy: 0.94, ...fx }, lift: 0 }
      if (t < r2 + 0.15) return { pose: { lookUp: true, armF: 3, bend: 0.5, sy: 1.08, sx: 0.97, ...fx }, lift: Math.sin(seg(t, r2, r2 + 0.15) * Math.PI) * 0.06 }
      if (t < h2) return { pose: { lookUp: true, armF: 1, ...fx }, lift: 0 }
      if (t < h2 + 0.3) return { pose: { lookUp: true, eyes: 'wide', sy: 0.93, sx: 1.04, ...fx }, lift: 0 }
      if (u < 0.93) {
        const k = seg(t, h2 + 0.3, T * 0.93)
        return { pose: { eyes: k < 0.5 ? 'happy' : 'star', armF: 2, armB: 2, ...fx }, lift: Math.abs(Math.sin(k * Math.PI * 3)) * 0.08 }
      }
      return { pose: { eyes: 'happy', ...fx }, lift: 0 }
    }
    case 'firework': {
      // 쏘아 올림 → 뒤에서 펑!(움찔, 눈이 커짐) → 앞에서 펑! → 머리 위에서 크게 퍼엉! 두 팔 번쩍, 별 눈으로 폴짝
      const [a1, a2, a3] = [FIREWORK_AT[0][0], FIREWORK_AT[1][0], FIREWORK_AT[2][0]]
      const fx = { extra: 'fireworkfx' as const, extraT: t }
      if (t < a1) return { pose: { lookUp: t > a1 - 0.45, look: t < a1 - 0.45 ? 0 : -1, armF: t < 0.3 ? 1 : 0, blink: blink && t < 0.4, ...fx }, lift: 0 }
      if (t < a1 + 0.2) return { pose: { lookUp: true, look: -1, eyes: 'wide', sy: 0.93, sx: 1.04, ...fx }, lift: 0 }
      if (t < a2) return { pose: { lookUp: true, look: t < a2 - 0.3 ? -1 : 1, eyes: 'happy', armB: 2, ...fx }, lift: 0 }
      if (t < a3) return { pose: { lookUp: true, look: t < a3 - 0.25 ? 1 : 0, eyes: 'happy', armF: 2, armB: t < a3 - 0.25 ? 0 : 1, ...fx }, lift: 0 }
      if (u < 0.94) {
        const k = seg(t, a3, T * 0.94)
        return { pose: { lookUp: k < 0.3, eyes: 'star', armF: 2, armB: 2, ...fx }, lift: Math.abs(Math.sin(k * Math.PI * 3)) * 0.08 }
      }
      return { pose: { eyes: 'happy' }, lift: 0 }
    }

    /* ---------- 기다릴 때 ---------- */
    case 'toetap': {
      // 발끝을 까딱까딱(팔도 같이 톡톡, 고개는 느리게 갸웃), 눈은 옆을 보다가 이쪽을 한번 흘끗
      const beat = (t * 2.6) % 1
      const tap = u < 0.9 && beat < 0.45
      const glance = u > 0.5 && u < 0.72
      return { pose: { legs: tap ? [0, 0, 0, 1] : undefined, look: glance ? 1 : -1, blink, armF: tap ? 0 : -1, armB: -1, lean: Math.sin(t * 2.6) * 0.25, bend: -0.2 }, lift: 0 }
    }
    case 'hum': {
      // 눈을 감고 좌우로 까딱까딱 흥얼거린다. 음표가 하나 떠오르고, 끝에 눈을 뜨며 제자리
      const amp = Math.sin(Math.min(1, u / 0.15) * (Math.PI / 2)) * (u > 0.85 ? 1 - seg(u, 0.85, 1) : 1)
      const sway = Math.sin(t * Math.PI * 1.6)
      return { pose: { lean: sway * 0.45 * amp, eyes: u > 0.9 ? 'open' : 'happy', sy: 1 - Math.abs(sway) * 0.03 * amp, armF: sway > 0.3 ? 1 : 0, armB: sway < -0.3 ? 1 : 0, extra: u > 0.12 && u < 0.88 ? 'note' : undefined, extraT: seg(u, 0.12, 0.88) }, lift: 0 }
    }
    case 'watch': {
      // 시계를 꺼내 들여다봄(고개 숙임, 잠깐 멈춤) → 두리번 → 집어넣고 어깨 한 번 들썩
      if (u < 0.12) return { pose: { armF: 1, look: 1 }, lift: 0 }
      if (u < 0.58) return { pose: { armF: 1, look: 1, bend: 0.6, blink, extra: 'watchfx', extraT: t }, lift: 0 }
      if (u < 0.8) return { pose: { armF: 1, look: u < 0.69 ? -1 : 1, lookUp: true, extra: 'watchfx', extraT: t }, lift: 0 }
      const k = seg(u, 0.8, 1)
      return { pose: { armF: 0, blink, sy: 1 - Math.sin(k * Math.PI) * 0.05 }, lift: 0 }
    }
    case 'lookfor': {
      // 까치발로 앞을 기웃(잠깐 멈춤) → 뒤를 기웃 → 갸웃, 물음표 → 제자리
      if (u < 0.34) {
        const k = back(seg(u, 0, 0.14))
        return { pose: { lean: 0.9 * k, look: 1, legs: [1, 1, 0, 0], sy: 1.03, armF: 1 }, lift: 0 }
      }
      if (u < 0.68) {
        const k = back(seg(u, 0.34, 0.48))
        return { pose: { lean: 0.9 - 1.8 * k, look: -1, legs: [0, 0, 1, 1], sy: 1.03, armB: 1 }, lift: 0 }
      }
      const k = ease(seg(u, 0.68, 0.8))
      return { pose: { lean: -0.9 * (1 - k), look: 0, blink, extra: u < 0.95 ? 'question' : undefined, extraT: seg(u, 0.72, 0.95) }, lift: 0 }
    }
  }
}
