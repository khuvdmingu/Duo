/*
 * 개구리 친구 아홉 (12/27). 눈두덩이 머리 위로 솟고 입이 넓은 것이 개구리의 윤곽이다. 서로는 이렇게 가른다
 *   청개구리: 연두, 눈가 줄, 주황 발끝        참개구리: 등줄과 얼룩, 신나면 부푸는 울음주머니
 *   무당개구리: 빨간 배와 검은 얼룩            맹꽁이: 공처럼 둥근 몸, 작은 얼굴
 *   두꺼비: 갈색, 오돌토돌한 등, 무거운 눈꺼풀   독개구리: 파랑에 남색 점, 가는 허리
 *   유리개구리: 비치는 배와 분홍 심장          연잎개구리: 연잎 모자와 꽃봉오리
 *   올챙이: 솟은 눈 대신 꼬리, 다리는 뒷다리 둘만
 */
import type { ClawdPose } from '../../components/clawd'
import type { Put } from '../../components/motionKit'
import { EYE, eyesAt, eyesOf, frontArm, legsOf, mouth, rows, standing, stubArm } from '../body'
import type { FriendDef } from '../friend'

const H = 0.5

interface Skin {
  /** 몸, 그늘, 배, 발끝, 눈알 */
  B: string
  D: string
  L: string
  toe: string
  ball: string
}

const glad = (pose: ClawdPose) => !!pose.cheer || eyesOf(pose) === 'happy'

/** 머리 위로 솟은 눈두덩 둘과 눈알. r = 눈알 윗줄 (눈은 r + 1 줄에 앉는다). 감으면 눈꺼풀이, 웃으면 몸 색이 덮인다 */
function bulges(pose: ClawdPose, put: Put, at: readonly [number, number], r: number, s: Skin) {
  const e = eyesOf(pose)
  for (const c of at) {
    put(c + 1, r - 1, 2, 1, s.B)
    put(c, r, 4, 3, s.B)
    put(c + H, r, 3, 3, e === 'closed' ? s.D : e === 'happy' ? s.B : s.ball, 1)
  }
  eyesAt(pose, put, at[0] + 1.5, r + 1, at[1] - at[0])
}

/** 넓은 입: 끝이 올라간 줄. 신나면 벌려 혀가 보이고, 놀라면 동그라미 */
function grin(pose: ClawdPose, put: Put, r: number, half = 4) {
  if (eyesOf(pose) === 'wide') return mouth(pose, put, 9, r, 'o')
  put(9 - half, r, half * 2, H, EYE, 1)
  put(9 - half - H, r - H, H, H, EYE, 1)
  put(9 + half, r - H, H, H, EYE, 1)
  if (glad(pose)) {
    put(10 - half, r + H, half * 2 - 2, 1, '#8E2F3C', 1)
    put(8, r + 1, 2, H, '#F58A9A', 1)
  }
}

/** 개구리 다리: 바깥은 넓은 물갈퀴 발의 뒷다리, 안쪽은 가는 앞다리 */
function frogLegs(pose: ClawdPose, put: Put, s: Skin, out: readonly [number, number] = [3, 14]) {
  if (!standing(pose)) return
  const L = legsOf(pose)
  ;[out[0], 7, 10, out[1]].forEach((c, i) => {
    const hind = i === 0 || i === 3
    put(c, 8, 1, 1, hind ? s.D : s.B)
    if (!L[i]) put(hind ? c - 1 : c, 9, hind ? 3 : 1, 1, s.toe)
  })
}

const HEAD: [number, number, number][] = [[1, 3, 12], [2, 2, 14], [3, 2, 14], [4, 2, 14], [5, 3, 12], [6, 2, 14], [7, 2, 14]]
/** 보통 개구리의 몸: 팔, 몸통, 배, 허벅지. 무늬는 그 위에 따로 */
function frame(pose: ClawdPose, put: Put, s: Skin) {
  stubArm(pose, put, false, [1, 15], 5, s.D, s.toe)
  rows(put, HEAD, s.B)
  rows((c, r, w, h, col) => put(c, r, w, h, col, 1), [[5, 6, 6], [6, 6, 6], [7, 6, 6]], s.L)
  // 접은 허벅지
  for (const c of [4.5, 13]) put(c, 6, H, 2, s.D, 1)
  // 콧구멍
  for (const c of [8, 9.5]) put(c, 1.5, H, H, s.D, 1)
}
const hands = (pose: ClawdPose, put: Put, s: Skin) => stubArm(pose, put, true, [1, 15], 5, s.D, s.toe)

