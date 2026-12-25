/*
 * 풍부한 몸짓 (12/23): 몸은 큰 칸 그대로, 소품은 반 칸으로 촘촘히. 몸 전체가 기울고 다리가 따로 뻗고 뒷모습까지 돈다.
 * 사용자가 준 레퍼런스에서 가져온 원리 (그림은 새로 그렸다):
 *   1) 두 가지 크기: 몸 = 한 칸, 모자 · 스케이트 · 눈덩이 = 반 칸에 명암 세 단계
 *   2) 몸짓 하나에 장면이 여럿: 웅크림 → 밀기 → 뻗은 채 오래 미끄러짐 → 거두기 → 뛰어 돌기 → 착지
 *   3) 따라오는 것: 모자 방울은 한 박자 늦게, 날이 긁은 자리에 얼음 가루와 자국
 * 그리는 도구는 src/charkit (판 raster · 열쇠 장면 keys · 효과 fx · 장면 scene). 여기에는 장면만 둔다.
 * 새 몸짓을 더하려면 RICH 에 장면 함수, RICH_SEC 에 길이, RICH_ROOM 에 앞쪽 자리를 적는다 (docs/char-system.md)
 */
import type { ClawdPose, PixelKind } from './clawd'
import { burst, confetti, dust, spark, spray, puff, track } from '../charkit/fx'
import { key, type Key } from '../charkit/keys'
import { xf, type Raster } from '../charkit/raster'
import { drawScene, headOf, type Play } from '../charkit/scene'
import { clamp01, ease, seg } from './motionKit'

/* ---------- 스케이트 ---------- */
export const SKATE_SEC = 6.6
const skate: Play = (t) => {
  // 오른쪽으로 밀고 나감 → 돌아서서 왼쪽으로 → 뛰어서 두 바퀴 → 착지해 미끄러지며 제자리로
  const dx = key(t, [[0.5, 0], [1.0, 2.6, 'in'], [2.1, 6, 'out'], [2.5, 6], [2.9, 4.4, 'in'], [3.8, -4, 'out'], [4.1, -5], [4.85, -4], [5.9, 0, 'out']])
  const left = t >= 2.35 && t < 4.3
  const air = t >= 4.1 && t < 4.85
  const push1 = seg(t, 0.55, 0.95)
  const push2 = seg(t, 2.55, 2.9)
  const land = t - 4.85
  const kick = key(t, [[0.55, 0], [0.7, -14, 'out'], [1.0, 82, 'over'], [1.75, 74], [2.05, 0, 'in'], [2.5, 0], [2.62, -14], [2.92, 80, 'over'], [3.5, 72], [3.8, 0, 'in'], [4.85, 0], [5.15, 84, 'over'], [5.75, 76], [6.0, 0, 'in']])
  const tilt = key(t, [[0.4, 0], [0.65, 9], [1.0, 17, 'over'], [1.75, 13], [2.05, 0], [2.5, 3], [2.62, 9], [2.92, 17, 'over'], [3.5, 13], [3.85, 0], [4.05, 6], [4.2, 0, 'cut'], [4.85, 0], [5.15, 19, 'over'], [5.75, 14], [6.05, 0, 'over']])
  const sy = key(t, [[0.35, 1], [0.6, 0.86], [0.95, 1.04, 'out'], [1.2, 1], [2.45, 1], [2.62, 0.88], [2.9, 1.04, 'out'], [3.1, 1], [3.85, 1], [4.06, 0.78], [4.2, 1.12, 'out'], [4.7, 1.04], [4.85, 1, 'cut'], [4.93, 0.78, 'out'], [5.2, 1.03, 'over'], [5.4, 1]])
  const k = air ? (t - 4.1) / 0.75 : 0
  const up = air ? Math.pow(Math.sin(k * Math.PI), 0.75) * 5 : 0
  // 두 바퀴: 뜰 때 가장 빠르다
  const turn = air ? 0.5 + ease(k) * 1.5 : 0
  const glide = (t > 1.0 && t < 1.85) || (t > 2.95 && t < 3.6) || t > 5.15
  const v = key(t, [[0.5, 0], [0.95, 1, 'in'], [2.0, 0.2, 'out'], [2.55, 0], [2.95, 1, 'in'], [3.8, 0.2, 'out'], [4.1, 0], [4.9, 1, 'cut'], [5.9, 0, 'out']])
  // 방울: 나아가면 뒤로, 뛰면 아래로, 착지하면 앞으로 넘어온다
  const lag: [number, number] = [air ? Math.sin(k * 12) * 1.2 : -v * 0.8 + (land > 0 && land < 0.25 ? 1 : 0), air ? (k < 0.5 ? -0.8 : 0.9) : Math.sin(t * 9) * v * 0.35]
  const tada = t > 6.05
  return {
    dx, up, tilt, sy, rear: kick, front: t > 1.95 && t < 2.35 ? Math.sin(seg(t, 1.95, 2.35) * Math.PI) * -26 : 0, turn, flip: left && !air,
    sx: air ? 0.94 : 1 + (1 - sy) * 0.35, hat: lag, skates: true,
    pose: { armF: tada ? 2 : glide ? 2 : air ? 1 : v > 0.3 ? 1 : 0, armB: tada ? 2 : glide ? 1 : air ? 1 : 0, eyes: tada || t > 5.1 ? 'happy' : t > 3.86 && t < 4.15 ? 'closed' : 'open', blink: t % 2.3 < 0.12, blush: t > 5.1 },
    behind: (g) => {
      if (t > 0.55) track(g, -3, Math.min(dx, 6) + 2, clamp01((t - 1.9) / 1.4))
      if (t > 2.55) track(g, 8, dx - 3, clamp01((t - 3.9) / 1.4))
      if (land > 0) track(g, -7, dx + 2, clamp01((t - 5.9) / 0.8))
      if (t < 0.4) puff(g, 0, 3, t / 0.4, 5)
    },
    ahead: (g) => {
      spray(g, dx - 4, 0.6, -1, push1 < 1 ? push1 : seg(t, 0.9, 1.4), 8)
      spray(g, dx + 4, 0.6, 1, push2 < 1 ? push2 : seg(t, 2.88, 3.3), 8)
      if (land > 0) for (const d of [-1, 1]) spray(g, dx + d * 4, 0.4, d, land / 0.5, 9)
      if (tada) for (const [i, [x, y]] of ([[-8, 11], [8, 13], [9, 6]] as const).entries()) spark(g, x, y, Math.sin(t * 12 + i * 2) > -0.2)
    },
  }
}

