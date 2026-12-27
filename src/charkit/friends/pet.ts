/*
 * 고양이와 강아지 (12/27): 전치사 그림(public/img/preps)에 나오는 둘을 픽셀 친구로 옮겼다. 색도 그림에서 가져왔다
 *   고양이: 세모 귀, 이마 줄무늬, 수염, 높이 세운 꼬리 (진돗개와 색이 가까워 줄무늬와 꼬리로 가른다)
 *   강아지: 옆으로 늘어진 귀, 큰 코, 흔드는 꼬리
 */
import type { ClawdPose } from '../../components/clawd'
import type { Put } from '../../components/motionKit'
import { EYE, eyesAt, eyesOf, mouth, rows, stubArm, stubLegs } from '../body'
import type { FriendDef } from '../friend'

const H = 0.5

function cat(pose: ClawdPose, put: Put) {
  const F = '#F5A93F'
  const F_D = '#C9772A'
  const F_L = '#FFE0A8'
  const sway = pose.legs?.[0] || pose.cheer ? H : 0
  // 높이 세워 끝이 굽은 꼬리
  put(1, 1, 1, 6, F, -1)
  put(H - sway, -1, 1, 2, F, -1)
  put(H - sway, -1, 1, 1, F_D, -1)
  put(1, 3, 1, 1, F_D, -1)
  stubArm(pose, put, false, [2, 14], 5, F_D)
  // 세모 귀
  for (const [c, tip] of [[3, 3], [12, 14]] as const) {
    put(c, -1, 3, 1, F)
    put(tip === 3 ? c : c + 1, -2, 2, 1, F)
    put(tip, -3, 1, 1, F)
    put(tip === 3 ? 3.5 : 13.5, -1.5, 1, 1.5, '#F28B82', 1)
  }
  rows(put, [[0, 3, 12], [1, 3, 12], [2, 3, 12], [3, 3, 12], [4, 3, 12], [5, 4, 10], [6, 4, 10], [7, 4, 10]], F)
  // 이마와 옆구리 줄무늬
  put(8.5, 0, 1, 1.5, F_D, 1)
  for (const c of [7, 10.5]) put(c, 0, H, 1, F_D, 1)
  for (const r of [5.5, 6.5]) {
    put(4, r, 1.5, H, F_D, 1)
    put(12.5, r, 1.5, H, F_D, 1)
  }
  // 배와 주둥이
  rows((c, r, w, h, col) => put(c, r, w, h, col, 1), [[4, 7, 4], [6, 7, 4], [7, 7, 4]], F_L)
  // 코와 수염
  put(8.5, 3.5, 1, H, '#D9626A', 1)
  for (const r of [3.5, 4.5]) {
    put(3, r, 1.5, H, F_D, 1)
    put(13.5, r, 1.5, H, F_D, 1)
  }
  eyesAt(pose, put, 6, 2, 5)
  mouth(pose, put, 9, 4)
  stubArm(pose, put, true, [2, 14], 5, F_D)
  stubLegs(pose, put, [5, 7, 10, 12], F, F_L)
}

function puppy(pose: ClawdPose, put: Put) {
  const P = '#8F9DF7'
  const P_D = '#5E6CCB'
  const P_L = '#D6DCFF'
  const wag = pose.legs?.[0] || pose.cheer ? 1 : 0
  // 위로 말려 흔드는 꼬리 (끝은 밝게)
  put(1, 6, 3, 1, P, -1)
  put(H - wag * H, 4.5, 1, 2, P, -1)
  put(H - wag, 3.5, 1, 1, P_L, -1)
  stubArm(pose, put, false, [2, 14], 5, P, P_L)
  rows(put, [[-1, 5, 8], [0, 4, 10], [1, 3, 12], [2, 3, 12], [3, 3, 12], [4, 3, 12], [5, 4, 10], [6, 4, 10], [7, 5, 8]], P)
  // 늘어진 귀: 머리 옆을 덮고 볼까지 내려온다
  for (const [top, side] of [[3, 2], [13, 14]] as const) {
    put(top, -H, 2, 1, P_D, 1)
    put(side, H, 2, 4, P_D, 1)
    put(side === 2 ? 2 : 14.5, 4.5, 1.5, H, P_D, 1)
  }
  // 주둥이와 배
  rows((c, r, w, h, col) => put(c, r, w, h, col, 1), [[3, 7, 4], [4, 6, 6], [6, 7, 4], [7, 7, 4]], P_L)
  put(8, 3, 2, 1, EYE, 1)
  eyesAt(pose, put, 6, 1, 5)
  mouth(pose, put, 9, 4.5)
  if (pose.cheer || eyesOf(pose) === 'happy') put(8.5, 5, 1, 1, '#F27C8D', 1)
  stubArm(pose, put, true, [2, 14], 5, P, P_L)
  stubLegs(pose, put, [5, 7, 10, 12], P, P_L)
}

export type PetKind = 'cat' | 'puppy'
export const PET_FRIENDS: Record<PetKind, FriendDef> = {
  cat: { name: '고양이', group: 'basic', talk: ['📦 상자는 못 참지', '😼 맞히는 거 다 봤어', '🐾 단어도 사냥이야', '☀️ 볕 좋은데 한 판 더?'], body: cat, knit: 0, spots: { blush: [4, 12, 4, 2], tear: [5, 12, 4], hand: [0, 1], head: -2, eye: 2 } },
  puppy: { name: '강아지', group: 'basic', talk: ['🐶 멍! 기다렸어', '🎾 한 판 더 던져 줘', '🦴 이 단어 묻어 둘까?', '💨 꼬리가 안 멈춰'], body: puppy, knit: 3, spots: { blush: [4, 12, 3, 2], tear: [5, 12, 3], hand: [0, 1], head: -1, eye: 1 } },
}
