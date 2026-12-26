/*
 * 촘촘한 층 (12/25): 어느 몸짓에나 얹는 사이 장면. 몸짓을 다시 쓰지 않고, 같은 몸짓의 앞뒤 시각을 몇 번 더 물어
 * 예비 동작 · 따라오는 움직임 · 겹치는 움직임 · 가감속을 채운다. 설정 「움직임 그림」이 촘촘하게일 때만 쓴다.
 *   - 팔: 한 칸씩 뚝뚝 바뀌던 것을 반 칸 사이 장면으로 잇는다. 몸이 솟을 땐 팔이 반 칸 처지고, 떨어질 땐 뜬다 (겹침)
 *   - 뜀: 뜨기 직전에 낮고 넓게 움츠리고(예비), 솟을 땐 길쭉하게, 닿는 순간 눌리며 먼지, 그 뒤 살짝 지나쳤다 돌아온다
 *   - 기울기 · 숙이기: 움직이는 동안 조금 더 나아갔다가(따라오기), 멈춘 뒤 반대로 살짝 되튄다
 *   - 눈: 몸보다 한 박자 먼저 돌아가고, 방향이 바뀌는 순간 깜빡인다
 * 상태를 두지 않는다. 같은 (몸짓, 시각)이면 늘 같은 모습이 나온다. 몸짓이 이미 눌림을 적어 둔 구간은 건드리지 않는다.
 */
import type { ClawdPose } from '../components/clawd'
import { clamp01 } from '../components/motionKit'
import { backArm, frontArm } from './body'
import type { PixelKind } from '../components/clawd'
import type { Raster } from './raster'
import { drawScene, type Scene } from './scene'

export type PoseAt = (t: number) => { pose: ClawdPose; lift: number }

const half = (v: number) => Math.round(v * 2) / 2
/** 뜬 것으로 치는 높이 (무대 단위, 0.075 = 한 칸) */
const AIR = 0.012

export function fineLayer(at: PoseAt, t: number, T: number): { pose: ClawdPose; lift: number } {
  const now = at(t)
  const p: ClawdPose = { ...now.pose }
  // 누웠거나 앉은 몸짓, 땅속에 든 순간은 그대로 둔다
  if (p.lie || p.sit || (p.sink ?? 0) > 0 || p.rot) return now
  const back = (d: number) => at(Math.max(0, t - d))
  const fwd = (d: number) => at(Math.min(T, t + d))
  const a1 = back(0.04)
  const a2 = back(0.08)
  const b1 = fwd(0.07)

  /* ---------- 뜀: 예비 · 늘임 · 착지 · 되튐 ---------- */
  const L = now.lift
  const Lp = a2.lift
  const Lpp = back(0.17).lift
  const Ln = fwd(0.09).lift
  const authored = p.sy !== undefined && Math.abs(p.sy - 1) > 0.02
  let rise = 0
  if (!authored) {
    let sy = 1
    let sx = 1
    if (L <= AIR && Ln > AIR * 2.5) {
      const k = clamp01(Ln / 0.08)
      sy = 1 - 0.09 * k
      sx = 1 + 0.05 * k
    } else if (L <= AIR && Lp > AIR * 2.5) {
      sy = 0.9
      sx = 1.06
      if (p.dust === undefined && !p.extra) p.dust = a1.lift > AIR ? 0.2 : 0.5
    } else if (L <= AIR && Lpp > AIR * 2.5) {
      sy = 1.035
      sx = 0.985
      if (p.dust === undefined && !p.extra) p.dust = 0.8
    } else if (L > AIR) {
      const v = (Ln - Lp) / 0.17
      const s = Math.min(0.09, Math.abs(v) * 0.11)
      sy = 1 + s
      sx = 1 - s * 0.5
      rise = v
    }
    if (sy !== 1) {
      p.sy = (p.sy ?? 1) * sy
      p.sx = (p.sx ?? 1) * sx
    }
  }

  /* ---------- 팔: 사이 장면 + 겹침 ---------- */
  const f = half((frontArm(p) + frontArm(a1.pose) + frontArm(a2.pose)) / 3)
  const b = half((backArm(p) + backArm(a1.pose) + backArm(a2.pose)) / 3)
  // 몸이 빠르게 솟으면 팔이 처지고, 떨어지면 뜬다 (들고 있지 않은 팔만)
  const drag = rise > 0.9 ? -0.5 : rise < -0.9 ? 0.5 : 0
  const front = f + (frontArm(p) <= 0 ? drag : 0)
  const rear = b + (backArm(p) <= 0 ? drag : 0)
  if (front !== frontArm(p)) p.armF = front
  if (rear !== backArm(p)) p.armB = rear

  /* ---------- 기울기 · 숙이기: 따라오기와 되튐 ---------- */
  const b9 = back(0.09).pose
  const b18 = back(0.18).pose
  for (const k of ['lean', 'bend'] as const) {
    const x0 = now.pose[k] ?? 0
    const x1 = b9[k] ?? 0
    const x2 = b18[k] ?? 0
    const d = x0 - x1
    if (Math.abs(d) > 0.02) p[k] = x0 + 0.45 * d
    else if (Math.abs(x1 - x2) > 0.15) p[k] = x0 - 0.16 * (x1 - x2)
  }

  /* ---------- 눈: 먼저 가고, 돌 때 깜빡 ---------- */
  const lookNext = b1.pose.look
  if (lookNext !== undefined && lookNext !== p.look) p.look = lookNext
  const before = back(0.05).pose.look ?? 0
  const after = fwd(0.05).pose.look ?? 0
  const eyes = p.eyes ?? 'open'
  if (before !== after && Math.abs(before - after) >= 1 && eyes === 'open' && t > 0.06) p.blink = true

  /* ---------- 장면 그리기에 넘길 것: 빠르기와 착지 · 도약의 진행 ---------- */
  const x = (q: ClawdPose) => q.fwd ?? 0
  const land = L > AIR ? undefined : a1.lift > AIR ? 0.12 : Lp > AIR ? 0.32 : Lpp > AIR ? 0.6 : back(0.26).lift > AIR ? 0.88 : undefined
  const off = L <= AIR && Ln > AIR * 2.5 ? clamp01(Ln / 0.08) : undefined
  p.auto = { vy: L > AIR ? (Ln - Lp) / 0.17 : 0, air: L > AIR, land, off, vx: (x(b1.pose) - x(a2.pose)) / 0.15 }
  if (land !== undefined) p.dust = undefined
  return { pose: p, lift: L }
}