/* ---------- 눈사람 만들기 ---------- */
export const SNOWMAN_SEC = 8.2
const HATTOP = ['..kkkkkk..', '..kkkkkk..', '..kggkkk..', '..rrrrrr..', 'kkkkkkkkkk']
const HATTOP_PAL = { k: '#4A4E5C', g: '#767C8E', r: '#E2504C' }
const buildSnowman: Play = (t) => {
  const SX = 13.5 // 눈사람이 서는 자리
  // 굴려서 키우기: 뒤에서 밀고 간다
  const roll = key(t, [[0.45, 0], [2.0, 1]])
  const r1 = 1 + roll * 3
  const ballX = key(t, [[0.45, 4.5], [2.0, SX]])
  const dx = key(t, [[0.45, -4.5], [2.0, 0.5], [2.35, 0]])
  const rolling = t > 0.45 && t < 2.0
  const step = Math.floor(t * 9) % 2
  // 둘째 눈덩이: 머리 위로 번쩍 → 얹기
  const lift2 = key(t, [[2.45, 0], [2.95, 1, 'over'], [3.3, 1], [3.55, 0, 'in']])
  const put2 = seg(t, 3.3, 3.6)
  const put3 = seg(t, 4.2, 4.6)
  const plop = Math.max(0, 1 - Math.abs(t - 3.66) / 0.12) + Math.max(0, 1 - Math.abs(t - 4.66) / 0.12) * 0.7
  const face = [4.95, 5.12, 5.35, 5.55, 5.7]
  const hatIn = seg(t, 5.9, 6.25)
  const hatY = 14.2 + (1 - hatIn * hatIn) * 9 + (t > 6.25 && t < 6.45 ? Math.sin(seg(t, 6.25, 6.45) * Math.PI) * 0.7 : 0)
  const bye = seg(t, 7.6, 8.1)
  const cheer = t > 6.4 && t < 7.5
  const hop2 = Math.abs(Math.sin((t - 6.4) * Math.PI * 2.4))
  const heave = t > 2.45 && t < 3.6
  const toss = t > 3.95 && t < 4.6
  const deco = t > 4.8 && t < 5.85
  return {
    dx, up: cheer ? hop2 * 1.5 : 0,
    tilt: rolling ? 13 + step * 2 : heave ? key(t, [[2.45, 16], [2.95, -9, 'over'], [3.3, -6], [3.6, 12, 'in']]) : toss ? key(t, [[3.95, 0], [4.12, -10], [4.3, 8, 'out'], [4.6, 0]]) : deco ? 5 : 0,
    sy: t < 0.45 ? 0.86 : t > 2.35 && t < 2.6 ? 0.84 : cheer && hop2 < 0.15 ? 0.9 : 1,
    rear: rolling ? (step ? 26 : -12) : 0, front: rolling ? (step ? -12 : 26) : 0,
    hat: [rolling ? -0.5 : cheer ? 0 : -lift2 * 0.6, cheer ? (hop2 > 0.5 ? -0.5 : 0.4) : 0],
    pose: {
      look: 1, armF: rolling ? 0 : heave && t < 3.35 ? 3 : toss && t < 4.25 ? 3 : cheer ? 2 : deco ? (Math.floor(t * 6) % 2 ? 1 : 2) : 1, armB: heave && t < 3.35 ? 3 : cheer ? 2 : 0,
      eyes: cheer || t > 7.5 ? 'happy' : t > 2.5 && t < 2.8 ? 'closed' : 'open', blink: t % 2.6 < 0.12, blush: t > 6.4, lookUp: heave || toss || (t > 5.85 && t < 6.4),
    },
    behind: (g) => {
      // 굴러온 자리에 눈길
      if (t > 0.45) for (let u = -6; u < ballX - r1; u += 0.5) if ((Math.abs(u * 14) | 0) % 5) g.dot(u, -0.25, '#BCD2EC')
    },
    ahead: (g) => {
      if (t < 0.45) {
        // 손으로 뭉치기
        g.ball(4.5, 1, 0.6 + (t / 0.45) * 0.5)
        spray(g, 4.5, 0.6, t < 0.2 ? 1 : -1, (t * 5) % 1, 4)
        return
      }
      if (bye > 0) puff(g, SX, 6, bye, 6)
      if (bye > 0.35) return
      const sq = 1 - plop * 0.14
      const wob = t > 2 ? 0 : Math.sin(t * 22) * 0.15
      g.ball(ballX, r1 * sq + wob, r1, roll * 9, sq)
      if (rolling) spray(g, ballX + r1, 0.3, 1, (t * 2.6) % 1, 4)
      if (t > 2.45) {
        const R = 2.9
        const hx = dx + 0.5
        const y2 = put2 > 0 ? 7.6 * sq + 5.5 * (1 - put2) + Math.sin(put2 * Math.PI) * 3 : 1.6 + lift2 * 12
        const x2 = put2 > 0 ? hx + (SX - hx) * put2 : hx + (1 - lift2) * 8
        g.ball(x2, y2, t < 2.7 ? 1.2 + seg(t, 2.45, 2.7) * (R - 1.2) : R, t * 2 * (put2 < 1 ? 1 : 0), put2 >= 1 ? sq : 1)
      }
      if (t > 3.95) {
        const y3 = put3 > 0 ? 11.9 * sq + 2 * (1 - put3) + Math.sin(put3 * Math.PI) * 4 : 10 + key(t, [[3.95, -7], [4.15, 1.5, 'out']])
        const x3 = put3 > 0 ? dx + 4 + (SX - dx - 4) * put3 : dx + 4
        g.ball(x3, y3, 2.2, put3 < 1 ? t * 3 : 0)
      }
      // 얼굴 · 단추 · 팔: 하나씩 콕콕
      const pin = (i: number, x: number, y: number, draw: () => void) => {
        if (t < face[i]) return
        draw()
        if (t < face[i] + 0.12) for (const [u, v] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) g.dot(x + u * 1.2, y + v * 1.2, '#FFE39A')
      }
      pin(0, SX - 1, 12.4, () => g.rect(SX - 1.5, 12, 0.5, 1, '#2A2E3A'))
      pin(1, SX + 0.5, 12.4, () => g.rect(SX + 0.5, 12, 0.5, 1, '#2A2E3A'))
      pin(2, SX - 1, 11.2, () => {
        // 당근: 클라드 쪽을 본다
        g.rect(SX - 1, 11, 1.5, 1, '#FF9E3D')
        g.rect(SX - 2, 11, 1, 0.5, '#FF9E3D')
        g.rect(SX - 2.5, 11, 0.5, 0.5, '#E07A1F')
      })
      pin(3, SX, 8.4, () => {
        g.rect(SX - 0.5, 8.5, 0.5, 0.5, '#2A2E3A')
        g.rect(SX - 0.5, 7, 0.5, 0.5, '#2A2E3A')
      })
      pin(4, SX + 3, 9, () => {
        for (let i = 0; i < 5; i++) {
          g.dot(SX + 2.8 + i * 0.5, 8.4 + i * 0.5, '#9A6B43')
          g.dot(SX - 2.8 - i * 0.5, 8.4 + i * (cheer && Math.floor(t * 7) % 2 ? 0.5 : 0.25), '#9A6B43')
        }
      })
      if (hatIn > 0) g.art(HATTOP, HATTOP_PAL, SX - 2.5, hatY - 0.5)
      if (cheer) for (const [i, [x, y]] of ([[SX - 5, 14], [SX + 5, 13], [SX + 4, 17]] as const).entries()) spark(g, x, y, Math.sin(t * 11 + i * 2) > -0.1)
    },
  }
}

/* ---------- 눈썰매 ---------- */
export const SLED_SEC = 6
const SLED = [
  '..........................rrr.',
  '.........................rRDDr',
  '..........................rDrD',
  'RRRRRRRRRRRRRRRRRRRRRRRRRRRrD.',
  'rrrrrrrrrrrrrrrrrrrrrrrrrrrD..',
  '...sS.......sS.......sS...s...',
  '...sS.......sS.......sSs......',
  'ssssssssssssssssssssss........',
]
const SLED_PAL = { r: '#E2504C', R: '#FF8A7D', D: '#B83C39', s: '#C9C3B8', S: '#8892A6' }
const sled: Play = (t, _seed, kind) => {
  // 밀고 오기 → 올라타기 → 발로 밀기 → 내려가기 → 둔덕에서 붕 → 쿵, 눈더미에 콕 → 머리에 쌓인 눈 털기
  const dx = key(t, [[0.1, -5], [1.0, -2.5, 'out'], [1.5, -2.5], [1.7, -4], [2.3, 1, 'in'], [3.6, 5], [3.85, 6, 'out'], [4.4, 6], [5.6, 0]])
  const tow = t < 1.05
  const hopOn = seg(t, 1.05, 1.45)
  const ride = t > 1.7 && t < 3.72
  const air = seg(t, 2.5, 3.3)
  const flying = air > 0 && air < 1
  const up = flying ? Math.sin(air * Math.PI) * 5.5 : 0
  const crash = t - 3.72
  const buried = crash > 0 && t < 4.75
  const shake = t > 4.45 && t < 4.95
  const home = t > 5.0
  const step = Math.floor(t * 8) % 2
  const sledX = tow ? dx + 14.5 : t > 4.95 ? 6.5 : dx + 0.5
  const seat = hopOn >= 1 && !home
  const pitch = flying ? key(air, [[0, 0], [0.25, -16], [0.75, 12], [1, 4]]) : ride ? -4 + Math.sin(t * 30) * 1.2 : 0
  const wob = shake ? Math.sin(t * 60) * 9 : 0
  return {
    dx: tow ? dx : dx - (1 - hopOn) * 0 + (shake ? Math.sin(t * 60) * 0.35 : 0),
    up: (hopOn > 0 && hopOn < 1 ? Math.sin(hopOn * Math.PI) * 5 + hopOn * 1.2 : 0) + (seat ? 0.6 : 0) + (flying ? up + Math.sin(air * Math.PI) * 1.6 : 0) + (home && t < 5.3 ? Math.sin(seg(t, 5.0, 5.3) * Math.PI) * 2.6 : 0),
    tilt: tow ? 7 + step * 2 : t < 1.7 ? key(t, [[1.45, 0], [1.6, -9], [1.75, 10, 'out']]) : ride ? pitch - 6 : crash > 0 && crash < 0.3 ? key(crash, [[0, 0], [0.08, 20, 'out'], [0.3, 0]]) : wob,
    sy: hopOn > 0.95 && t < 1.55 ? 0.86 : crash > 0 && crash < 0.12 ? 0.8 : t > 3.3 && t < 3.42 ? 0.86 : home && t < 5.15 ? 0.88 : 1,
    rear: tow || home ? (step ? 24 : -10) * (t > 5.6 ? 0 : 1) : flying ? 34 : 0,
    front: tow || home ? (step ? -10 : 24) * (t > 5.6 ? 0 : 1) : flying ? -30 : 0,
    flip: home && t < 5.6,
    hat: [ride ? -1 : wob * 0.06, flying ? (air < 0.5 ? -0.6 : 1) : crash > 0 && crash < 0.3 ? 0.9 : 0],
    pose: {
      sit: seat, look: 1, armF: tow ? 0 : flying ? 3 : ride ? 1 : 0, armB: flying ? 3 : ride && t > 2.2 ? 2 : 0,
      eyes: buried ? (shake ? 'closed' : crash < 0.25 ? 'closed' : 'wide') : flying || home ? 'happy' : ride ? 'wide' : 'open', blink: t % 2.4 < 0.1, blush: home,
    },
    behind: (g) => {
      // 내려가는 동안 눈길 자국
      if (t > 1.7) track(g, -4, dx + 6, clamp01((t - 4.6) / 1.2))
      // 스치는 바람
      if (ride) for (let i = 0; i < 5; i++) {
        const k = (t * 2.4 + i * 0.23) % 1
        const y = 3 + ((i * 29) % 11) + up * 0.6
        g.rect(dx - 8 - k * 9, y, 2.5 * (1 - k) + 0.5, 0.5, '#5C6C92')
      }
      if (t < 5.9) {
        const m = xf(tow ? 0 : flying || ride ? pitch : 0, sledX, 0, 0, tow ? 0 : up)
        const gone = seg(t, 5.3, 5.9)
        if (gone < 0.5) g.art(SLED, SLED_PAL, sledX - 7, 0, m)
        else puff(g, sledX, 1.5, gone, 3)
      }
    },
    ahead: (g) => {
      if (ride && !flying) spray(g, dx - 4, 0.3, -1, (t * 3.2) % 1, 7)
      if (t > 3.3 && t < 3.7) for (const d of [-1, 1]) spray(g, dx + d * 5, 0.3, d, (t - 3.3) / 0.4, 8)
      // 눈더미: 부딪히면 와르르
      if (t > 3.3 && t < 5.9) {
        const k = crash > 0 ? Math.min(1, crash / 0.25) : 0
        const melt = seg(t, 5.2, 5.9)
        const H = (5 - k * 2) * (1 - melt)
        const X = 17
        for (let u = -5.5; u <= 5.5; u += 0.5) {
          const top = H * Math.sqrt(Math.max(0, 1 - (u / 5.7) ** 2)) + (Math.round(u * 6) % 3) * 0.25
          for (let v = 0; v < top; v += 0.5) g.dot(X + u, v + 0.1, v > top - 1 ? '#FFFFFF' : u < 0 ? '#DCE9F8' : '#BCD2EC')
        }
      }
      if (crash > 0) {
        puff(g, dx + 8, 4, crash / 0.5, 5)
        spray(g, dx + 6, 3, -1, crash / 0.7, 10)
      }
      // 모자에 소복이 쌓인 눈 → 털어 낸다
      if (buried && !shake) {
        const h = headOf(kind)
        const w = Math.min(6, h.r) - Math.max(-6, h.l)
        for (let i = 0; i <= w * 2; i++) {
          // 모자 비탈을 따라 앉은 눈
          const k = i / (w * 2)
          const y = h.top + 0.6 + (k < 0.45 ? 4.2 : 4.2 - (k - 0.45) * 5.4) - (crash < 0.12 ? 2 : 0)
          for (let v = 0; v < 0.6 + Math.sin(k * Math.PI) * 1.3; v += 0.5) g.dot(dx + h.l + i / 2, y + v, v > 0.4 ? '#FFFFFF' : '#DCE9F8')
        }
      }
      if (t > 4.45 && t < 5.1) for (const d of [-1, 1]) spray(g, dx + d * 3, 13, d, (t - 4.45) / 0.65, 9)
    },
  }
}

