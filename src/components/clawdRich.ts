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
import { spark, spray, puff, track } from '../charkit/fx'
import { key } from '../charkit/keys'
import { xf } from '../charkit/raster'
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

/** 앞쪽에 필요한 자리 (칸). 모자라면 무대가 넓은 쪽을 보게 한다 */
export const RICH_ROOM: Partial<Record<string, number>> = { skate: 14, snowman: 19, sled: 23, letter: 23 }

/** 촘촘하게 그릴 때의 몸짓 길이(초). 단순하게 그릴 때는 CLAWD_MOVES 의 길이 */
export const RICH_SEC: Partial<Record<string, number>> = { skate: SKATE_SEC, snowman: SNOWMAN_SEC, sled: SLED_SEC, letter: LETTER_SEC }

/** 풍부한 몸짓 목록 */
export const RICH: Partial<Record<string, Play>> = { skate, snowman: buildSnowman, sled, letter }

/** pose.rich 가 있으면 여기서 그린다. 그렸으면 true */
export function drawRich(c: CanvasRenderingContext2D, x: number, ground: number, p: number, pose: ClawdPose, face: 1 | -1, kind: PixelKind): boolean {
  const r = pose.rich
  const play = r && RICH[r.m]
  if (!r || !play || kind === 'worm') return false
  drawScene(c, x, ground, p, play(r.t, r.seed, kind), pose, face, kind)
  return true
}
