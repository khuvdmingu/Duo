/*
 * 새 친구들 (12/22): 꽃게(예전 소라게) · 눈사람 · 펭귄 · 순록 · 병아리 · 문어 · 호박이. clawd.ts 가 이어 붙여 쓴다.
 * 칸 자리는 Clawd 와 같다: 18칸 × 10줄, 몸 0~7줄, 다리 8~9줄 (앉으면 땅이 7줄 아래라 다리를 안 그린다).
 * 어두운 무대에서도 눈이 보이게, 눈은 늘 밝은 몸이나 흰 눈알 위에 둔다 (소라게는 허공에 검은 눈만 떠 있어 안 보였다).
 * 12/23 부터 새 친구는 src/charkit/friends 에 정의 하나(FriendDef)로 만든다. 규격은 docs/char-system.md
 */
import { EYE, WHITE, backArm, eyesAt, eyesOf, frontArm, legsOf, rows, standing } from '../charkit/body'
import type { FriendDef } from '../charkit/friend'
import { FOOD_FRIENDS, type FoodKind } from '../charkit/friends/food'
import { DUST_FRIENDS, type DustKind } from '../charkit/friends/dust'
import { FROG_FRIENDS, type FrogKind } from '../charkit/friends/frog'
import { PET_FRIENDS, type PetKind } from '../charkit/friends/pet'
import { REGION_FRIENDS, type RegionKind } from '../charkit/friends/region'
import type { ClawdPose } from './clawd'
import type { Anchors, Put } from './motionKit'

type AnimalKind = 'snowman' | 'penguin' | 'reindeer' | 'chick' | 'octopus' | 'pumpkin'
export type FriendKind = AnimalKind | PetKind | FrogKind | DustKind | FoodKind | RegionKind

/** 꽃게: 빨간 등딱지, 자루 끝의 흰 눈알, 큰 집게 둘 (집게는 팔 높이를 따른다) */
const CRAB = '#EE5A4E'
const CRAB_D = '#C23F3A'
const CRAB_L = '#FF9A83'
export function crabBody(pose: ClawdPose, put: Put) {
  const claw = (front: boolean, h: number) => {
    const y = 1 - Math.max(-1, h)
    const X = (i: number) => (front ? 15 + i : 2 - i)
    const z = front ? undefined : -1
    // 벌린 집게: 위 두 갈래 → 도톰한 가운데 두 줄 → 팔 (평소에도 등딱지보다 위로 들고 있다)
    put(X(0), y, 1, 1, CRAB, z)
    put(X(2), y - 1, 1, 2, CRAB, z)
    put(front ? 15 : 0, y + 1, 3, 2, CRAB, z)
    put(X(1), y + 1, 1, 1, CRAB_L, z)
    for (let r = y + 3; r <= 5; r++) put(X(0), r, 1, 1, CRAB_D, z)
  }
  claw(false, backArm(pose))
  if (standing(pose)) {
    const L = legsOf(pose)
    ;[[4, 3], [6, 6], [11, 11], [13, 14]].forEach(([a, b], i) => {
      put(a, 8, 1, 1, CRAB_D)
      if (!L[i]) put(b, 9, 1, 1, CRAB_D)
    })
  }
  rows(put, [[3, 5, 8], [4, 4, 10], [5, 3, 12], [6, 3, 12], [7, 4, 10]], CRAB)
  put(7, 4, 4, 1, CRAB_L, 1)
  put(6, 7, 6, 1, CRAB_L, 1)
  claw(true, frontArm(pose))
  // 눈알: 감으면 눈꺼풀(몸 색)이 덮인다
  const lid = eyesOf(pose) === 'closed'
  for (const c of [5, 10]) put(c, 0, 3, 3, lid ? CRAB_L : WHITE)
  eyesAt(pose, put, 6, 1, 5)
}