/* ---------- 편지 배달 ---------- */
export const LETTER_SEC = 8.6
const PAPER = { d: '#C9A98A', b: '#F3E3CB', B: '#FFF6E6', l: '#DDC3A4', r: '#E2504C', w: '#FFFFFF', R: '#B83C39', g: '#4FA35A', y: '#FFD66B', o: '#D97757', k: '#5A6072' }
// 앞면: 받는 곳 줄 셋, 우표(작은 클라드), 소인
const ENV_FRONT = [
  'dddddddddddddddddddddddddd',
  'dbbbbbbbbbbbbbbbbbbbbbbbbd',
  'dbbbbbbbbbbbbkkbbwrwrwrwbd',
  'dbbbbbbbbbbbkbbkbrooooorbd',
  'dbbkkkkbbbbbkbbkbwokokowbd',
  'dbbbbbbbbbbbbkkbbrooooorbd',
  'dbbkkkkkkkbbbbbbbwobobowbd',
  'dbbbbbbbbbbbbbbbbrwrwrwrbd',
  'dbbkkkkkbbbbbbbbbbbbbbbbbd',
  'dbbbbbbbbbbbbbbbbbbbbbbbbd',
  'dbbkkkkkkkkbbbbbbbbbbbbbbd',
  'dbbbbbbbbbbbbbbbbbbbbbbbbd',
  'dbbbbbbbbbbbbbbbbbbbbbbbbd',
  'dbbbbbbbbbbbbbbbbbbbbbbbbd',
  'dddddddddddddddddddddddddd',
]
const EW = 13
const EH = 7.5
/** 편지지: 윗줄 겨울 무늬 + 글 줄 + 하트 */
const SHEET = [
  'wwwwwwwwwwwwwwwwwwwwww',
  'wgwrwgwrwgwrwgwrwgwrww',
  'wwwwwwwwwwwwwwwwwwwwww',
  'wkkkkkwwwwwwwwwwwwwwww',
  'wwwwwwwwwwwwwwwwwwwwww',
  'wkkkkkkkkkkkkkkkkwwwww',
  'wwwwwwwwwwwwwwwwwwwwww',
  'wkkkkkkkkkkkkkwwwwwwww',
  'wwwwwwwwwwwwwwwwwwwwww',
  'wkkkkkkkkkkkkkkkwwwwww',
  'wwwwwwwwwwwwwwwrwrwwww',
  'wwwwwwwwwwwwwwwrrrwwww',
  'wwwwwwwwwwwwwwwwrwwwww',
  'wwwwwwwwwwwwwwwwwwwwww',
]
/** 선물 쿠폰: 가장자리 톱니, 별 */
const COUPON = [
  'yyyyyyyyyyyyyyyyyyyyyyyyyy',
  'yrrrrrrrrrrRrrrrrrrrrrrrry',
  'yrrrrryrrrryrrrrrrrrrrrrry',
  '.rrrryyyrrrRrrwwwwwwwwwrr.',
  '.ryyyyyyyyryrrrrrrrrrrrrr.',
  'yrryyyyyyrrRrrwwwwwwwrrrry',
  'yrryyyyyyrryrrrrrrrrrrrrry',
  'yrryyrryyrrRrrwwwwwwwwrrry',
  'yrrrrrrrrrryrrrrrrrrrrrrry',
  'yyyyyyyyyyyyyyyyyyyyyyyyyy',
]
const letter: Play = (t, _seed, kind) => {
  const EX = 15 // 봉투가 서는 자리
  // 들고 옴 → 던짐 → 봉투가 커지며 앞면 → 뒤집힘 → 덮개 열림 → 편지가 올라옴 → 읽기 → 쿠폰이 쑥 → 신남
  const fly = seg(t, 1.15, 1.75)
  const grow = key(fly, [[0, 0.34], [1, 1, 'over']])
  const flipK = seg(t, 2.75, 3.2)
  const back0 = flipK > 0.5
  const wide = Math.max(0.06, Math.abs(Math.cos(flipK * Math.PI)))
  const flap = key(t, [[3.45, 0], [3.85, 1, 'over']])
  const rise = key(t, [[3.9, 0], [4.05, -0.05], [4.6, 1, 'over']])
  const drop = seg(t, 5.0, 5.4)
  const coup = key(t, [[5.95, 0], [6.35, 1, 'over']])
  /** 쿠폰이 친구 손으로 날아간다 */
  const take = seg(t, 6.95, 7.3)
  const bye = seg(t, 7.3, 7.7)
  const end = seg(t, 8.15, 8.55)
  const walk = t < 0.6
  const step = Math.floor(t * 9) % 2
  const party = t > 6.35 && t < 8.15
  const bounce = Math.abs(Math.sin((t - 6.35) * Math.PI * 2.2))
  const read = t > 4.7 && t < 5.9
  return {
    dx: key(t, [[0, -6], [0.6, 0, 'out']]), up: party ? bounce * 1.6 : t > 1.12 && t < 1.4 ? Math.sin(seg(t, 1.12, 1.4) * Math.PI) * 1.2 : 0,
    tilt: walk ? 6 + step * 3 : key(t, [[0.95, 0], [1.1, -11], [1.25, 10, 'out'], [1.6, 0], [3.9, 0], [4.05, -5], [4.5, 0], [4.7, 7], [5.8, 7], [6.0, -6, 'out'], [6.35, 0]]),
    sy: t > 0.6 && t < 0.72 ? 0.9 : t > 0.95 && t < 1.12 ? 0.86 : party && bounce < 0.15 ? 0.9 : t > 5.95 && t < 6.1 ? 1.08 : 1,
    rear: walk ? (step ? 24 : -12) : 0, front: walk ? (step ? -12 : 24) : 0,
    pose: {
      look: read ? (Math.floor(t * 2.6) % 2 ? 1 : 0) : 1, armF: t < 1.15 ? 3 : party ? (take > 0.6 || bounce > 0.4 ? 3 : 2) : t < 1.5 ? 2 : read ? 1 : 0, armB: t < 1.15 ? 3 : take > 0.6 && t < 8.15 ? 3 : party ? 2 : 0,
      eyes: party || t > 8.1 ? 'happy' : t > 5.95 && t < 6.35 ? 'wide' : read && t > 5.3 ? 'heart' : t > 3.4 && t < 4.6 ? 'wide' : 'open', blink: t % 2.7 < 0.12, blush: t > 5.3,
    },
    ahead: (g) => {
      if (t < 1.15) {
        // 머리 위로 번쩍 든 작은 편지
        const x = key(t, [[0, -6], [0.6, 0, 'out']]) - 2.5 + (walk ? 0 : Math.sin(t * 14) * 0.3)
        g.rect(x, 10.5, 5, 3, PAPER.d)
        g.rect(x + 0.5, 11, 4, 2, PAPER.B)
        for (let i = 0; i < 4; i++) for (const s of [0, 1]) g.dot(x + 0.6 + (s ? 3.5 - i * 0.5 : i * 0.5), 12.8 - i * 0.4, PAPER.l)
        g.dot(x + 2.3, 11.7, PAPER.r)
        return
      }
      const y0 = fly < 1 ? 11 * (1 - fly) + Math.sin(fly * Math.PI) * 4.5 + 2 * fly : 2 + Math.sin(t * 3) * 0.25
      const x0 = fly < 1 ? fly * EX : EX
      const down = drop * drop * 14
      const m = (dy = 0) => xf(fly < 1 ? (1 - fly) * -40 : 0, x0, y0 + EH / 2, 0, dy, grow * wide * (back0 ? 1 : 1), grow)
      const L = x0 - EW / 2
      if (drop < 1) {
        if (!back0) g.art(ENV_FRONT, PAPER, L, y0, m())
        else {
          // 뒷면: 안쪽 → 덮개(열리면 위로) → 편지지 → 앞주머니
          g.rect(L, y0 - down, EW, EH, PAPER.d, m())
          g.rect(L + 0.5, y0 + 0.5 - down, EW - 1, EH - 1, '#B98F6C', m())
          const flapRow = (i: number, y: number, color: string, edge: string) => {
            const w = EW - 0.5 - i * (EW / 10)
            if (w <= 0) return
            g.rect(x0 - w / 2, y, w, 0.5, color, m())
            g.rect(x0 - w / 2, y, 0.5, 0.5, edge, m())
            g.rect(x0 + w / 2 - 0.5, y, 0.5, 0.5, edge, m())
          }
          if (flap > 0.5) for (let i = 0; i < 9; i++) flapRow(i, y0 + EH - down + i * 0.5 * Math.min(1.1, (flap - 0.5) * 2), i % 3 === 1 ? '#C9764F' : '#D98A62', PAPER.d)
          if (rise > 0 && drop === 0) g.art(SHEET, PAPER, x0 - 5.5, y0 + 0.5 + rise * 7.4)
          // 앞주머니: 양옆 세모와 아래 세모
          for (let v = 0; v < EH; v += 0.5) {
            const side = rise > 0 || flap > 0.5 ? Math.max(0, EW / 2 - Math.max(0, v - 1) * 0.95) : EW / 2
            for (const s of [-1, 1]) g.rect(s < 0 ? L : x0 + EW / 2 - side, y0 + v - down, side, 0.5, v === 0 ? PAPER.d : PAPER.b, m())
          }
          for (let v = 0; v < EH; v += 0.5) for (const s of [0, EW - 0.5]) g.rect(L + s, y0 + v - down, 0.5, 0.5, PAPER.d, m())
          if (flap <= 0.5) for (let i = 0; i < 11; i++) for (const s of [-1, 1]) g.rect(x0 + s * (EW / 2 - 0.5 - i * 0.55) - 0.25, y0 + 0.5 + i * 0.4 - down, 0.5, 0.5, PAPER.l, m())
          if (flap <= 0.5) {
            // 닫힌 덮개와 빨간 봉랍
            const h = 1 - flap * 2
            for (let i = 0; i < 9; i++) flapRow(i, y0 + EH - 0.5 - i * 0.5 * h, PAPER.B, PAPER.l)
            if (h > 0.6) g.ball(x0, y0 + EH - 4.2 * h, 0.1)
            if (h > 0.6) g.rect(x0 - 0.75, y0 + EH - 5 * h, 1.5, 1.5, PAPER.r)
          }
        }
      }
      if (drop > 0 || rise >= 1) {
        // 봉투가 내려가고 편지만 남는다 → 쿠폰이 뒤에서 솟는다
        const sy0 = y0 + 7.9 - drop * 5.4
        if (coup > 0 && end < 0.4) {
          const k = ease(take)
          const cx = x0 + (0 - x0) * k
          const cy = sy0 + 2.5 + coup * 5.5 + (headOf(kind).top + 1.2 + bounce * 1.6 - (sy0 + 8)) * k + Math.sin(k * Math.PI) * 4
          const sw = Math.abs(Math.cos(k * Math.PI * 2))
          g.art(COUPON, PAPER, cx - 6.5, cy, xf(0, cx, cy, 0, 0, Math.max(0.12, sw), 1))
        }
        if (drop > 0 && bye < 0.4) g.art(SHEET, PAPER, x0 - 5.5, sy0)
      }
      if (fly > 0 && fly < 1) for (let i = 0; i < 4; i++) spark(g, x0 - 5 - i * 2, y0 + 3 + ((i * 7) % 5), (Math.floor(t * 16) + i) % 2 === 0)
      if (coup > 0 && t < 6.9) for (let i = 0; i < 14; i++) {
        // 색종이
        const k = clamp01((t - 6.05) / 0.85)
        const a = (i / 14) * Math.PI * 2
        if (k > 0 && k < 1) g.rect(x0 + Math.cos(a) * (3 + k * 8), y0 + 12 + Math.sin(a) * (2 + k * 5) - k * k * 5, 0.5, i % 2 ? 1 : 0.5, ['#FF8FB1', '#FFD66B', '#8CC4F2', '#5DBB63'][i % 4])
      }
      if (party) for (const [i, [x, y]] of ([[-8, 12], [6, 17], [EX + 8, 13]] as const).entries()) spark(g, x, y, Math.sin(t * 11 + i * 2) > -0.1)
      if (bye > 0) puff(g, x0, 6, bye, 5)
      if (end > 0) puff(g, 0, headOf(kind).top + 3.5, end, 4)
    },
  }
}

