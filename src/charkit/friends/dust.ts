/*
 * 먼지 친구 다섯 (12/27, 사용자: 「먼지의 경우 팔다리는 클라드처럼 유지한 형태로」).
 * 몸은 가장자리가 보풀보풀한 먼지 뭉치이고, 팔다리와 눈은 클라드와 같은 자리, 같은 크기다
 *   팔 = 1칸과 15칸에 두 칸짜리, 4줄에서 든 만큼 위로 · 다리 = 4, 6, 11, 13칸에 두 줄 · 눈 = 5칸과 12칸, 2줄 (clawd.ts clawdBody)
 * 널리 알려진 검은 먼지 요정과 닮지 않게, 까만색과 크고 흰 눈은 쓰지 않는다
 */
import type { ClawdPose } from '../../components/clawd'
import type { Put } from '../../components/motionKit'
import { EYE, backArm, eyesAt, eyesOf, frontArm, legsOf, rows, standing } from '../body'
import type { FriendDef } from '../friend'

const H = 0.5

/** 클라드의 팔 하나 (clawdBody 의 arm 과 같은 칸) */
function clawdArm(pose: ClawdPose, put: Put, front: boolean, color: string) {
  if (front) put(15, 4 - frontArm(pose), 2, 2, color)
  else put(1, 4 - backArm(pose), 2, 2, color, -1)
}
const deep = (pose: ClawdPose) => (pose.depth ?? 0) > 0
/** 클라드의 다리 넷 (clawdBody 와 같은 칸). 입체일 땐 맨 뒤 다리가 옆면 아래로 가고 그늘 색이다 */
function clawdLegs(pose: ClawdPose, put: Put, color: string, shade: string) {
  if (!standing(pose)) return
  const L = legsOf(pose)
  const at = deep(pose) ? [1, 5, 10, 13] : [4, 6, 11, 13]
  at.forEach((c, i) => put(c, 8, 1, L[i] ? 1 : 2, deep(pose) && i === 0 ? shade : color, deep(pose) ? 1 : 0))
}
/** 클라드의 눈 (입체일 땐 보는 쪽으로 한 칸). 감은 눈은 두 눈 다 바깥으로 뻗는다 */
function clawdEyes(pose: ClawdPose, put: Put) {
  const ex = deep(pose) ? 1 : 0
  if (eyesOf(pose) !== 'closed') return eyesAt(pose, put, 5 + ex, 2, 7)
  for (const c of [4, 12]) put(c + ex, 3, 2, 1, EYE, 1)
}

/** 뭉치의 몸통: 클라드의 상자(3~14칸, 0~7줄)에서 네 귀만 둥글린 것 */
const LUMP: [number, number, number][] = [[0, 5, 8], [1, 4, 10], [2, 3, 12], [3, 3, 12], [4, 3, 12], [5, 3, 12], [6, 3, 12], [7, 4, 10]]
/** 가장자리에 삐져나온 보풀 [칸, 줄, 너비, 높이]. 짝수째와 홀수째가 번갈아 흔들린다 */
const FUZZ: [number, number, number, number][] = [
  [4, -H, 1.5, H], [6, -1, 1, 1], [8, -H, 2, H], [11, -1, 1, 1], [12.5, -H, 1, 1],
  [3, H, 1, 1], [14, 0, 1, 1], [2, 1.5, 1, 1], [15, 1.5, 1, 1], [2.5, 3, H, 1], [15, 3, H, H],
  [2, 6.5, 1, 1], [15, 6.5, 1, 1], [3, 7, 1, 1], [14, 7.5, 1, H], [7.5, 8, 1, H], [9.5, 8, 1.5, H],
]
/** 걷거나 신날 때 보풀이 반 칸씩 들썩인다 */
const stir = (pose: ClawdPose) => (pose.legs?.[0] || pose.cheer || pose.breath ? H : 0)
function fuzz(pose: ClawdPose, put: Put, color: string, list = FUZZ) {
  const s = stir(pose)
  // 앉으면 8줄이 땅이고 입체일 땐 옆면이 다리와 붙는다. 그때는 아래로 나온 보풀을 뺀다
  const seated = !standing(pose) || deep(pose)
  list.forEach(([c, r, w, h], i) => seated && r >= 8 ? undefined : put(c, i % 2 && r < 1 ? r - s : r, w, h, color))
}