/** 눈사람: 눈덩이 둘, 당근 코, 빨간 목도리, 하늘색 귀마개, 나뭇가지 팔. 다리가 없어 앉거나 누워도 그대로 선다 */
const SNOW = '#F4F8FF'
const SNOW_D = '#C4D6EC'
const TWIG = '#B98A5E'
const SCARF = '#E2504C'
const SCARF_D = '#B83C39'
function snowmanBody(pose: ClawdPose, put: Put) {
  const twig = (front: boolean, h: number) => {
    const lv = Math.max(-1, Math.min(3, h))
    let y = 5
    for (let i = 1; i <= 3; i++) {
      y = 5 - Math.round(lv * i * 0.5)
      put(front ? 13 + i : 4 - i, y, 1, 1, TWIG, front ? 1 : -1)
    }
    put(front ? 15 : 2, y - 1, 1, 1, TWIG, front ? 1 : -1)
  }
  twig(false, backArm(pose))
  rows(put, [[5, 4, 10], [6, 3, 12], [7, 3, 12], [8, 3, 12], [9, 4, 10]], SNOW)
  put(14, 6, 1, 3, SNOW_D, 1)
  put(4, 9, 10, 1, SNOW_D, 1)
  rows(put, [[0, 6, 6], [1, 5, 8], [2, 5, 8], [3, 5, 8]], SNOW)
  put(12, 1, 1, 3, SNOW_D, 1)
  // 귀마개
  put(6, -1, 6, 1, '#6AA5CF')
  put(4, 1, 1, 2, '#8CC4F2')
  put(13, 1, 1, 2, '#8CC4F2')
  // 목도리와 자락 · 단추
  put(5, 4, 8, 1, SCARF)
  put(11, 5, 2, 2, SCARF, 1)
  put(11, 7, 2, 1, SCARF_D, 1)
  put(8, 6, 1, 1, EYE, 1)
  put(8, 8, 1, 1, EYE, 1)
  eyesAt(pose, put, 7, 1, 3)
  put(8, 3, 3, 1, '#FF9E3D', 1)
  twig(true, frontArm(pose))
}

/** 펭귄: 푸른 등, 흰 얼굴과 배, 주황 부리와 발, 납작한 날개 */
const PENG = '#5F7FC4'
const PENG_D = '#4763A3'
const BEAK = '#FFA53D'
function penguinBody(pose: ClawdPose, put: Put) {
  const wing = (front: boolean, h: number) => {
    const z = front ? undefined : -1
    const C = (i: number) => (front ? 14 + i : 3 - i)
    if (h >= 2) {
      const y = 3 - (h - 2)
      put(C(0), y - 1, 1, 3, PENG_D, z)
      put(C(1), y - 3, 1, 3, PENG_D, z)
    } else if (h === 1) put(front ? 14 : 1, 3, 3, 1, PENG_D, z)
    else put(C(0), h < 0 ? 4 : 3, 1, 4, PENG_D, z)
  }
  wing(false, backArm(pose))
  rows(put, [[0, 6, 6], [1, 5, 8], [2, 4, 10], [3, 4, 10], [4, 4, 10], [5, 4, 10], [6, 4, 10], [7, 5, 8]], PENG)
  rows(put, [[1, 6, 2], [1, 10, 2], [2, 5, 8], [3, 5, 8], [4, 6, 6], [5, 6, 6], [6, 6, 6], [7, 7, 4]], WHITE)
  eyesAt(pose, put, 7, 2, 3)
  put(8, 4, 3, 1, BEAK, 1)
  wing(true, frontArm(pose))
  if (standing(pose)) {
    const L = legsOf(pose)
    put(6, 8, 6, 1, PENG)
    put(7, 8, 4, 1, WHITE)
    put(5, L[0] || L[2] ? 8 : 9, 3, 1, BEAK)
    put(10, L[1] || L[3] ? 8 : 9, 3, 1, BEAK)
  }
}

/** 순록: 가지 난 뿔, 빨간 코, 크림색 주둥이, 초록 목걸이에 방울 */
const DEER = '#B9824F'
const DEER_D = '#8F6038'
const DEER_L = '#F3DDBB'
const ANTLER = '#E2C08F'
function reindeerBody(pose: ClawdPose, put: Put) {
  const hoof = (front: boolean, h: number) => {
    const y = 4 - Math.max(-1, h)
    const z = front ? undefined : -1
    put(front ? 14 : 2, y, 2, 2, DEER, z)
    put(front ? 15 : 2, y, 1, 2, DEER_D, z)
  }
  hoof(false, backArm(pose))
  // 뿔: 바깥으로 벌어진 가지 (가운데는 비워 머리 위 소품 자리를 남긴다)
  for (const [c, out] of [[5, -1], [12, 1]] as const) {
    put(c, -2, 1, 2, ANTLER)
    put(c + out, -2, 1, 1, ANTLER)
    put(c + out * 2, -3, 1, 1, ANTLER)
    put(c, -4, 1, 2, ANTLER)
  }
  put(2, 0, 2, 2, DEER_D)
  put(14, 0, 2, 2, DEER_D)
  rows(put, [[0, 5, 8], [1, 4, 10], [2, 4, 10], [3, 4, 10], [4, 4, 10], [5, 4, 10], [6, 4, 10]], DEER)
  put(4, 7, 10, 1, '#4FA35A')
  put(8, 7, 2, 1, '#FFD66B', 1)
  rows(put, [[4, 7, 4], [5, 6, 6], [6, 6, 6]], DEER_L)
  put(8, 4, 2, 2, '#FF4F4F', 1)
  put(8, 4, 1, 1, '#FFB3A8', 1)
  eyesAt(pose, put, 6, 2, 5)
  hoof(true, frontArm(pose))
  if (standing(pose)) {
    const L = legsOf(pose)
    ;[5, 7, 10, 12].forEach((c, i) => {
      put(c, 8, 1, 1, DEER)
      if (!L[i]) put(c, 9, 1, 1, DEER_D)
    })
  }
}