/* ---------- 마음이 보이는 몸짓의 촘촘한 판 (12/25) ---------- */
/*
 * clawdFeel.ts 의 몸짓을 같은 이름, 같은 길이로 다시 그린다. 공부하는 중에 나오는 몸짓이라 길이는 늘리지 않는다.
 * 더한 것 넷: 예비(움츠림), 지나쳤다 돌아오는 몸, 한 박자 늦게 따라오는 것(먼지, 빛살, 별 꼬리, 끊긴 띠), 겹치는 움직임(몸이 가라앉는 동안 팔은 한 번 더).
 * 효과는 땅 좌표로 그린다. 몸에 붙어야 하는 것은 crown 으로 머리 자리를 구해 따라가게 한다
 */
/** 기울고 눌린 몸의 머리 꼭대기 자리 (땅 좌표). 엉덩이(두 칸 위)가 축이다. scene.ts 의 몸 자리 바꾸기와 같은 계산 */
export const crown = (top: number, tilt = 0, sy = 1, dx = 0, up = 0): [number, number] => {
  const a = (tilt * Math.PI) / 180
  const v = (top - 2) * sy
  return [dx + Math.sin(a) * v, up + 2 - (1 - sy) * 2 + Math.cos(a) * v]
}
/** 솟구칠 때 발밑에 남는 바람 줄 */
const whoosh = (g: Raster, up: number, dx = 0) => {
  for (const [i, x] of [-4, 0, 4].entries()) g.rect(dx + x, Math.max(0, up - 3 - (i % 2)), 0.5, 1.5 + (i % 2), '#FFFFFF')
}

/* 주먹 불끈 (맞혔을 때) */
const fist: Play = (t, _seed, kind) => {
  const h = headOf(kind)
  // 움츠림 → 솟구쳐 꼭대기에서 잠깐 멈춤 → 쿵 착지, 먼지 → 몸이 가라앉는 동안 한 번 더 불끈 → 내림
  const up = key(t, [[0.24, 0], [0.42, 2.6, 'out'], [0.56, 2.6], [0.72, 0, 'in'], [0.94, 0], [1.02, 0.5, 'out'], [1.12, 0, 'in']])
  const sy = key(t, [[0, 1], [0.2, 0.82, 'out'], [0.32, 1.14, 'out'], [0.5, 1.03], [0.72, 1.05], [0.78, 0.8, 'out'], [0.96, 1.05, 'out'], [1.12, 0.97], [1.26, 1]])
  const tuck = key(t, [[0.26, 0], [0.4, 1, 'out'], [0.6, 1], [0.72, 0, 'in']])
  const pump = t > 0.98 && t < 1.14
  const fx = Math.min(9, h.r) + 0.5
  const fy = h.top + 1.5 + up
  return {
    up, sy, sx: 1 + (1 - sy) * 0.4,
    tilt: key(t, [[0, 0], [0.2, 7], [0.34, -9, 'out'], [0.56, -7], [0.74, 2], [0.8, 5], [1.0, -3, 'out'], [1.2, 0]]),
    rear: tuck * 30, front: tuck * -24,
    pose: {
      armF: t < 0.24 ? -1 : t < 0.3 ? 1 : t < 0.78 || pump ? 3 : t < 1.26 ? 2 : t < 1.36 ? 1 : 0,
      armB: t < 1.26 ? -1 : 0,
      eyes: t < 0.24 ? 'closed' : t < 1.32 ? 'happy' : 'open', blush: t > 0.42 && t < 1.32,
    },
    behind: (g) => {
      if (t > 0.28 && t < 0.5) whoosh(g, up)
    },
    ahead: (g) => {
      burst(g, fx, fy, seg(t, 0.4, 0.8), 8, 3.2)
      burst(g, fx, fy, seg(t, 0.98, 1.24), 6, 2.2)
      if (t > 0.5 && t < 1.28) for (const [i, [x, y]] of ([[2, 2], [-2.5, 2.5], [3, -1]] as const).entries()) spark(g, fx + x, fy + y, Math.sin(t * 14 + i * 2.1) > 0)
      for (const d of [-1, 1]) dust(g, d * 4.5, seg(t, 0.76, 1.14), d)
    },
  }
}