/** 회색 먼지 뭉치: 실오라기와 머리카락 한 올이 붙어 있다 */
function dust(pose: ClawdPose, put: Put) {
  const B = '#A9A4B8'
  const D = '#827C96'
  const L = '#CFCBDB'
  clawdArm(pose, put, false, B)
  fuzz(pose, put, B)
  rows(put, LUMP, B)
  for (const [c, r, w, h] of [[6, H, 2, H], [5, 1, 1, H], [10, 1, 1.5, H], [4, 4.5, 1, H], [7.5, 5, 1.5, H], [12.5, 5.5, 1.5, H], [9.5, 6.5, 1, H]] as const) put(c, r, w, h, L, 1)
  for (const [c, r, w, h] of [[8.5, 1.5, 1, H], [3.5, 5.5, 1.5, H], [6, 6.5, 1.5, H], [11, 4.5, 1, H], [13, 6.5, 1, H], [8, 7.5, 2, H]] as const) put(c, r, w, h, D, 1)
  // 삐져나온 빨간 실오라기
  const s = stir(pose)
  for (const [c, r, w, h] of [[9.5, -1, H, 1], [10, -1.5 - s, H, H], [10.5, -2 - s, 1, H], [11.5, -1.5 - s, H, H]] as const) put(c, r, w, h, '#EE7B6C', 1)
  clawdEyes(pose, put)
  clawdArm(pose, put, true, B)
  clawdLegs(pose, put, B, D)
}

/** 먼지토끼: 영어로 먼지 뭉치가 dust bunny 다. 먼지로 된 긴 귀와 솜꼬리 */
function dustbunny(pose: ClawdPose, put: Put) {
  const B = '#C6B7A6'
  const D = '#9A8877'
  const L = '#E9DECF'
  clawdArm(pose, put, false, B)
  put(0.5, 6, 2, 2, L, -1)
  // 귀: 하나는 서고 하나는 끝이 접힌다
  put(5, -4, 2, 4, B)
  put(5.5, -4.5, 1, H, B)
  put(5.5, -3.5, 1, 3, '#F3B7AE', 1)
  put(11, -3, 2, 3, B)
  put(11.5, -4, 2.5, 1, B)
  put(13.5, -3.5, 1, 1, B)
  put(11.5, -2.5, 1, 2.5, '#F3B7AE', 1)
  fuzz(pose, put, B)
  rows(put, LUMP, B)
  for (const [c, r, w, h] of [[8, H, 1.5, H], [4, 4.5, 1, H], [12.5, 5.5, 1.5, H], [6, 6, 1.5, H], [10, 6.5, 1, H]] as const) put(c, r, w, h, L, 1)
  for (const [c, r, w, h] of [[3.5, 5.5, 1, H], [7.5, 7, 1.5, H], [12, 7, 1, H], [9.5, 1.5, 1, H]] as const) put(c, r, w, h, D, 1)
  // 코와 앞니
  put(8.5, 3.5, 1, H, '#E98B86', 1)
  put(8.5, 4, 1, H, '#FFF8EA', 1)
  clawdEyes(pose, put)
  clawdArm(pose, put, true, B)
  clawdLegs(pose, put, B, D)
}

/** 보풀이: 스웨터에서 떨어진 알록달록 보풀 */
function lint(pose: ClawdPose, put: Put) {
  const B = '#F29BB2'
  const D = '#D0708E'
  clawdArm(pose, put, false, B)
  fuzz(pose, put, B)
  rows(put, LUMP, B)
  // 엉킨 실: 세 가지 색이 짧게 휘어 있다
  for (const [c, r, w, h, col] of [
    [5, H, 2, H, '#FFE08A'], [6.5, 1, H, H, '#FFE08A'], [10, 0, H, 1, '#8ED0F0'], [10.5, 1, 1.5, H, '#8ED0F0'],
    [3.5, 5, 1.5, H, '#8ED0F0'], [4.5, 5.5, H, 1, '#8ED0F0'], [7.5, 5.5, 2, H, '#FFE08A'], [9, 6, H, 1, '#FFE08A'],
    [12, 5, H, 1, '#FFF4F0'], [12.5, 6, 1.5, H, '#FFF4F0'], [6, 7, 1.5, H, D], [11, 7, 1.5, H, D], [8, 1.5, 1.5, H, D],
  ] as const) put(c, r, w, h, col, 1)
  // 위로 풀린 실 한 가닥
  const s = stir(pose)
  for (const [c, r, w, h] of [[7, -1.5, H, 1.5], [6.5, -2 - s, H, 1], [7, -2.5 - s, 1, H]] as const) put(c, r, w, h, '#FFE08A', 1)
  clawdEyes(pose, put)
  clawdArm(pose, put, true, B)
  clawdLegs(pose, put, B, D)
}