/* ---------- 촘촘한 판으로 그리기 ---------- */

const DUSTS = ['#EFE6D2', '#D8CCB2', '#BFB296']
/** 먼지: 발 옆에서 낮게 퍼지며 떠올랐다 흩어진다 (반 칸, k = 0~1) */
function dustFx(g: Raster, x0: number, dir: number, k: number, n = 6) {
  if (k <= 0 || k >= 1) return
  for (let i = 0; i < n; i++) {
    const v = 0.5 + ((i * 37) % 10) / 12
    const dx = dir * (0.6 + k * (2.2 + v * 2.6))
    const dy = Math.sin(Math.min(1, k * 1.2) * Math.PI) * (0.5 + ((i * 53) % 10) / 9) + k * 0.6
    if (k > 0.55 + (i % 3) * 0.15) continue
    const s = k < 0.4 && i % 2 === 0 ? 1 : 0.5
    g.rect(x0 + dx - s / 2, Math.max(0, dy), s, s, DUSTS[i % 3])
  }
}
/** 빠르게 오르내릴 때 몸 옆에 남는 짧은 줄 */
function speedFx(g: Raster, up: number, vy: number) {
  const n = Math.min(3, Math.floor(Math.abs(vy) / 1.1))
  for (let i = 0; i < n; i++) {
    const x = (i % 2 ? 1 : -1) * (7.5 + i * 0.5)
    const y = vy > 0 ? up - 0.5 - i * 1.2 : up + 9 + i * 1.2
    g.rect(x, Math.max(0, y), 0.5, 1.5, 'rgba(255,255,255,0.55)')
  }
}

/**
 * 촘촘하게: 보통 몸짓도 반 칸 장면으로 그린다 (스케이트 · 눈썰매와 같은 길).
 * 몸은 엉덩이를 축으로 진짜로 기울고(계단처럼 밀지 않는다), 다리는 뛰면 뒤로 끌렸다 꼭대기에서 모으고 내려올 땐 앞으로 뻗는다.
 * 닿는 순간과 박차는 순간엔 발 옆에서 먼지가 반 칸으로 인다. 그렸으면 true
 */