/* 끄덕끄덕 (맞혔을 때) */
const nodnod: Play = (t, _seed, kind) => {
  const h = headOf(kind)
  // 살짝 젖혔다가 깊게 끄덕(바닥에서 잠깐 멈춤), 천천히 올라와 한 번 더 깊게. 끄덕일 때마다 주먹을 쥐고 빛살이 튄다. 끝에 살짝 들썩
  const tilt = key(t, [[0, 0], [0.08, -5, 'out'], [0.2, 15, 'in'], [0.34, 15], [0.56, -3, 'out'], [0.62, -5], [0.76, 17, 'in'], [0.92, 17], [1.18, -2, 'out'], [1.32, 0]])
  const sy = key(t, [[0, 1], [0.08, 1.03], [0.2, 0.92, 'in'], [0.34, 0.94], [0.56, 1.03, 'out'], [0.62, 1.03], [0.76, 0.9, 'in'], [0.92, 0.93], [1.18, 1.04, 'out'], [1.34, 1]])
  const up = key(t, [[1.12, 0], [1.2, 0.45, 'out'], [1.3, 0, 'in']])
  const down = (t > 0.2 && t < 0.36) || (t > 0.76 && t < 0.94)
  const [hx, hy] = crown(h.top, tilt, sy, 0, up)
  const fx = Math.min(9, h.r) + 1
  return {
    up, sy, sx: 1 + (1 - sy) * 0.4, tilt,
    pose: { armF: t > 1.36 ? 0 : down ? 2 : 1, armB: t > 0.62 && t < 1.2 && down ? 1 : 0, eyes: t < 1.38 ? 'happy' : 'open', blush: t > 0.3 && t < 1.38 },
    ahead: (g) => {
      burst(g, hx + fx, hy - 1, seg(t, 0.2, 0.5), 5, 2)
      burst(g, hx + fx, hy - 1, seg(t, 0.76, 1.1), 7, 2.6)
      if (t > 0.9 && t < 1.36) for (const [i, [x, y]] of ([[-7, 3], [8, 4.5]] as const).entries()) spark(g, x, h.top + y, Math.sin(t * 15 + i * 2.3) > 0)
    },
  }
}

/* 휴 다행이다 (겨우 맞혔을 때) */
const SWEAT = '#8CC4F2'
const phew: Play = (t, _seed, kind) => {
  const h = headOf(kind)
  // 조마조마(굳어서 바르르, 이마에 땀) → 휴, 어깨가 툭 내려가고 땀방울이 튐 → 이마를 쓱쓱, 숨은 한 박자 늦게 퍼짐 → 펴지며 방긋, 살짝 들썩
  const stiff = t < 0.44
  const sy = key(t, [[0, 1], [0.1, 1.05, 'out'], [0.44, 1.05], [0.62, 0.84, 'out'], [0.8, 0.88], [1.3, 0.88], [1.5, 1.07, 'out'], [1.66, 0.98], [1.8, 1]])
  const tilt = key(t, [[0.44, 0], [0.62, 10, 'out'], [0.8, 7], [1.3, 7], [1.5, -4, 'out'], [1.7, 0]])
  const up = key(t, [[1.36, 0], [1.5, 0.7, 'out'], [1.64, 0, 'in']])
  const dx = stiff && t > 0.06 ? (Math.sin(t * 70) > 0 ? 0.12 : -0.12) : 0
  const wipe = t > 0.8 && t < 1.3
  const [hx, hy] = crown(h.top, tilt, sy, dx, up)
  const fx = Math.min(9, h.r)
  return {
    dx, up, sy, sx: 1 + (1 - sy) * 0.4, tilt,
    pose: {
      armF: stiff ? -1 : wipe ? (Math.sin(t * 22) > 0 ? 3 : 2) : t < 1.66 ? 1 : 0,
      armB: stiff ? -1 : 0,
      eyes: stiff ? 'wide' : t < 1.36 ? 'closed' : t < 1.86 ? 'happy' : 'open',
      blush: t > 1.36 && t < 1.86,
    },
    ahead: (g) => {
      // 굳어 있는 동안 이마에 맺힌 땀방울이, 숨을 내쉴 때 포물선으로 튀어 떨어진다
      if (t > 0.14 && t < 0.44) g.rect(hx + fx - 1, hy - 1.5 - seg(t, 0.14, 0.44) * 0.5, 0.5, 1, SWEAT)
      if (t >= 0.44 && t < 0.96) {
        const k = seg(t, 0.44, 0.96)
        g.rect(hx + fx - 1 + k * 6, Math.max(0, hy - 1.5 + Math.sin(k * Math.PI) * 3 - k * k * (h.top - 1)), 0.5, k < 0.5 ? 1 : 0.5, SWEAT)
      }
      // 휴: 입 앞에서 숨이 뭉게뭉게 퍼지며 흩어진다 (몸보다 한 박자 늦다)
      if (t > 0.56 && t < 1.5) {
        const k = seg(t, 0.56, 1.5)
        for (let i = 0; i < 5; i++) {
          const a = k * (1 + i * 0.18)
          if (a > 1) continue
          g.dot(hx + fx + 1 + a * (4 + i), hy - 5 + a * a * (1.5 + (i % 3)) + Math.sin(a * 6 + i) * 0.5, a > 0.7 ? '#C9D3E6' : '#EEF2FA')
        }
      }
      if (t > 1.44 && t < 1.9) for (const [i, [x, y]] of ([[-7, 2], [7, 3]] as const).entries()) spark(g, x, h.top + y, Math.sin(t * 15 + i * 2) > 0)
    },
  }
}

/* 에헴 뿌듯 (맞혔을 때) */
const ahem: Play = (t, _seed, kind) => {
  const h = headOf(kind)
  // 살짝 움츠렸다가 가슴을 쭉(지나치게 젖혔다 돌아옴) → 눈 감고 에헴, 한 번 들썩 → 반짝 → 앞으로 돌아오며 방긋
  const sy = key(t, [[0, 1], [0.2, 0.86, 'out'], [0.4, 1.14, 'out'], [0.54, 1.07], [0.86, 1.07], [0.92, 1.02], [1.0, 1.08, 'out'], [1.3, 1.07], [1.48, 0.95, 'out'], [1.64, 1.02], [1.76, 1]])
  const tilt = key(t, [[0, 0], [0.2, 6], [0.42, -13, 'over'], [1.3, -12], [1.48, 3, 'out'], [1.66, 0]])
  const proud = t > 0.24 && t < 1.4
  const [hx, hy] = crown(h.top, tilt, sy)
  const fx = Math.min(9, h.r) + 1
  return {
    sy, sx: 1 + (1 - sy) * 0.4, tilt,
    pose: { armF: proud ? -1 : 0, armB: proud ? -1 : 0, eyes: t < 0.2 ? 'open' : t < 1.06 ? 'closed' : t < 1.74 ? 'happy' : 'open', blush: t > 0.5 && t < 1.74 },
    ahead: (g) => {
      // 에헴: 입 앞에 짧은 숨 두 점
      if (t > 0.88 && t < 1.16) {
        const k = seg(t, 0.88, 1.16)
        g.dot(hx + fx + k * 2.5, hy - 4.5 + k, '#EEF2FA')
        if (k > 0.3) g.dot(hx + fx + 1.5 + k * 2.5, hy - 5 + k * 1.5, '#C9D3E6')
      }
      burst(g, hx + fx, hy + 1, seg(t, 0.52, 0.98), 6, 2.6)
      if (t > 0.9 && t < 1.5) for (const [i, [x, y]] of ([[-7, 3], [8, 5]] as const).entries()) spark(g, x, h.top + y, Math.sin(t * 13 + i * 2.2) > 0.2)
    },
  }
}

/* 후유 한숨 (틀렸을 때) */
const exhale: Play = (t, _seed, kind) => {
  const h = headOf(kind)
  // 천천히 들이쉼(키가 커지고 뒤로 젖혀짐, 꼭대기에서 잠깐 멈춤) → 후유, 어깨가 툭 → 입김은 한 박자 늦게 길게 퍼짐 → 천천히 고개 들고 제자리
  const sy = key(t, [[0, 1], [0.44, 1.1, 'out'], [0.6, 1.1], [0.86, 0.84, 'out'], [1.5, 0.86], [1.72, 1.04, 'out'], [1.86, 1]])
  const tilt = key(t, [[0, 0], [0.44, -5, 'out'], [0.6, -5], [0.86, 13, 'out'], [1.5, 11], [1.72, -2, 'out'], [1.88, 0]])
  const [hx, hy] = crown(h.top, tilt, sy)
  const fx = Math.min(9, h.r) + 1
  const low = t > 0.62 && t < 1.6
  return {
    sy, sx: 1 + (1 - sy) * 0.4, tilt,
    pose: { armF: low ? -1 : 0, armB: low ? -1 : 0, eyes: t < 1.74 ? 'closed' : 'open' },
    ahead: (g) => {
      if (t > 0.66 && t < 1.7) {
        const k = seg(t, 0.66, 1.7)
        for (let i = 0; i < 6; i++) {
          const a = k * (1 + i * 0.14)
          if (a > 1) continue
          g.dot(hx + fx + a * (5 + i), hy - 5 - a * 1.5 + Math.sin(a * 5 + i * 1.3) * 0.6 + (i % 2) * 0.5, a > 0.65 ? '#C9D3E6' : '#EEF2FA')
        }
      }
    },
  }
}

