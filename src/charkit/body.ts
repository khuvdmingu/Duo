/*
 * 몸을 그릴 때 같이 쓰는 것 (12/23, clawdFriends.ts 에서 옮김): 자세 읽기 · 눈 · 짧은 팔다리
 */
import type { ClawdEyes, ClawdPose } from '../components/clawd'
import { fancyEye, isFancyEye } from '../components/clawdLooks'
import type { Put } from '../components/motionKit'

export const EYE = '#1b1310'
export const WHITE = '#FFF8EA'

export const frontArm = (p: ClawdPose) => p.armF ?? (p.cheer ? 2 : (p.wave ?? 0))
export const backArm = (p: ClawdPose) => p.armB ?? (p.cheer ? 2 : 0)
export const legsOf = (p: ClawdPose) => p.legs ?? [0, 0, 0, 0]
export const standing = (p: ClawdPose) => !p.lie && !p.sit
export const eyesOf = (p: ClawdPose): ClawdEyes => (p.lie || p.blink ? 'closed' : (p.eyes ?? 'open'))

/** 눈 모양 (세로 막대 · 감음 · 웃음 · 놀람) — 친구들이 같이 쓴다. (c0, r0) = 왼눈 위칸, gap = 두 눈 사이 */
export function eyesAt(pose: ClawdPose, put: Put, c0: number, r0: number, gap: number, one = false) {
  const E = EYE
  const eyes = eyesOf(pose)
  const lx = Math.round(pose.look ?? 0)
  const up = pose.lookUp ? -1 : 0
  for (const c of one ? [c0] : [c0, c0 + gap]) {
    if (isFancyEye(eyes)) fancyEye(put, eyes, c, r0, c !== c0 || one, E)
    else if (eyes === 'closed') put(c - 1, r0 + 1, 2, 1, E, 1)
    else if (eyes === 'happy') {
      put(c - 1, r0 + 1, 1, 1, E, 1)
      put(c, r0, 1, 1, E, 1)
      put(c + 1, r0 + 1, 1, 1, E, 1)
    } else if (eyes === 'wide') put(c + lx, r0 - 1, 1, 3, E, 1)
    else put(c + lx, r0 + up, 1, 2, E, 1)
  }
}

/** 줄마다 [줄, 왼 칸, 너비] 로 몸을 채운다 */
export const rows = (put: Put, list: [number, number, number][], color: string) => list.forEach(([r, c, w]) => put(c, r, w, 1, color))

/** 짧은 팔 하나 (2×2 칸). at = [뒤팔 칸, 앞팔 칸], row = 팔을 내렸을 때 줄 */
export function stubArm(pose: ClawdPose, put: Put, front: boolean, at: readonly [number, number], row: number, color: string, tip = color) {
  const h = Math.max(-1, front ? frontArm(pose) : backArm(pose))
  const z = front ? undefined : -1
  put(at[front ? 1 : 0], row - h, 2, 2, color, z)
  put(at[front ? 1 : 0] + (front ? 1 : 0), row - h, 1, 1, tip, front ? 1 : -1)
}
/** 짧은 다리 넷 (걸을 때 번갈아 든다). 앉거나 누우면 안 그린다 */
export function stubLegs(pose: ClawdPose, put: Put, at: readonly [number, number, number, number], color: string, foot = color) {
  if (!standing(pose)) return
  const L = legsOf(pose)
  at.forEach((c, i) => {
    put(c, 8, 1, 1, color)
    if (!L[i]) put(c, 9, 1, 1, foot)
  })
}

/** 작은 입 (반 칸). 두 눈의 가운데 줄 c 를 축으로: line 한 줄 · smile 웃음 · o 동그라미. 놀란 눈이면 저절로 동그라미 */
export function mouth(pose: ClawdPose, put: Put, c: number, r: number, shape: 'line' | 'smile' | 'o' = 'smile') {
  const wide = eyesOf(pose) === 'wide'
  const m = c + (wide ? Math.round(pose.look ?? 0) : 0)
  if (wide || shape === 'o') return put(m - 0.5, r, 1, 1, EYE, 1)
  put(m - 1, r + (shape === 'smile' ? 0.5 : 0), 2, 0.5, EYE, 1)
  if (shape === 'smile') for (const d of [-1.5, 1]) put(m + d, r, 0.5, 0.5, EYE, 1)
}