function treefrog(pose: ClawdPose, put: Put) {
  const s: Skin = { B: '#92D050', D: '#5C9E38', L: '#F7F3CF', toe: '#F5A04C', ball: '#FFF4C9' }
  frame(pose, put, s)
  bulges(pose, put, [3, 11], -1, s)
  // 눈에서 옆구리로 이어지는 줄
  for (const [a, b] of [[2, 2], [14, 15]] as const) {
    put(a, 2, 2, H, '#4B7A33', 1)
    put(b, 2.5, 1, 1.5, '#4B7A33', 1)
  }
  grin(pose, put, 3.5)
  hands(pose, put, s)
  frogLegs(pose, put, s)
}

function pondfrog(pose: ClawdPose, put: Put) {
  const s: Skin = { B: '#79A35A', D: '#3F6B43', L: '#F1E9C4', toe: '#A9C47C', ball: '#F3E27A' }
  // 울음주머니: 가만히 있을 땐 작게, 신나거나 팔을 들면 부푼다
  const big = glad(pose) || frontArm(pose) >= 2
  for (const side of [0, 1]) {
    const c = side ? (big ? 16 : 15.5) : big ? -1 : 1
    if (big) {
      put(c + H, 1.5, 2, 4, '#BFDDE6')
      put(c, 2, 3, 3, '#BFDDE6')
      put(c + H, 2, 1, 1, '#FFFFFF', 1)
    } else put(c, 3, 1.5, 1.5, '#BFDDE6')
  }
  frame(pose, put, s)
  bulges(pose, put, [3, 11], -1, s)
  // 노란 등줄과 얼룩
  put(8.5, 1, 1, 1.5, '#E3D66B', 1)
  for (const [c, r, w, h] of [[6.5, 1, 1.5, H], [10.5, 1.5, 1.5, H], [2, 2.5, 1, 1], [15, 2, 1, 1], [3, 6.5, 1, 1], [14, 6, 1, 1]] as const) put(c, r, w, h, s.D, 1)
  grin(pose, put, 3.5)
  hands(pose, put, s)
  frogLegs(pose, put, s)
}

function firefrog(pose: ClawdPose, put: Put) {
  const s: Skin = { B: '#3FA66E', D: '#20503F', L: '#F2572F', toe: '#F2572F', ball: '#FFD9A0' }
  frame(pose, put, s)
  // 빨간 배는 턱까지 올라온다
  put(4, 4.5, 10, 1, s.L, 1)
  put(5, 5.5, 8, 2.5, s.L, 1)
  for (const [c, r, w, h] of [[6, 5, 1, 1], [10.5, 5.5, 1.5, H], [8, 6.5, 1, 1], [11.5, 7, 1, H], [5.5, 7, 1, H]] as const) put(c, r, w, h, '#2A1E22', 1)
  bulges(pose, put, [3, 11], -1, s)
  for (const [c, r, w, h] of [[7, 1, 1, 1], [10, 1.5, 1, H], [2, 2, 1, 1.5], [15, 2.5, 1, 1], [3, 6, 1, 1], [14.5, 6.5, 1, 1]] as const) put(c, r, w, h, s.D, 1)
  grin(pose, put, 3)
  hands(pose, put, s)
  frogLegs(pose, put, s)
}