const EMBER = ['#FF7A59', '#FFB347', '#FFD66B']
/** 디딘 발밑에서 바깥쪽으로 튀어 오르는 불씨. k = 0~1 (튄 뒤 지난 정도). 작은 것부터 먼저 꺼진다 */
const embers = (g: Raster, x: number, dir: number, k: number, n = 4) => {
  if (k <= 0 || k >= 1) return
  for (let i = 0; i < n; i++) {
    const v = (i * 0.37 + 0.2) % 1
    if (k > 0.6 + v * 0.4) continue
    g.rect(x + dir * (0.5 + v * 4.5) * k, 0.5 + k * (3 + v * 5) - k * k * 2.5, 0.5, k < 0.5 ? 1 : 0.5, EMBER[i % 3])
  }
}
/* 신나서 발 구르기 (연속 정답) */
const fever: Play = (t, _seed, kind) => {
  const h = headOf(kind)
  // 발 구르기가 점점 빨라짐(디딜 때마다 눌리고 불씨가 튐) → 움츠림 → 폴짝! 발밑에서 불꽃이 퍼짐 → 착지
  const stomp = t < 1.84
  const p = t * 3 + t * t * 1.2
  const s = Math.floor(p) % 2 === 1
  const f = p % 1
  const amp = Math.min(1, t / 0.15)
  const up = key(t, [[1.94, 0], [2.08, 2.4, 'out'], [2.14, 2.4], [2.26, 0, 'in']])
  const sy = stomp ? 1 + amp * (0.02 - 0.08 * Math.max(0, 1 - f / 0.35)) : key(t, [[1.84, 1], [1.94, 0.82, 'out'], [2.02, 1.15, 'out'], [2.14, 1.04], [2.26, 1.05], [2.3, 0.84, 'out'], [2.37, 1.03, 'out'], [2.4, 1]])
  const tuck = key(t, [[1.96, 0], [2.06, 1, 'out'], [2.16, 1], [2.26, 0, 'in']])
  return {
    dx: stomp ? amp * (s ? 0.2 : -0.2) : 0,
    up, sy, sx: 1 + (1 - sy) * 0.4,
    tilt: stomp ? amp * (s ? 3 : -3) : key(t, [[1.84, 0], [1.94, 6], [2.04, -6, 'out'], [2.26, 0]]),
    rear: stomp ? (s ? amp * 24 * (1 - f) : 0) : tuck * 28,
    front: stomp ? (s ? 0 : amp * -24 * (1 - f)) : tuck * -22,
    pose: {
      armF: stomp ? (s ? 2 : 1) : t < 2.3 ? 2 : 0,
      armB: stomp ? (s ? 1 : 2) : t < 2.3 ? 2 : 0,
      eyes: t < 0.9 ? 'happy' : t < 2.34 ? 'star' : 'open',
      blush: t > 0.4 && t < 2.34,
    },
    behind: (g) => {
      if (t > 1.98 && t < 2.2) whoosh(g, up)
    },
    ahead: (g) => {
      // 방금 디딘 발에서 불씨가 튀고, 앞서 디딘 발의 불씨는 마저 날아오른다. 빨라질수록 많아진다
      if (stomp) {
        const n = t > 1.2 ? 6 : t > 0.6 ? 4 : 3
        // 몸 색과 겹치면 안 보여서 몸 가장자리 바깥에서 튀게 한다
        const ex = Math.min(9, h.r) - 0.5
        if (p >= 1) embers(g, s ? ex : -ex, s ? 1 : -1, f * 0.6, n)
        if (p >= 2) embers(g, s ? -ex : ex, s ? -1 : 1, 0.6 + f * 0.4, n)
      }
      burst(g, 0, 1.5, seg(t, 1.96, 2.24), 10, 5, '#FFB347')
      if (t > 2.0 && t < 2.36) for (const [i, [x, y]] of ([[-7, 4], [7.5, 5], [0, 8]] as const).entries()) spark(g, x, h.top + y, Math.sin(t * 16 + i * 2) > 0)
      for (const d of [-1, 1]) dust(g, d * 4.5, seg(t, 2.28, 2.4), d, 3)
    },
  }
}

/* 두구두구 짠 (연속 정답) */
const drum: Play = (t, _seed, kind) => {
  const h = headOf(kind)
  // 두구두구(점점 움츠리며 팔을 다다다, 발밑이 들썩) → 숨 멈춤(더 깊이 움츠림) → 짠! 솟구치며 두 팔 번쩍, 꽃가루는 한 박자 늦게 → 착지, 먼지, 한 번 더 들썩
  const roll = t < 1.1
  const amp = Math.min(1, t / 0.12)
  const beat = Math.sin(t * 36) > 0
  const up = key(t, [[1.32, 0], [1.46, 3, 'out'], [1.56, 3], [1.72, 0, 'in'], [1.9, 0], [1.98, 0.5, 'out'], [2.06, 0, 'in']])
  const sy = key(t, [[0, 1], [0.12, 0.97], [1.1, 0.9], [1.3, 0.78, 'out'], [1.4, 1.18, 'out'], [1.56, 1.04], [1.72, 1.05], [1.78, 0.82, 'out'], [1.92, 1.05, 'out'], [2.06, 0.98], [2.14, 1]])
  const tuck = key(t, [[1.34, 0], [1.44, 1, 'out'], [1.6, 1], [1.72, 0, 'in']])
  const ta = t >= 1.32
  return {
    dx: roll ? amp * (beat ? 0.08 : -0.08) : 0,
    up, sy, sx: 1 + (1 - sy) * 0.4,
    tilt: key(t, [[0, 0], [1.1, 6], [1.3, 9], [1.4, -7, 'out'], [1.72, -2], [1.8, 3], [2.0, 0]]),
    rear: tuck * 28, front: tuck * -22,
    pose: {
      armF: roll ? (beat ? 1 : 0) : !ta ? -1 : t < 2.0 ? 2 : t < 2.1 ? 1 : 0,
      armB: roll ? (beat ? 0 : 1) : !ta ? -1 : t < 2.0 ? 2 : 0,
      eyes: roll ? 'wide' : !ta ? 'closed' : t < 2.1 ? 'happy' : 'open',
      blush: ta && t < 2.1,
    },
    behind: (g) => {
      if (t > 1.34 && t < 1.56) whoosh(g, up)
    },
    ahead: (g) => {
      // 두구두구: 발밑에서 번갈아 튀는 먼지 알갱이
      if (roll && t > 0.1) g.dot((beat ? 1 : -1) * 6, 0.5 + ((t * 36) % Math.PI) * 0.4, '#E9DFCB')
      burst(g, -6, h.top + up + 2, seg(t, 1.38, 1.76), 7, 3.2)
      burst(g, 6.5, h.top + up + 2.5, seg(t, 1.42, 1.8), 7, 3.2)
      confetti(g, 0, h.top + 4, seg(t, 1.4, 2.16), 16, 9)
      for (const d of [-1, 1]) dust(g, d * 4.5, seg(t, 1.76, 2.1), d)
    },
  }
}

/* 머쓱 긁적 (틀렸을 때) */
const scratch: Play = (t, _seed, kind) => {
  const h = headOf(kind)
  // 앗(움찔) → 딴 데를 보며 몸이 슬쩍 뒤로, 손이 머리로 → 긁적긁적(긁는 박자에 몸이 까딱, 볼이 빨개지고 땀 한 방울이 흘러내려 떨어짐) → 헤헤, 어깨가 두 번 들썩 → 제자리
  const rub = t > 0.5 && t < 1.4
  const beat = Math.sin(t * 24) > 0
  const up = key(t, [[0, 0], [0.08, 0.5, 'out'], [0.18, 0, 'in']])
  const sy = key(t, [[0, 1], [0.08, 1.05, 'out'], [0.2, 1], [0.5, 0.97], [1.4, 0.97], [1.5, 1.05, 'out'], [1.6, 0.97], [1.7, 1.04, 'out'], [1.84, 1]])
  const tilt = key(t, [[0.2, 0], [0.5, -6, 'out'], [1.4, -6], [1.6, 0, 'out']]) + (rub ? Math.sin(t * 24) * 1.2 : 0)
  const [hx, hy] = crown(h.top, tilt, sy, 0, up)
  const fx = Math.min(9, h.r)
  return {
    up, sy, sx: 1 + (1 - sy) * 0.4, tilt,
    pose: {
      look: t > 0.2 && t < 1.4 ? -1 : undefined,
      armF: t < 0.26 ? 0 : t < 0.38 ? 1 : t < 0.5 ? 2 : rub ? (beat ? 3 : 2) : t < 1.52 ? 1 : 0,
      eyes: t < 0.2 ? 'wide' : t < 1.4 ? 'open' : t < 1.86 ? 'happy' : 'open',
      blush: t > 0.5 && t < 1.86,
    },
    ahead: (g) => {
      // 긁는 자리의 짧은 줄 둘 (박자마다 자리를 바꾼다)
      if (rub) for (const x of [0, 1.5]) g.rect(hx + fx - 3 + x + (beat ? 0 : 0.5), hy + 0.5 + (x ? 0.5 : 0), 0.5, 1, '#FFFFFF')
      // 땀 한 방울: 머리 옆에 맺혀 천천히 흘러내리다 떨어진다
      if (t > 0.6 && t < 1.5) {
        const k = seg(t, 0.6, 1.5)
        const fall = Math.max(0, k - 0.7) / 0.3
        g.rect(hx - fx + 0.5, Math.max(0, hy - 1.5 - k * 1.5 - fall * fall * (h.top - 3)), 0.5, fall > 0 ? 0.5 : 1, SWEAT)
      }
    },
  }
}