/** 별먼지: 보랏빛 우주 먼지. 별이 번갈아 반짝인다 */
function stardust(pose: ClawdPose, put: Put) {
  const B = '#8D7BE0'
  const D = '#5F4FB0'
  const L = '#B9A9F7'
  const S = '#FFE27A'
  const on = stir(pose) > 0
  clawdArm(pose, put, false, B)
  fuzz(pose, put, B)
  rows(put, LUMP, B)
  // 아래로 갈수록 짙은 성운
  for (const [c, r, w, h] of [[4, 6, 3, H], [3, 6.5, 5, H], [9, 6, 5, H], [4, 7, 10, 1], [11, 5.5, 3, H]] as const) put(c, r, w, h, D, 1)
  for (const [c, r, w, h] of [[5.5, H, 3, H], [4.5, 1, 1.5, H], [10.5, 1, 1.5, H], [7, 4.5, 2.5, H]] as const) put(c, r, w, h, L, 1)
  const star = (c: number, r: number, big: boolean) => {
    if (big) {
      put(c - H, r, 1.5, H, S, 1)
      put(c, r - H, H, 1.5, S, 1)
    } else put(c, r, H, H, '#FFF6CF', 1)
  }
  star(9, 1, on)
  star(4, 5, !on)
  star(12.5, 6.5, on)
  star(7, 6.5, !on)
  star(13.5, 1.5, false)
  // 둘레를 도는 별 조각
  put(on ? 1 : 1.5, -1, H, H, S, 1)
  put(on ? 16.5 : 16, 0, H, H, S, 1)
  put(16, on ? 7 : 7.5, H, H, '#FFF6CF', 1)
  clawdEyes(pose, put)
  clawdArm(pose, put, true, B)
  clawdLegs(pose, put, B, D)
}

/** 지우개밥: 연필 자국이 섞인 지우개 가루. 돌돌 말린 부스러기가 붙어 있다 */
function crumb(pose: ClawdPose, put: Put) {
  const B = '#E8C9C4'
  const D = '#C49A98'
  const G = '#7C7F8C'
  clawdArm(pose, put, false, B)
  // 말린 부스러기가 옆과 위로 삐죽삐죽 나온다
  const s = stir(pose)
  for (const [c, r, w, h] of [[4, -1, 2.5, 1], [3.5, -H, 1, 1], [8, -1.5 - s, 1, 2], [9, -1.5 - s, 1.5, H], [12, -1, 1, 1.5], [12.5, -1.5, 2, H], [2, 1, 1.5, 1], [15, 1, 1.5, 1], [2, 6.5, 1.5, 1], [14.5, 7, 1.5, 1]] as const) put(c, r, w, h, B)
  rows(put, LUMP, B)
  // 부스러기 사이의 결과 연필 자국
  for (const [c, r, w, h] of [[5.5, 0, 2, H], [7.5, H, H, 1], [10, 1, 2, H], [4, 4.5, 1.5, H], [5.5, 5, H, 1], [11.5, 5, 2, H], [11, 5.5, H, 1], [7, 6.5, 2.5, H], [9.5, 6, H, H]] as const) put(c, r, w, h, D, 1)
  for (const [c, r, w, h] of [[8.5, 1.5, 1, H], [3.5, 6, 1, H], [8, 5, 1, H], [13, 6.5, 1, H], [6, 7, 1, H], [10.5, 7, 1.5, H]] as const) put(c, r, w, h, G, 1)
  clawdEyes(pose, put)
  clawdArm(pose, put, true, B)
  clawdLegs(pose, put, B, D)
}

export type DustKind = 'dust' | 'dustbunny' | 'lint' | 'stardust' | 'crumb'
const SPOT = { blush: [3, 13, 4, 2], tear: [4, 13, 4], hand: [0, 0], head: -1, eye: 2 } as FriendDef['spots']
export const DUST_FRIENDS: Record<DustKind, FriendDef> = {
  dust: { name: '먼지', group: 'dust', body: dust, knit: 1, spots: SPOT, talk: ['🧹 청소는 내일 하자', '🛏️ 침대 밑이 우리 집', '💨 후 불면 날아가', '🧦 양말 한 짝은 여기'] },
  dustbunny: { name: '먼지토끼', group: 'dust', body: dustbunny, knit: 2, spots: { ...SPOT, head: -4 }, talk: ['🐰 dust bunny가 나야', '🛋️ 소파 밑에서 깡충', '🥕 당근 말고 먼지', '👂 단어 소리 다 들려'] },
  lint: { name: '보풀이', group: 'dust', body: lint, knit: 3, spots: SPOT, talk: ['🧶 스웨터가 고향이야', '🎀 떼지 마, 붙어 있을래', '🧵 실마리는 여기 있어', '🫧 빨래하는 날은 무서워'] },
  stardust: { name: '별먼지', group: 'dust', body: stardust, knit: 0, spots: SPOT, talk: ['🌌 우리도 별에서 왔대', '✨ 반짝, 하나 외웠다', '🚀 달까지 한 단어씩', '🌠 소원은 만점?'] },
  crumb: { name: '지우개밥', group: 'dust', body: crumb, knit: 1, spots: SPOT, talk: ['✏️ 틀려도 돼, 지우면 돼', '📝 많이 쓴 날의 흔적', '🌀 돌돌 말리는 중', '🙌 고칠수록 내가 커져'] },
}