/** 병아리: 달걀 껍데기를 바지처럼 입은 노란 병아리 */
const CHICK = '#FFDD63'
const CHICK_D = '#F2B93B'
const SHELL = '#FFF6E3'
const SHELL_D = '#E3D3B4'
function chickBody(pose: ClawdPose, put: Put) {
  const wing = (front: boolean, h: number) => {
    const y = 4 - Math.max(-1, h)
    put(front ? 14 : 2, y, 2, 2, CHICK_D, front ? undefined : -1)
    if (h >= 2) put(front ? 13 : 4, y + 1, 1, 2, CHICK_D, front ? undefined : -1)
  }
  wing(false, backArm(pose))
  put(8, -1, 1, 1, CHICK_D)
  put(9, -1, 1, 2, CHICK_D)
  rows(put, [[0, 7, 4], [1, 5, 8], [2, 4, 10], [3, 4, 10], [4, 4, 10], [5, 4, 10]], CHICK)
  // 껍데기: 톱니 모양 윗줄
  for (let c = 4; c <= 13; c++) if (c % 3 !== 2) put(c, 5, 1, 1, SHELL)
  rows(put, [[6, 4, 10], [7, 5, 8]], SHELL)
  put(12, 6, 2, 1, SHELL_D, 1)
  put(10, 7, 3, 1, SHELL_D, 1)
  eyesAt(pose, put, 6, 2, 5)
  put(8, 3, 2, 1, '#FF9E3D', 1)
  put(8, 4, 2, 1, '#E07A1F', 1)
  wing(true, frontArm(pose))
  if (standing(pose)) {
    const L = legsOf(pose)
    ;[[7, 0, 2], [10, 1, 3]].forEach(([c, i, j]) => {
      put(c, 8, 1, 1, '#FF9E3D')
      if (!L[i] && !L[j]) put(c - (c === 7 ? 1 : 0), 9, 2, 1, '#FF9E3D')
    })
  }
}

/** 문어: 동그란 머리, 오므린 입, 물결치는 다리 넷과 팔처럼 쓰는 다리 둘 */
const OCTO = '#F58FB0'
const OCTO_D = '#D9688F'
const OCTO_L = '#FFC2D4'
function octopusBody(pose: ClawdPose, put: Put) {
  const arm = (front: boolean, h: number) => {
    const z = front ? undefined : -1
    const X = (i: number, w = 1) => (front ? 14 + i : 3 - i - (w - 1))
    const y = 5 - Math.max(-1, h)
    // 빨판이 보이게 끝을 위로 말아 올린다
    put(X(0), Math.min(5, y + 1), 1, Math.max(1, 6 - Math.min(5, y + 1)), OCTO, z)
    put(X(0, 2), y + 1, 2, 1, OCTO, z)
    put(X(2), y - 1, 1, 2, OCTO, z)
    put(X(1), y + 1, 1, 1, OCTO_L, z)
  }
  arm(false, backArm(pose))
  rows(put, [[0, 6, 6], [1, 5, 8], [2, 4, 10], [3, 4, 10], [4, 4, 10], [5, 4, 10], [6, 4, 10], [7, 3, 12]], OCTO)
  put(6, 1, 2, 1, OCTO_L, 1)
  eyesAt(pose, put, 6, 2, 5)
  put(8, 4, 2, 1, OCTO_D, 1)
  put(8, 5, 2, 1, '#8E3558', 1)
  arm(true, frontArm(pose))
  if (standing(pose)) {
    const L = legsOf(pose)
    ;[3, 6, 10, 13].forEach((c, i) => {
      put(c, 8, 2, 1, OCTO)
      if (!L[i]) put(c + (i < 2 ? -1 : 1), 9, 2, 1, OCTO_D)
    })
  } else for (const c of [4, 7, 10, 13]) put(c, 7, 1, 1, OCTO_D, 1)
}