/* 발 까딱까딱 (기다릴 때) */
const toetap: Play = (t, _seed, kind) => {
  const h = headOf(kind)
  // 발끝을 까딱까딱(디딜 때마다 몸이 살짝 눌리고 발끝에서 먼지 한 톨), 팔은 반 박자 늦게 톡톡, 고개는 느리게 갸웃 → 이쪽을 흘끗(발이 잠깐 멈춤) → 다시 까딱 → 제자리
  const on = t > 0.1 && t < 2.16
  const glance = t > 1.2 && t < 1.7
  const tapping = on && !glance
  const b = (t * 2.6) % 1
  const ab = (t * 2.6 + 0.5) % 1
  const raise = tapping ? Math.max(0, 1 - b / 0.45) : 0
  const hit = tapping && b >= 0.45 && b < 0.7
  const amp = Math.min(1, t / 0.2) * (t > 2.16 ? Math.max(0, 1 - (t - 2.16) / 0.2) : 1)
  return {
    sy: 1 - (hit ? 0.03 : 0) * amp,
    tilt: (Math.sin(t * 2.6) * 3 - 2) * amp + key(t, [[1.16, 0], [1.3, 3, 'out'], [1.62, 3], [1.76, 0]]),
    front: -26 * raise * amp,
    pose: {
      look: glance ? 1 : on ? -1 : undefined,
      armF: tapping && ab < 0.4 ? 0 : on ? -1 : 0,
      armB: on ? -1 : 0,
      eyes: 'open',
    },
    ahead: (g) => {
      if (hit) g.rect(Math.min(9, h.r) - 1 + (b - 0.45) * 6, 0.5 + (b - 0.45) * 3, 0.5, 0.5, '#E9DFCB')
    },
  }
}

/* 축 처졌다 으쌰 (틀렸을 때) */
const GLOOM = '#7E8DB5'
const GLOOM_D = '#5C6A92'
const droop: Play = (t, _seed, kind) => {
  const h = headOf(kind)
  // 앗(움찔) → 축 처짐, 머리 위에 처진 줄이 한 박자 늦게 내려앉음 → 도리도리, 한숨 → 더 움츠렸다 으쌰! 줄이 날아감 → 착지, 먼지
  const up = key(t, [[0, 0], [0.08, 0.6, 'out'], [0.18, 0, 'in'], [1.5, 0], [1.68, 2.4, 'out'], [1.76, 2.4], [1.9, 0, 'in'], [2.06, 0], [2.14, 0.4, 'out'], [2.22, 0, 'in']])
  const sy = key(t, [[0, 1], [0.08, 1.06, 'out'], [0.22, 1], [0.56, 0.82, 'out'], [1.24, 0.84], [1.48, 0.74, 'out'], [1.6, 1.16, 'out'], [1.76, 1.04], [1.9, 1.05], [1.96, 0.82, 'out'], [2.12, 1.05, 'out'], [2.26, 1]])
  const tilt = key(t, [[0.18, 0], [0.56, 17, 'over'], [1.24, 15], [1.48, 20], [1.62, -7, 'out'], [1.9, -3], [2.0, 4], [2.2, 0]])
  const sway = t > 0.62 && t < 1.24 ? Math.sin(seg(t, 0.62, 1.24) * Math.PI * 4) * 0.45 : 0
  const sad = t > 0.22 && t < 1.5
  const yay = t >= 1.5
  const tuck = key(t, [[1.52, 0], [1.66, 1, 'out'], [1.78, 1], [1.9, 0, 'in']])
  const fall = key(t, [[0.3, 0], [0.62, 1, 'out']])
  const blow = seg(t, 1.52, 1.86)
  const [hx, hy] = crown(h.top, tilt, sy, sway, up)
  return {
    dx: sway, up, sy, sx: 1 + (1 - sy) * 0.4, tilt,
    rear: tuck * 26, front: tuck * -20,
    pose: {
      armF: yay ? (t < 2.14 ? 2 : t < 2.26 ? 1 : 0) : t > 0.22 ? -1 : 0,
      armB: yay ? (t < 2.14 ? 2 : 0) : t > 0.22 ? -1 : 0,
      eyes: t < 0.2 ? 'wide' : t < 0.5 ? 'closed' : sad ? 'sleepy' : t < 2.2 ? 'happy' : 'open',
      blush: yay && t < 2.2,
    },
    behind: (g) => {
      if (t > 1.5 && t < 1.72) whoosh(g, up)
    },
    ahead: (g) => {
      if (fall > 0 && blow < 1) {
        // 머리 위 세 줄. 가운데가 가장 길고, 날아갈 때는 끊기며 흩어진다
        const y0 = hy + 4.5 - fall * 3 + blow * 7
        for (const [i, [x, n]] of ([[-3, 3], [0, 5], [3, 4]] as const).entries())
          for (let j = 0; j < n; j++) {
            if (blow > 0 && (j + i + Math.floor(blow * 6)) % 2) continue
            g.dot(hx + x + (i - 1) * blow * 3, y0 - j * 0.5 - (i % 2) * 0.5, j === n - 1 ? GLOOM_D : GLOOM)
          }
      }
      // 한숨: 입 앞에서 뽀얗게 퍼진다
      if (t > 0.86 && t < 1.3) {
        const k = seg(t, 0.86, 1.3)
        for (let i = 0; i < 3; i++) g.dot(hx + 6 + k * 4 + i * 0.6, hy - 5 - k * 1.2 + (i % 2) * 0.5, k > 0.6 && i === 2 ? '#C9D3E6' : '#EEF2FA')
      }
      burst(g, hx, hy + 1.5, seg(t, 1.56, 1.92), 10, 4.2)
      if (t > 1.7 && t < 2.2) for (const [i, [x, y]] of ([[-8, 2], [8, 3], [-5, 6], [6, 6.5]] as const).entries()) spark(g, x, h.top + y, Math.sin(t * 15 + i * 1.9) > 0.1)
      for (const d of [-1, 1]) dust(g, d * 4.5, seg(t, 1.94, 2.3), d)
    },
  }
}

/* 별 따기 (연속 정답) */
const STAR = ['....w....', '....y....', '...wyy...', 'wyyyyyyyd', '.wyyyyyd.', '..yyyyd..', '..yyyyd..', '.wyy.ydd.', '.yd...dd.']
const STAR_PAL = { w: '#FFF6C9', y: '#FFD66B', d: '#E0A233' }
const STAR_UP: readonly Key[] = [[0.58, 0], [0.9, 4.6, 'out'], [1.06, 4.6], [1.34, 0, 'in'], [1.62, 0], [1.74, 1.1, 'out'], [1.86, 0, 'in'], [1.98, 0.6, 'out'], [2.08, 0, 'in']]
const STAR_SY: readonly Key[] = [[0.3, 1], [0.56, 0.76, 'out'], [0.66, 1.18, 'out'], [0.9, 1.04], [1.3, 1.06], [1.38, 0.78, 'out'], [1.56, 1.06, 'out'], [1.68, 1]]
/** 별을 잡는 때(초) */
const STAR_CATCH = 0.92
const starjump: Play = (t, _seed, kind) => {
  const h = headOf(kind)
  // 올려다봄 → 팔을 빼며 깊게 움츠림 → 쭉 뻗어 뛰어 꼭대기에서 별을 잡음 → 머리 위로 들고 한 바퀴 돌며 내려옴 → 쿵, 먼지 → 별을 번쩍, 폴짝폴짝 → 별이 빛살로 흩어짐
  const up = key(t, STAR_UP)
  const sy = key(t, STAR_SY)
  const spin = seg(t, 1.06, 1.34)
  const got = t >= STAR_CATCH
  const fade = seg(t, 2.08, 2.32)
  const tuck = key(t, [[0.6, 0], [0.78, 1, 'out'], [1.2, 1], [1.34, 0, 'in']])
  const HX = Math.min(9, h.r) - 0.5
  /** 별의 자리: 잡기 전에는 높이 떠서 까딱이고, 잡은 뒤에는 손을 따라온다 (돌 때는 머리 위 가운데) */
  const starAt = (u: number): [number, number] => {
    if (u < STAR_CATCH) return [HX, h.top + 6 + Math.sin(u * 5) * 0.3]
    const cy = crown(h.top, 0, key(u, STAR_SY), 0, key(u, STAR_UP))[1]
    return [key(u, [[STAR_CATCH, HX], [1.06, 0, 'out'], [1.4, 0], [1.6, HX, 'out']]), cy + key(u, [[STAR_CATCH, 1], [1.06, 2.4], [1.4, 2.4], [1.6, 1.8]])]
  }
  const [sx0, sy0] = starAt(t)
  const star = (g: Raster) => {
    if (fade >= 0.4) return
    // 지나온 자리에 남는 꼬리
    for (let i = 1; i <= 4; i++) {
      const [x, y] = starAt(t - i * 0.045)
      if (Math.hypot(x - sx0, y - sy0) > 0.6) g.dot(x, y, i < 3 ? '#FFE39A' : '#E0A233')
    }
    g.art(STAR, STAR_PAL, sx0 - 2.25, sy0 - 2.25)
  }
  const behindBody = spin > 0.25 && spin < 0.75
  return {
    up, sy, sx: 1 + (1 - sy) * 0.4,
    tilt: key(t, [[0.3, 0], [0.56, 9], [0.68, -6, 'out'], [0.9, 0], [1.34, 0], [1.4, 4], [1.6, 0]]),
    rear: tuck * 22, front: tuck * -16,
    turn: spin > 0 && spin < 1 ? ease(spin) : 0,
    pose: {
      look: 1, lookUp: t < STAR_CATCH,
      armF: t < 0.3 ? 1 : t < 0.6 ? -1 : t < 1.4 ? 3 : t < 1.6 ? 2 : t < 2.14 ? 3 : t < 2.26 ? 1 : 0,
      armB: t < 0.3 ? 0 : t < 0.6 ? -1 : t < STAR_CATCH ? 0 : t < 1.4 ? 3 : t < 2.14 ? 1 : 0,
      eyes: !got ? 'open' : t < 1.34 ? 'happy' : t < 1.6 ? 'closed' : t < 2.14 ? 'star' : t < 2.3 ? 'happy' : 'open',
      blush: got && t < 2.3,
    },
    behind: (g) => {
      if (t > 0.6 && t < 0.84) whoosh(g, up)
      if (behindBody) star(g)
    },
    ahead: (g) => {
      if (!behindBody) star(g)
      // 떠 있는 별 둘레의 반짝임, 잡는 순간의 빛살
      if (!got) for (const [i, [x, y]] of ([[-3, 1.5], [3, 2.5], [2.5, -2.5]] as const).entries()) spark(g, sx0 + x, sy0 + y, Math.sin(t * 13 + i * 2.2) > 0.2)
      burst(g, sx0, sy0, seg(t, STAR_CATCH, 1.2), 8, 3.4)
      for (const d of [-1, 1]) dust(g, d * 4.5, seg(t, 1.36, 1.74), d, 6)
      if (t > 1.6 && fade < 0.4) for (const [i, [x, y]] of ([[-3, 2], [3, 2.5], [0, 3.5]] as const).entries()) spark(g, sx0 + x, sy0 + y, Math.sin(t * 15 + i * 2) > 0)
      burst(g, sx0, sy0, fade, 10, 4.5)
    },
  }
}