function maeng(pose: ClawdPose, put: Put) {
  const s: Skin = { B: '#DDB25A', D: '#94682F', L: '#FBEBC0', toe: '#94682F', ball: '#FBEBC0' }
  stubArm(pose, put, false, [0, 16], 5, s.B, s.D)
  // 공처럼 둥근 몸에 작은 눈두덩
  for (const c of [5, 10]) put(c, -1, 3, 1, s.B)
  rows(put, [[0, 4, 10], [1, 3, 12], [2, 2, 14], [3, 1, 16], [4, 1, 16], [5, 1, 16], [6, 1, 16], [7, 2, 14]], s.B)
  // 등과 옆구리의 짙은 얼룩
  for (const [c, r, w, h] of [[8.5, 0, 1, 1], [7.5, 1.5, 1, H], [10, 1.5, H, H], [3, 2.5, 1, 1], [14, 2, 1, 1], [1.5, 4, 1, 1], [3, 5, H, H], [15.5, 4.5, 1, 1], [14.5, 3.5, H, H], [2, 6.5, 1, H], [15, 6.5, 1, H]] as const) put(c, r, w, h, s.D, 1)
  rows((c, r, w, h, col) => put(c, r, w, h, col, 1), [[5, 5, 8], [6, 4, 10], [7, 5, 8]], s.L)
  eyesAt(pose, put, 6, 1, 5)
  mouth(pose, put, 9, 3, glad(pose) ? 'smile' : 'line')
  stubArm(pose, put, true, [0, 16], 5, s.B, s.D)
  frogLegs(pose, put, s)
}

function toad(pose: ClawdPose, put: Put) {
  const s: Skin = { B: '#B98252', D: '#7D5233', L: '#EBD3A8', toe: '#7D5233', ball: '#F6BC4A' }
  stubArm(pose, put, false, [0, 16], 5, s.D)
  rows(put, [[1, 3, 12], [2, 2, 14], [3, 1, 16], [4, 1, 16], [5, 2, 14], [6, 1, 16], [7, 1, 16]], s.B)
  // 등의 오돌토돌한 혹은 윤곽 밖으로도 튀어나온다
  for (const [c, r] of [[7, 0.5], [10, 0.5], [1.5, 2], [15.5, 2], [0.5, 5], [16.5, 5]] as const) put(c, r, 1, 1, s.B)
  for (const [c, r] of [[7, 1], [10, 1], [8.5, 1.5], [2, 3], [15, 3], [3.5, 2.5], [13.5, 2.5], [2, 6.5], [15, 6.5], [3.5, 6]] as const) put(c, r, 1, H, '#E0B07C', 1)
  rows((c, r, w, h, col) => put(c, r, w, h, col, 1), [[5, 5, 8], [6, 5, 8], [7, 5, 8]], s.L)
  bulges(pose, put, [3, 11], -1, s)
  // 무거운 눈꺼풀
  if (!glad(pose) && eyesOf(pose) !== 'wide') for (const c of [3, 11]) put(c, -1, 4, 1, s.D, 1)
  grin(pose, put, 4, 5)
  stubArm(pose, put, true, [0, 16], 5, s.D)
  frogLegs(pose, put, s, [3, 14])
}

function dartfrog(pose: ClawdPose, put: Put) {
  const s: Skin = { B: '#3F8CF5', D: '#1D3F94', L: '#8CC2FF', toe: '#16295E', ball: '#DDEEFF' }
  stubArm(pose, put, false, [2, 14], 5, s.D, s.toe)
  // 가는 허리
  rows(put, [[1, 3, 12], [2, 3, 12], [3, 3, 12], [4, 4, 10], [5, 5, 8], [6, 4, 10], [7, 4, 10]], s.B)
  bulges(pose, put, [3, 11], -1, s)
  rows((c, r, w, h, col) => put(c, r, w, h, col, 1), [[5, 7, 4], [6, 7, 4], [7, 7, 4]], s.L)
  for (const [c, r, w, h] of [[8, 1, 1, 1], [10, 1.5, H, H], [3, 2.5, 1, 1], [14, 2, 1, 1], [12.5, 4, 1, H], [5, 4, 1, H], [4.5, 6, 1, 1], [12.5, 6.5, 1, 1], [8, 6, H, H], [9.5, 7, H, H]] as const) put(c, r, w, h, '#16295E', 1)
  grin(pose, put, 3, 3)
  stubArm(pose, put, true, [2, 14], 5, s.D, s.toe)
  frogLegs(pose, put, { ...s, B: s.D }, [4, 13])
}