/** 호박이: 골이 진 주황 호박, 초록 꼭지와 덩굴 팔 */
const PUMP = '#FFA23F'
const PUMP_D = '#E07B25'
const VINE = '#6FBF57'
function pumpkinBody(pose: ClawdPose, put: Put) {
  const vine = (front: boolean, h: number) => {
    const y = 4 - Math.max(-1, h)
    const z = front ? undefined : -1
    put(front ? 15 : 1, y + 1, 2, 1, VINE, z)
    put(front ? 16 : 1, y, 1, 1, VINE, z)
    for (let r = y + 2; r <= 4; r++) put(front ? 15 : 2, r, 1, 1, VINE, z)
  }
  vine(false, backArm(pose))
  put(8, -2, 2, 2, '#5E9E47')
  put(10, -2, 1, 1, '#5E9E47')
  put(11, -1, 2, 1, VINE)
  rows(put, [[0, 5, 8], [1, 4, 10], [2, 3, 12], [3, 3, 12], [4, 3, 12], [5, 3, 12], [6, 3, 12], [7, 4, 10]], PUMP)
  // 골: 세로 줄 넷
  for (const [c, r, h] of [[3, 2, 5], [8, 0, 2], [8, 5, 3], [14, 2, 5]] as const) put(c, r, 1, h, PUMP_D, 1)
  put(9, 5, 1, 3, PUMP_D, 1)
  eyesAt(pose, put, 6, 2, 5)
  vine(true, frontArm(pose))
  if (standing(pose)) {
    const L = legsOf(pose)
    ;[5, 7, 10, 12].forEach((c, i) => put(c, 8, 1, L[i] ? 1 : 2, '#5E9E47'))
  }
}

/** 모든 친구의 정의. 이름 · 몸 · 자리표 · 다리 없음은 모두 여기서 나온다 */
export const FRIENDS: Record<FriendKind, FriendDef> = {
  snowman: { name: '눈사람', group: 'winter', body: snowmanBody, legless: true, knit: 2, spots: { blush: [5, 11, 3, 1], tear: [6, 11, 3], hand: [0, 0], head: -1, eye: 1 } },
  penguin: { name: '펭귄', group: 'winter', body: penguinBody, knit: 1, back: [WHITE, PENG], spots: { blush: [5, 12, 4, 1], tear: [6, 11, 4], hand: [0, 0], head: 0, eye: 2 } },
  reindeer: { name: '순록', group: 'winter', body: reindeerBody, knit: 2, back: [DEER_L, DEER], spots: { blush: [4, 13, 4, 1], tear: [5, 12, 4], hand: [-1, 0], head: -2, eye: 2 } },
  chick: { name: '병아리', group: 'season', body: chickBody, knit: 0, spots: { blush: [4, 12, 4, 2], tear: [5, 12, 4], hand: [-1, 0], head: -1, eye: 2 } },
  octopus: { name: '문어', group: 'season', body: octopusBody, knit: 3, spots: { blush: [4, 12, 4, 2], tear: [5, 12, 4], hand: [0, 1], head: 0, eye: 2 } },
  pumpkin: { name: '호박이', group: 'season', body: pumpkinBody, knit: 2, spots: { blush: [4, 12, 4, 2], tear: [5, 12, 4], hand: [0, 1], head: -1, eye: 2 } },
  ...PET_FRIENDS,
  ...FROG_FRIENDS,
  ...DUST_FRIENDS,
  ...FOOD_FRIENDS,
  ...REGION_FRIENDS,
}
export const FRIEND_KINDS = Object.keys(FRIENDS) as FriendKind[]
const each = <T,>(pick: (d: FriendDef) => T) => Object.fromEntries(FRIEND_KINDS.map((k) => [k, pick(FRIENDS[k])])) as Record<FriendKind, T>

export const FRIEND_NAME: Record<FriendKind, string> = each((d) => d.name)
export const FRIEND_BODY = each((d) => d.body)
/** 소품 자리표 (뜻은 motionKit.ts 의 Anchors). hermit = 꽃게 */
export const FRIEND_SPOTS: Record<FriendKind | 'hermit', Anchors> = {
  ...each((d) => d.spots),
  hermit: { blush: [4, 13, 5, 1], tear: [5, 12, 3], hand: [2, -1], head: 0, eye: 1 },
}

/** 다리가 없는 친구: 앉거나 누워도 몸이 내려앉지 않는다 (선인장은 바퀴 화분, 눈사람은 눈덩이) */
export const NO_LEGS: ReadonlySet<string> = new Set(['cactus', ...FRIEND_KINDS.filter((k) => FRIENDS[k].legless)])

/** 시안을 잠깐 끼워 넣는다 (scripts/charkit.mjs 가 DRAFT=1 일 때만 부른다. 앱은 부르지 않는다) */
export function registerDrafts(list: Record<string, FriendDef>) {
  for (const [k, d] of Object.entries(list)) {
    const kind = k as FriendKind
    FRIENDS[kind] = d
    FRIEND_NAME[kind] = d.name
    FRIEND_BODY[kind] = d.body
    FRIEND_SPOTS[kind] = d.spots
  }
}