/* 결승 테이프 끊기 (목표를 채웠을 때) */
/** 띠의 이쪽 끝과 기둥 (몸 가운데에서 앞으로), 띠 높이 */
const TAPE_X = 9.5
const POST_X = 16.5
const TAPE_Y = 5
/** 가슴이 띠를 두 칸 밀고 들어가 끊어지는 때(초) */
const TAPE_CUT = 1.04
const TAPE_RED = '#E2504C'
const TAPE_CREAM = '#FFF8EA'
const finish: Play = (t) => {
  // 뒷걸음 → 출발 자세(숙이고 한 발 뒤로) → 다다다 달려 가슴으로 띠를 밀다 끊음 → 뒤로 젖히며 멈춤, 먼지 → 두 팔 번쩍, 점점 낮게 세 번 폴짝 → 뒷걸음으로 제자리
  const dx = key(t, [[0, 0], [0.34, -2, 'out'], [0.62, -2], [1.1, 4.6, 'in'], [1.3, 5, 'out'], [2.2, 5], [2.72, 0]])
  const ready = t >= 0.34 && t < 0.62
  const run = t >= 0.62 && t < 1.12
  const walk = t < 0.34 || (t > 2.2 && t < 2.72)
  const step = Math.floor(t * (run ? 14 : 8)) % 2
  const hopping = t > 1.36 && t < 2.2
  const hk = seg(t, 1.36, 2.2)
  const hi = Math.min(2, Math.floor(hk * 3))
  const hp = hk * 3 - hi
  const up = hopping ? Math.sin(hp * Math.PI) * [2.6, 2, 1.3][hi] : 0
  const since = seg(t, TAPE_CUT, TAPE_CUT + 0.9)
  const chest = dx + 9
  return {
    dx, up,
    tilt: key(t, [[0, 0], [0.3, -5], [0.44, 0], [0.6, 15, 'out'], [0.7, 20], [1.06, 20], [1.2, -13, 'out'], [1.36, 0, 'out'], [2.2, 0], [2.32, -4], [2.7, 0]]),
    sy: hopping ? (hp < 0.12 || hp > 0.9 ? 0.9 : hp < 0.3 ? 1.1 : 1) : key(t, [[0.36, 1], [0.58, 0.86, 'out'], [0.68, 1.04], [1.1, 1], [1.2, 0.9, 'out'], [1.34, 1]]),
    rear: run ? (step ? 46 : -16) : walk ? (step ? 20 : -10) : ready ? key(t, [[0.36, 0], [0.56, 34, 'out']]) : hopping ? Math.sin(hp * Math.PI) * 18 : 0,
    front: run ? (step ? -16 : 46) : walk ? (step ? -10 : 20) : ready ? -8 : hopping ? Math.sin(hp * Math.PI) * -14 : 0,
    pose: {
      look: 1,
      armF: run ? (since > 0 ? 2 : step ? 1 : 0) : ready ? -1 : hopping ? (up > 0.8 ? 3 : 2) : t >= 1.12 && t <= 1.36 ? 2 : 0,
      armB: run ? (step ? 0 : 1) : ready ? -1 : hopping ? (up > 0.8 ? 3 : 2) : t >= 1.12 && t <= 1.36 ? 1 : 0,
      eyes: since > 0 && t < 2.6 ? 'happy' : 'open', blush: hopping,
    },
    behind: (g) => {
      // 기둥과 금빛 꼭지 (오른쪽 반은 그늘)
      g.rect(POST_X, 0, 1, 8, '#C9C3B8')
      g.rect(POST_X + 0.5, 0, 0.5, 8, '#A8A196')
      g.rect(POST_X - 0.25, 8, 1.5, 1, '#F0B940')
      g.rect(POST_X, 8.5, 0.5, 0.5, '#FFE9A8')
      // 달릴 때 뒤로 남는 바람 줄
      if (run) for (const [i, y] of [3, 5.5, 8].entries()) g.rect(dx - 11 - ((i + step) % 2) * 2, y, 2.5 + ((i + step) % 2) * 1.5, 0.5, '#FFFFFF')
    },
    ahead: (g) => {
      /** 바둑무늬 띠 한 마디 (반 칸 둘) */
      const check = (x: number, y: number, i: number) => {
        g.dot(x, y + 0.5, i % 2 ? TAPE_CREAM : TAPE_RED)
        g.dot(x, y, i % 2 ? TAPE_RED : TAPE_CREAM)
      }
      if (since === 0) {
        // 팽팽한 띠: 닿기 전에는 가운데가 살짝 처지고, 가슴이 닿으면 이쪽 끝이 밀려 들어가며 팽팽해진다
        const x0 = Math.max(TAPE_X, chest)
        const n = Math.round((POST_X - x0) * 2)
        for (let i = 0; i < n; i++) check(x0 + i / 2 + 0.25, TAPE_Y - (chest > TAPE_X ? 0 : Math.sin((i / Math.max(1, n - 1)) * Math.PI) * 0.6), i)
      } else {
        // 기둥 쪽 조각: 아래로 떨어져 흔들리다 멎는다
        const a = (key(since, [[0, 0], [0.25, 108, 'out'], [0.45, 78], [0.65, 96], [0.85, 90]]) * Math.PI) / 180
        for (let i = 0; i < 7; i++) check(POST_X - Math.cos(a) * i * 0.5, TAPE_Y + 0.25 - Math.sin(a) * i * 0.5, i)
        // 몸 쪽 조각: 가슴에 걸렸다가 머리 위로 휘날려 뒤로 넘어간다. 마디마다 조금씩 늦다
        if (since < 1)
          for (let i = 0; i < 8; i++) {
            const s = clamp01(since * 1.15 - i * 0.035)
            check(chest - s * 15 + (1 - s) * 0.5, TAPE_Y + Math.sin(s * Math.PI) * 8.5 - s * 2.5 + Math.sin(s * 14 + i * 0.9) * 0.5 * s, i)
          }
      }
      confetti(g, TAPE_X + 2, TAPE_Y + 1, seg(t, TAPE_CUT, TAPE_CUT + 1.15), 16, 9)
      if (run) dust(g, dx - 5, (t * 7) % 1, -1, 3)
      dust(g, dx + 6, seg(t, 1.1, 1.5), 1, 7)
      if (hopping && hi > 0) for (const d of [-1, 1]) dust(g, dx + d * 4.5, hp / 0.35, d, 3)
      for (const d of [-1, 1]) dust(g, dx + d * 4.5, seg(t, 2.2, 2.5), d, 3)
      if (hopping) for (const [i, [x, y]] of ([[-9, 9], [9, 11], [0, 15]] as const).entries()) spark(g, dx + x, y, Math.sin(t * 12 + i * 2) > 0)
    },
  }
}

/** 앞쪽에 필요한 자리 (칸). 모자라면 무대가 넓은 쪽을 보게 한다 */
export const RICH_ROOM: Partial<Record<string, number>> = { skate: 14, snowman: 19, sled: 23, letter: 23, finish: 19 }

/** 촘촘하게 그릴 때의 몸짓 길이(초). 단순하게 그릴 때는 CLAWD_MOVES 의 길이 */
export const RICH_SEC: Partial<Record<string, number>> = { skate: SKATE_SEC, snowman: SNOWMAN_SEC, sled: SLED_SEC, letter: LETTER_SEC }

/** 풍부한 몸짓 목록 */
export const RICH: Partial<Record<string, Play>> = { skate, snowman: buildSnowman, sled, letter, fist, nodnod, ahem, phew, droop, scratch, exhale, fever, starjump, drum, finish, toetap }

/** 12/25 에 촘촘한 판이 생긴 「마음이 보이는 몸짓」. 길이는 단순한 판과 같다 (RICH_SEC 에 넣지 않는다) */
export const FEEL_FINE: readonly string[] = ['fist', 'nodnod', 'ahem', 'phew', 'droop', 'scratch', 'exhale', 'fever', 'starjump', 'drum', 'finish', 'toetap']

/** pose.rich 가 있으면 여기서 그린다. 그렸으면 true */
export function drawRich(c: CanvasRenderingContext2D, x: number, ground: number, p: number, pose: ClawdPose, face: 1 | -1, kind: PixelKind): boolean {
  const r = pose.rich
  const play = r && RICH[r.m]
  if (!r || !play || kind === 'worm') return false
  drawScene(c, x, ground, p, play(r.t, r.seed, kind), pose, face, kind)
  return true
}