function glassfrog(pose: ClawdPose, put: Put) {
  const s: Skin = { B: '#A8E3B4', D: '#5FB488', L: '#E6F9E6', toe: '#FFE58A', ball: '#FFD34F' }
  frame(pose, put, s)
  // 비치는 배: 심장이 뛰고(들숨이나 걸음마다 커진다) 가는 핏줄이 보인다
  put(5, 4.5, 8, 3.5, s.L, 1)
  const beat = pose.breath || pose.legs?.[0] || pose.cheer
  const P = '#F2607C'
  put(8, 5, 1, 1, P, 1)
  put(9.5, 5, 1, 1, P, 1)
  put(8, 5.5, 2.5, 1, P, 1)
  put(8.5, 6.5, 1.5, H, P, 1)
  if (beat) put(8.5, 7, 1, H, P, 1)
  for (const [c, r, w, h] of [[6, 5.5, 1.5, H], [6, 6, H, 1], [11, 6, 1.5, H], [12, 6.5, H, 1]] as const) put(c, r, w, h, '#F7B7C2', 1)
  bulges(pose, put, [3, 11], -1, s)
  // 몸에 비친 빛
  for (const [c, r, w] of [[7.5, 1, 1.5], [2.5, 2.5, 1], [14.5, 2.5, 1]] as const) put(c, r, w, H, '#E9FFF0', 1)
  grin(pose, put, 3.5)
  hands(pose, put, s)
  frogLegs(pose, put, s)
}

function lotusfrog(pose: ClawdPose, put: Put) {
  const s: Skin = { B: '#5CC9A4', D: '#2F8F78', L: '#FFF1D6', toe: '#FF9E7A', ball: '#FFF6DD' }
  frame(pose, put, s)
  bulges(pose, put, [3, 11], -1, s)
  // 연잎 모자: 가운데가 볼록하고 끝이 늘어진다. 물방울 하나가 앉아 있다
  const G = '#3E8E4F'
  const G_D = '#2A6B3D'
  rows(put, [[-4, 4, 10], [-3, 1, 16], [-2, 0, 18]], G)
  put(0, -1, 2, 1, G)
  put(16, -1, 2, 1, G)
  put(0, -2, 18, H, '#5FB56B', 1)
  // 두 눈 사이로 보이는 잎의 안쪽
  put(7, -1, 4, 2, G_D, -1)
  for (const [c, r, w, h] of [[8.5, -4, 1, 2], [5, -3, 2, H], [3, -2.5, 2, H], [11, -3, 2, H], [13, -2.5, 2, H]] as const) put(c, r, w, h, G_D, 1)
  put(12.5, -4, 1, 1, '#BDEBFF', 1)
  // 꽃봉오리
  put(7, -5, 2, 1, '#F58FB4')
  put(7.5, -6, 1, 1, '#FFC1D6')
  grin(pose, put, 3.5)
  hands(pose, put, s)
  frogLegs(pose, put, s)
}

function tadpole(pose: ClawdPose, put: Put) {
  const B = '#7487C2'
  const D = '#4C5C96'
  const L = '#C9D3F5'
  const wag = pose.legs?.[0] || pose.cheer ? 1 : 0
  // 물결치는 꼬리와 얇은 지느러미
  put(1, 4, 3, 2, B, -1)
  put(0, 3 - wag * H, 2, 2, B, -1)
  put(-1, 1.5 - wag, 1.5, 2, B, -1)
  put(0, 5 - wag * H, 2, H, L, -1)
  put(-1.5, 1 - wag, 1, 1.5, L, -1)
  put(0.5, 2.5 - wag * H, 1, H, L, -1)
  stubArm(pose, put, false, [2, 14], 5, D)
  rows(put, [[-1, 6, 6], [0, 5, 8], [1, 4, 10], [2, 3, 12], [3, 3, 12], [4, 3, 12], [5, 3, 12], [6, 4, 10], [7, 5, 8]], B)
  put(6.5, 0, 2, H, L, 1)
  put(5.5, H, 1, H, L, 1)
  // 배에 비치는 소용돌이 무늬
  rows((c, r, w, h, col) => put(c, r, w, h, col, 1), [[5, 6, 6], [6, 6, 6], [7, 7, 4]], L)
  for (const [c, r, w, h] of [[7.5, 5.5, 3, H], [10, 6, H, 1], [8, 6.5, 2, H]] as const) put(c, r, w, h, '#93A3D8', 1)
  eyesAt(pose, put, 6, 2, 5)
  mouth(pose, put, 9, 4)
  stubArm(pose, put, true, [2, 14], 5, D)
  // 다리는 뒷다리 둘만 먼저 나왔다
  if (standing(pose)) {
    const lift = legsOf(pose)
    for (const [c, i] of [[5, 0], [12, 3]] as const) {
      put(c, 8, 1, 1, B)
      if (!lift[i]) put(c - 1, 9, 3, 1, D)
    }
  }
}