export function drawAuto(c: CanvasRenderingContext2D, x: number, ground: number, p: number, pose: ClawdPose, face: 1 | -1, kind: PixelKind): boolean {
  const a = pose.auto
  if (!a || kind === 'worm') return false
  const up = pose.up ?? 0
  const L = pose.legs
  let rear = 0
  let front = 0
  if (a.air) {
    // 오를 땐 끌리고(뒤로), 꼭대기에선 모으고, 내릴 땐 닿을 곳으로 뻗는다. 각이 크면 다리가 끊겨 보여서 20° 안쪽으로
    const k = clamp01((a.vy + 1.4) / 2.8)
    rear = -8 + 28 * k
    front = -18 + 28 * k
    if (Math.abs(a.vy) < 0.5) {
      rear = 20
      front = -18
    }
  } else if (L) {
    rear = L[0] || L[1] ? 20 : L[2] || L[3] ? -6 : 0
    front = L[2] || L[3] ? -20 : L[0] || L[1] ? 6 : 0
  }
  // 기울기: 크게 숙일 때(12° 넘게)만 진짜로 돌린다. 작은 기울기를 돌리면 몸에 계단 한 칸이 생겨 깨져 보인다.
  // 그럴 땐 몸을 그만큼 옆으로 밀고 발은 제자리에 둔다 (무게가 실리는 쪽으로 다리가 눕는다)
  const cells = (pose.bend ?? 0) + (pose.lean ?? 0) * face
  const deg = cells * 5.7 + Math.max(-5, Math.min(5, a.vx * 1.1))
  const turn = Math.abs(deg) >= 12
  const slide = turn ? 0 : Math.round(cells * 0.6 * 2) / 2
  if (!a.air && slide) {
    const plant = (Math.atan(slide / 2) * 180) / Math.PI
    rear += plant
    front += plant
  }
  const scene: Scene = {
    pose: { ...pose, legs: undefined, dust: undefined, auto: undefined },
    dx: (pose.dx ?? 0) * face + (pose.fwd ?? 0) + slide,
    up,
    tilt: turn ? deg : 0,
    sx: pose.sx,
    sy: pose.sy,
    rear,
    front,
    behind: (g) => {
      if (a.land !== undefined) {
        dustFx(g, -5.5 + (pose.fwd ?? 0), -1, a.land)
        dustFx(g, 5.5 + (pose.fwd ?? 0), 1, a.land)
      }
      if (a.off !== undefined && a.off > 0.5) dustFx(g, (pose.fwd ?? 0) - 4, -1, (a.off - 0.5) * 0.7, 3)
      if (a.air) speedFx(g, up, a.vy)
    },
  }
  // 부르는 쪽(무대, 카드 팩, 견주기 화면)은 예전 그리기에 맞춰 뜬 높이만큼 바닥을 이미 올려서 준다.
  // 장면도 up 만큼 올리니 그대로 두면 두 배로 뛴다 (12/26 코드 검토). 바닥을 제자리로 돌려 장면이 한 번만 올리게 한다:
  // 먼지는 진짜 바닥에서 일고, 낮은 무대에서 머리가 잘리지 않게 막는 장치도 그대로 듣는다
  drawScene(c, x, ground + up * p, p, scene, pose, face, kind)
  return true
}

/* ---------- 화분이 ---------- */

export type PlantLike = { sway: number; lift: number; sy: number; dx?: number }
/** 화분이 몸짓에도 같은 층: 뜨기 전 움츠림, 닿을 때 눌림, 흔들림이 멈춘 뒤 되튐 */
export function finePlant<P extends PlantLike>(at: (t: number) => P, t: number, T: number): P {
  const now = at(t)
  const back = (d: number) => at(Math.max(0, t - d))
  const fwd = (d: number) => at(Math.min(T, t + d))
  const out = { ...now }
  // 화분이의 lift 는 칸 단위
  const [L, Lp, Lpp, Ln] = [now.lift, back(0.08).lift, back(0.17).lift, fwd(0.09).lift]
  if (Math.abs(now.sy - 1) <= 0.02) {
    if (L <= 0.1 && Ln > 0.3) out.sy = now.sy * (1 - 0.07 * clamp01(Ln / 1.2))
    else if (L <= 0.1 && Lp > 0.3) out.sy = now.sy * 0.92
    else if (L <= 0.1 && Lpp > 0.3) out.sy = now.sy * 1.03
    else if (L > 0.1) out.sy = now.sy * (1 + Math.min(0.06, Math.abs(Ln - Lp) * 0.04))
  }
  const s1 = back(0.1).sway
  const s2 = back(0.2).sway
  const d = now.sway - s1
  if (Math.abs(d) > 0.05) out.sway = now.sway + 0.4 * d
  else if (Math.abs(s1 - s2) > 0.4) out.sway = now.sway - 0.18 * (s1 - s2)
  return out
}