export type FrogKind = 'treefrog' | 'pondfrog' | 'firefrog' | 'maeng' | 'toad' | 'dartfrog' | 'glassfrog' | 'lotusfrog' | 'tadpole'
const SPOT = { blush: [3, 13, 3, 2], tear: [4, 13, 2], hand: [0, 1], head: -2, eye: 0 } as FriendDef['spots']
export const FROG_FRIENDS: Record<FrogKind, FriendDef> = {
  treefrog: { name: '청개구리', group: 'frog', body: treefrog, knit: 1, spots: SPOT, talk: ['🙃 쉬라면 더 하고 싶어', '🌧️ 비 온다, 노래하자', '🌿 잎에 딱 붙었어', '🐸 반대로 외워 볼까?'] },
  pondfrog: { name: '참개구리', group: 'frog', body: pondfrog, knit: 0, spots: SPOT, talk: ['🎶 개굴, 목 풀었어', '🌾 논두렁 한 바퀴!', '🦟 단어도 한입에', '💦 풍덩 하고 올게'] },
  firefrog: { name: '무당개구리', group: 'frog', body: firefrog, knit: 3, spots: SPOT, talk: ['❤️ 배는 비밀인데', '🥁 신나게 한 판!', '⛰️ 계곡물이 최고야', '🔥 오늘 좀 뜨거워'] },
  maeng: { name: '맹꽁이', group: 'frog', body: maeng, knit: 2, spots: { blush: [4, 12, 3, 2], tear: [5, 12, 3], hand: [1, 1], head: -1, eye: 1 }, talk: ['🎵 맹! 다음은 꽁!', '🎈 숨을 너무 마셨나', '🌧️ 장마가 내 무대야', '🍚 배부른 거 아니야'] },
  toad: { name: '두꺼비', group: 'frog', body: toad, knit: 1, spots: { ...SPOT, hand: [1, 1] }, talk: ['🏠 헌 집은 안 받아', '😌 천천히 가도 돼', '🍀 복은 매일 조금씩', '🪨 여기 앉아 있을게'] },
  dartfrog: { name: '독개구리', group: 'frog', body: dartfrog, knit: 2, spots: { ...SPOT, hand: [-1, 1] }, talk: ['💙 예쁘지? 눈으로만', '🌴 정글에서 왔어', '⚡ 색깔이 경고야', '😎 겁 안 나면 한 판'] },
  glassfrog: { name: '유리개구리', group: 'frog', body: glassfrog, knit: 3, spots: SPOT, talk: ['💓 떨리는 거 보이지?', '🫧 속마음이 다 비쳐', '🍃 잎 위면 안 보여', '✨ 투명하게 말할게'] },
  lotusfrog: { name: '연잎개구리', group: 'frog', body: lotusfrog, knit: 0, spots: { ...SPOT, head: -5 }, talk: ['☔ 우산은 이거면 돼', '🪷 꽃은 곧 필 거야', '💧 또르르 굴러간다', '🛶 연못이 우리 집'] },
  tadpole: { name: '올챙이', group: 'frog', body: tadpole, knit: 0, spots: { blush: [4, 12, 4, 2], tear: [5, 12, 4], hand: [-1, 1], head: -1, eye: 2 }, talk: ['🐸 나도 곧 개구리야', '🌊 꼬리로 노 젓는 중', '🌱 매일 조금 자라', '👣 다리 나온 거 봤어?'] },
}
