/*
 * 먹을거리 친구 (12/23, 사용자: 「아아 같은 상징적인 음식 캐릭터도 넣자, 그동안 핫했던 먹방 음식들」).
 * 상표나 특정 가게 모양은 쓰지 않는다. 음식 하나만 봐도 알아보게 윤곽 한 가지, 색 셋, 무늬 한 가지로 줄였다.
 * 눈은 늘 밝은 자리(컵 홀더 · 빵 · 냄비)에 둔다. 규격은 docs/char-system.md
 */
import type { ClawdPose } from '../../components/clawd'
import type { Put } from '../../components/motionKit'
import { WHITE, backArm, eyesAt, mouth, rows, stubArm, stubLegs } from '../body'
import type { FriendDef } from '../friend'

export type FoodKind = 'americano' | 'tanghulu' | 'fishbread' | 'tteokbokki' | 'saltbread' | 'yakgwa' | 'dubai' | 'ramyeon'

const H = 0.5

/** 아아: 뚜껑 덮인 투명 컵, 커피에 뜬 얼음, 종이 홀더에 얼굴, 줄무늬 빨대 */
function americano(pose: ClawdPose, put: Put) {
  const GLASS = '#DCEBF3'
  const COFFEE = '#8A5433'
  const COFFEE_D = '#6B3E24'
  const KRAFT = '#EBC798'
  const KRAFT_D = '#C99A66'
  stubArm(pose, put, false, [1, 15], 4, KRAFT_D)
  // 빨대: 뚜껑에서 올라와 꺾인다
  put(10, -5, 1, 2, '#FF6B6B')
  put(10, -4, 1, H, WHITE, 1)
  put(11, -5, 2, 1, '#FF6B6B')
  put(12, -5, H, 1, WHITE, 1)
  put(4, -3, 10, 1, '#F3F9FC')
  put(3, -2, 12, 1, GLASS)
  rows(put, [[-1, 3, 12], [0, 3, 12], [1, 3, 12], [2, 3, 12]], COFFEE)
  put(3, -1, 12, H, '#B07A4E', 1)
  // 얼음 넷: 위쪽에 떠서 조금씩 기울어 있다
  for (const [c, r] of [[4.5, -1], [7.5, 0], [10.5, -1], [12, 1]] as const) {
    put(c, r, 2, 2, '#C4E3F0', 1)
    put(c, r, 1.5, H, '#FFFFFF', 1)
    put(c + 1.5, r + 1.5, H, H, '#93BFD4', 1)
  }
  // 컵은 아래로 좁아진다
  rows(put, [[3, 3, 12], [4, 3, 12], [5, 4, 10]], KRAFT)
  put(4, 6, 10, 1, KRAFT_D)
  put(4, 7, 10, 1, COFFEE_D)
  put(4, 7, H, 1, GLASS, 1)
  put(13.5, 7, H, 1, GLASS, 1)
  put(3, -1, H, 4, GLASS, 1)
  put(14.5, -1, H, 4, GLASS, 1)
  // 맺힌 물방울
  for (const [c, r] of [[3.5, 4.5], [14, 3.5], [6, 1.5]] as const) put(c, r, H, 1, '#F4FBFF', 1)
  eyesAt(pose, put, 6, 3, 5)
  mouth(pose, put, 9, 5)
  stubArm(pose, put, true, [1, 15], 4, KRAFT_D)
  stubLegs(pose, put, [5, 7, 10, 12], KRAFT_D, '#A87B4C')
}

/** 탕후루: 꼬치에 꿴 딸기(얼굴)와 귤, 딱딱한 설탕 옷이 반짝인다 */
function tanghulu(pose: ClawdPose, put: Put) {
  const RED = '#F2555A'
  const RED_D = '#C93A42'
  const ORG = '#FFA63D'
  const STICK = '#D9B27C'
  stubArm(pose, put, false, [1, 15], 4, RED_D)
  put(8.5, -6, 1, 3, STICK)
  // 위: 귤
  rows(put, [[-3, 7, 4], [-2, 6, 6], [-1, 6, 6]], ORG)
  put(8.5, -3, 1, H, '#6FBF57', 1)
  put(6.5, -2, 1.5, H, '#FFE2AE', 1)
  put(10.5, -1.5, H, 1, '#E07B25', 1)
  // 아래: 딸기 (끝이 조금 뾰족)
  rows(put, [[0, 5, 8], [1, 4, 10], [2, 3, 12], [3, 3, 12], [4, 3, 12], [5, 4, 10], [6, 4, 10], [7, 6, 6]], RED)
  put(5, 0, 8, H, '#6FBF57', 1)
  for (const c of [5.5, 8, 11.5]) put(c, H, 1, H, '#6FBF57', 1)
  // 씨
  for (const [c, r] of [[4, 4], [13.5, 4], [6, 6], [9, 6.5], [11.5, 6], [8.5, 1.5]] as const) put(c, r, H, H, '#FFE0A8', 1)
  // 설탕 옷: 왼쪽 위 빛, 아래로 흐른 유리 방울
  put(4, 1.5, H, 2, '#FFFFFF', 1)
  put(4.5, 1, 1, H, '#FFFFFF', 1)
  put(12.5, 5, 1, H, '#FFC2C0', 1)
  put(7, 7.5, 1, H, '#FFD9D6', 1)
  eyesAt(pose, put, 6, 2, 5)
  mouth(pose, put, 9, 4.5)
  stubArm(pose, put, true, [1, 15], 4, RED_D)
  stubLegs(pose, put, [6, 7, 10, 11], STICK, '#B98A5E')
}

/** 붕어빵: 노릇한 물고기, 비늘 무늬, 갈라진 꼬리, 배에서 비친 팥 */
function fishbread(pose: ClawdPose, put: Put) {
  const BUN = '#E9AE5C'
  const BUN_D = '#B9772F'
  const BUN_L = '#FFD894'
  // 꼬리가 뒤팔이다: 팔을 들면 꼬리가 올라가고, 걸을 때는 살랑거린다
  const wag = Math.max(-1, backArm(pose)) + (pose.legs?.[0] ? 1 : 0)
  put(1, 3 - wag * H, 2, 3, BUN_D, -1)
  put(-1, 1 - wag * H, 2, 3, BUN, -1)
  put(-1, 5 - wag * H, 2, 2, BUN, -1)
  put(-H, 2 - wag * H, 1, H, BUN_D, -1)
  put(-H, 5.5 - wag * H, 1, H, BUN_D, -1)
  // 등지느러미
  put(7, -1, 4, 1, BUN_D)
  put(6, 0, 6, 1, BUN)
  rows(put, [[1, 4, 10], [2, 3, 12], [3, 2, 14], [4, 2, 14], [5, 2, 14], [6, 3, 12], [7, 4, 10]], BUN)
  put(5, 1, 6, H, BUN_L, 1)
  // 비늘: 반달 두 줄 (얼굴을 비켜서)
  for (const [c, r] of [[3, 4.5], [5, 6], [8, 6.5], [11, 6]] as const) {
    put(c, r, 1.5, H, BUN_D, 1)
    put(c, r - H, H, H, BUN_D, 1)
    put(c + 1.5, r - H, H, H, BUN_D, 1)
  }
  // 구운 자리와 비친 팥
  put(4, 7, 10, H, BUN_D, 1)
  put(13, 5, 1.5, 1.5, '#7B3B36', 1)
  put(13, 5, H, H, '#A65A50', 1)
  eyesAt(pose, put, 7, 2, 5)
  mouth(pose, put, 10, 4, 'o')
  stubArm(pose, put, true, [1, 15], 4, BUN_D)
  stubLegs(pose, put, [5, 7, 10, 12], BUN_D, '#8F5A22')
}

/** 떡볶이: 줄무늬 종이컵 위로 빨간 떡이 솟고, 어묵 한 장과 이쑤시개 */
function tteokbokki(pose: ClawdPose, put: Put) {
  const CUP = '#FFF3E0'
  const RED = '#E8452E'
  const TTEOK = '#FF7A52'
  const TTEOK_L = '#FFC2A3'
  stubArm(pose, put, false, [2, 14], 4, RED)
  // 떡 넷: 굵고 둥근 끝
  for (const [c, r, h] of [[4, -1, 3], [7, -2, 4], [11, -1, 3]] as const) {
    put(c, r + H, 2, h, TTEOK)
    put(c + H, r, 1, 1, TTEOK)
    put(c + H, r + H, 1, H, TTEOK_L, 1)
  }
  // 세모 어묵과 이쑤시개
  put(9, -1, 2, 3, '#F0C27B')
  put(9.5, -2, 1, 1, '#F0C27B')
  put(9, 0, 2, H, '#C98F45', 1)
  put(13.5, -4, H, 4, '#E8D2A8')
  put(13, -4.5, 1.5, 1, '#5DBB63')
  rows(put, [[1, 3, 12], [2, 3, 12]], RED)
  for (const [c, r] of [[4, 1], [8, 1.5], [12, 1]] as const) put(c, r, 1, H, '#7CC66A', 1)
  for (const [c, r] of [[6, 1], [10.5, 1]] as const) put(c, r, H, H, '#FFE9C9', 1)
  rows(put, [[3, 4, 10], [4, 4, 10], [5, 4, 10], [6, 4, 10], [7, 5, 8]], CUP)
  // 컵 줄무늬는 가장자리에만 (눈 자리는 비운다)
  for (const c of [4, 13]) put(c, 3, 1, 4, RED, 1)
  for (const c of [6, 8, 9, 11]) put(c, 7, 1, 1, RED, 1)
  put(4, 3, 10, H, '#FFFFFF', 1)
  // 넘쳐흐른 양념
  put(5, 3, 1, 1, RED, 1)
  put(12, 3, H, 1.5, RED, 1)
  eyesAt(pose, put, 6, 4, 5)
  mouth(pose, put, 9, 6, 'line')
  stubArm(pose, put, true, [2, 14], 4, RED)
  stubLegs(pose, put, [5, 7, 10, 12], '#E9C9A4', '#C49A6C')
}

/** 소금빵: 끝이 뾰족한 반달 빵, 말린 결, 등에 뿌린 굵은소금 */
function saltbread(pose: ClawdPose, put: Put) {
  const B = '#EDB05A'
  const B_D = '#BE7B2C'
  const B_L = '#FFDC9A'
  stubArm(pose, put, false, [1, 15], 5, B_D)
  rows(put, [[0, 7, 4], [1, 5, 8], [2, 4, 10], [3, 3, 12], [4, 3, 12], [5, 2, 14], [6, 2, 14], [7, 4, 10]], B)
  // 뾰족한 양 끝
  put(1, 6, 1, 1, B_D)
  put(16, 6, 1, 1, B_D)
  // 말린 결: 바깥으로 휘는 줄 넷
  for (const [c, r, h] of [[7, 0, 1], [6.5, 1, 1], [10.5, 0, 1], [11, 1, 1], [4, 3, 1.5], [3.5, 4.5, 2], [13.5, 3, 1.5], [14, 4.5, 2]] as const) put(c, r, H, h, B_D, 1)
  put(4, 7, 10, H, B_D, 1)
  // 버터 윤기
  put(7.5, H, 2, H, B_L, 1)
  put(5, 2, 1, H, B_L, 1)
  // 소금
  for (const [c, r] of [[8, -H], [9.5, 0], [6, 1], [12, 1.5], [9, 1.5], [5, 3], [12.5, 2.5], [10.5, 1]] as const) put(c, r, H, H, '#FFFFFF', 1)
  eyesAt(pose, put, 6, 3, 5)
  mouth(pose, put, 9, 5)
  stubArm(pose, put, true, [1, 15], 5, B_D)
  stubLegs(pose, put, [5, 7, 10, 12], B_D, '#8F5A22')
}

/** 약과: 꽃잎 여덟 장, 가운데 눌린 틀 자국, 조청 윤기, 위에 얹은 잣 */
function yakgwa(pose: ClawdPose, put: Put) {
  const Y = '#E0A04A'
  const Y_D = '#A9661F'
  const Y_L = '#FFDC98'
  stubArm(pose, put, false, [0, 16], 4, Y_D)
  // 꽃잎: 위아래 둘씩, 옆으로 둘씩. 사이가 패여 있다
  for (const c of [4, 10]) {
    put(c + H, -1.5, 3, 1, Y)
    put(c, -1, 4, 2, Y)
    put(c, 6, 4, 2, Y)
  }
  rows(put, [[0, 3, 12], [1, 2, 14], [2, 2, 14], [3, 3, 12], [4, 2, 14], [5, 2, 14], [6, 3, 12]], Y)
  put(8, 7, 2, 1, Y_D)
  // 꽃잎 사이 골: 가장자리에서 안으로
  for (const [c, r, w, h] of [[8.5, -H, 1, 1], [8.5, 6.5, 1, H], [3, 3, 1, H], [14, 3, 1, H], [4, H, H, H], [4.5, 1, H, H], [13.5, H, H, H], [13, 1, H, H], [4, 6, H, H], [13.5, 6, H, H]] as const) put(c, r, w, h, Y_D, 1)
  // 아래 그늘과 옆 테두리
  for (const c of [4, 10]) put(c + H, 7.5, 3, H, Y_D, 1)
  for (const r of [1, 4]) for (const c of [2, 15.5]) put(c, r + H, H, 1, '#C5812F', 1)
  // 틀 자국: 얼굴을 두른 동그라미
  put(6, 1, 6, H, '#C5812F', 1)
  put(6, 6, 6, H, '#C5812F', 1)
  for (const c of [5, 12.5]) put(c, 2, H, 3.5, '#C5812F', 1)
  // 조청 윤기 · 잣 셋
  put(5, -1, 2, H, Y_L, 1)
  put(11, -1, 1.5, H, Y_L, 1)
  put(2.5, 1.5, 1, H, Y_L, 1)
  for (const [c, r] of [[7.5, 0], [9.5, 0], [8.5, -1]] as const) put(c, r, 1, H, '#FFF4DA', 1)
  eyesAt(pose, put, 6, 2, 5)
  mouth(pose, put, 9, 4)
  stubArm(pose, put, true, [0, 16], 4, Y_D)
  stubLegs(pose, put, [6, 7, 10, 11], Y_D, '#7F4A14')
}

/** 두쫀쿠: 코코아 가루를 묻힌 동그란 쿠키, 반으로 가른 자리에 피스타치오 속이 보인다 */
function dubai(pose: ClawdPose, put: Put) {
  const C = '#7C4B31'
  const C_D = '#59331F'
  const G = '#B9D36C'
  const G_D = '#8FAF45'
  stubArm(pose, put, false, [1, 15], 4, C)
  rows(put, [[-1, 6, 6], [0, 4, 10], [1, 3, 12], [2, 2, 14], [3, 2, 14], [4, 2, 14], [5, 2, 14], [6, 3, 12], [7, 4, 10]], C)
  put(5, 7.5, 8, H, C_D, 1)
  // 하얀 마시멜로 막과 초록 속
  rows((c, r, w, h, col) => put(c, r, w, h, col, 1), [[1, 5, 8], [2, 4, 10], [3, 4, 10], [4, 4, 10], [5, 4, 10], [6, 5, 8]], '#F6E7D2')
  rows((c, r, w, h, col) => put(c, r, w, h, col, 1), [[1.5, 5.5, 7], [2.5, 4.5, 9], [3.5, 4.5, 9], [4.5, 4.5, 9], [5.5, 5.5, 7]], G)
  // 바삭한 면 가닥
  for (const [c, r, w] of [[8, 1.5, 1.5], [10.5, 2, 1], [5, 4.5, 1], [7.5, 6, 1.5], [12, 4.5, 1], [10, 5.5, 1]] as const) put(c, r, w, H, '#F0CF7A', 1)
  for (const [c, r] of [[6, 2], [9.5, 3], [11.5, 5], [6.5, 5.5]] as const) put(c, r, H, H, G_D, 1)
  // 코코아 가루
  for (const [c, r] of [[7, -1], [10, -H], [3.5, 1.5], [14, 2], [2.5, 4], [15, 5], [4, 6.5]] as const) put(c, r, H, H, '#A9744F', 1)
  eyesAt(pose, put, 6, 3, 5)
  mouth(pose, put, 9, 4.5, 'line')
  stubArm(pose, put, true, [1, 15], 4, C)
  stubLegs(pose, put, [5, 7, 10, 12], C, C_D)
}

/** 라면: 노란 양은 냄비, 꼬불꼬불한 면과 달걀, 모락모락 김 */
function ramyeon(pose: ClawdPose, put: Put) {
  const POT = '#F7CF4D'
  const POT_D = '#CF9A22'
  const POT_L = '#FFF0A8'
  stubArm(pose, put, false, [1, 15], 4, POT_D)
  // 김: 박자는 자세의 phase 를 따른다 (서 있어도 천천히)
  const w = Math.floor((pose.phase ?? 0) * 1.5) % 2 ? H : 0
  for (const [c, r] of [[6, -4], [11, -5]] as const) {
    put(c + w, r, H, 1, 'rgba(255,255,255,0.75)', 1)
    put(c + H - w, r + 1, H, 1, 'rgba(255,255,255,0.6)', 1)
    put(c + w, r + 2, H, 1, 'rgba(255,255,255,0.4)', 1)
  }
  // 면과 국물, 달걀, 파
  rows(put, [[-1, 5, 8], [0, 4, 10]], '#FFDF94')
  put(3, 1, 12, 1, '#E4572E')
  for (const [c, r] of [[5, -1], [7, 0], [11, -1], [12, 0], [4.5, 0]] as const) put(c, r, 1.5, H, '#E5AE4A', 1)
  put(7.5, -1.5, 3, 1.5, WHITE, 1)
  put(8.5, -1.5, 1.5, 1, '#FFB52E', 1)
  for (const [c, r] of [[5.5, 1], [10.5, H], [13, 1]] as const) put(c, r, 1, H, '#5DBB63', 1)
  // 냄비: 두꺼운 테, 손잡이
  put(2, 2, 14, 1, POT_L)
  rows(put, [[3, 3, 12], [4, 3, 12], [5, 3, 12], [6, 3, 12], [7, 4, 10]], POT)
  put(1, 3, 2, 1, POT_D)
  put(15, 3, 2, 1, POT_D)
  put(4, 7, 10, H, POT_D, 1)
  put(4, 3.5, H, 2.5, POT_L, 1)
  // 찌그러진 자국
  put(12.5, 6, 1, H, POT_D, 1)
  eyesAt(pose, put, 6, 3, 5)
  mouth(pose, put, 9, 5, 'line')
  put(8.5, 5.5, 1, H, '#E4572E', 1)
  stubArm(pose, put, true, [1, 15], 4, POT_D)
  stubLegs(pose, put, [5, 7, 10, 12], POT_D, '#9C7015')
}

export const FOOD_FRIENDS: Record<FoodKind, FriendDef> = {
  americano: { name: '아아', group: 'food', talk: ['🧊 얼죽아!', '☕ 겨울에도 아아지', '😎 잠 깨워 줄게'], body: americano, knit: 1, spots: { blush: [4, 12, 5, 2], tear: [5, 12, 5], hand: [0, 0], head: -3, eye: 3 } },
  tanghulu: { name: '탕후루', group: 'food', talk: ['🍓 바사삭!', '✨ 오늘도 반짝', '🦷 이 닦는 거 잊지 마'], body: tanghulu, knit: 2, spots: { blush: [4, 12, 4, 2], tear: [5, 12, 4], hand: [0, 0], head: -3, eye: 2 } },
  fishbread: { name: '붕어빵', group: 'food', talk: ['🐟 팥이야, 슈크림이야?', '🔥 갓 구웠어', '💸 천 원에 몇 마리?'], body: fishbread, knit: 0, spots: { blush: [5, 13, 4, 1], tear: [6, 13, 4], hand: [0, 0], head: -1, eye: 2 } },
  tteokbokki: { name: '떡볶이', group: 'food', talk: ['🌶️ 매운맛 볼래?', '🍢 어묵 국물 필수', '😋 튀김은 찍먹?'], body: tteokbokki, knit: 2, spots: { blush: [5, 12, 6, 1], tear: [5, 12, 6], hand: [0, 0], head: -2, eye: 4 } },
  saltbread: { name: '소금빵', group: 'food', talk: ['🧂 짭짤하지?', '🧈 버터가 주르륵', '🥐 방금 나왔어'], body: saltbread, knit: 0, spots: { blush: [4, 12, 5, 2], tear: [5, 12, 5], hand: [0, 1], head: 0, eye: 3 } },
  yakgwa: { name: '약과', group: 'food', talk: ['🍯 쫀득쫀득', '👵 할매 입맛 환영', '🌸 나 꽃 모양이야'], body: yakgwa, knit: 2, spots: { blush: [3, 13, 4, 2], tear: [5, 12, 4], hand: [1, 0], head: -1, eye: 2 } },
  dubai: { name: '두쫀쿠', group: 'food', talk: ['💚 속이 꽉 찼어', '🤤 겉은 쫀득, 속은 바삭', '🏃 줄 안 서도 돼'], body: dubai, knit: 1, spots: { blush: [4, 12, 5, 2], tear: [5, 12, 5], hand: [0, 0], head: -1, eye: 3 } },
  ramyeon: { name: '라면', group: 'food', talk: ['🍜 면발 불겠다!', '🥚 계란은 반숙이지', '🌙 이 시간에 라면?'], body: ramyeon, knit: 1, spots: { blush: [4, 12, 5, 2], tear: [5, 12, 5], hand: [0, 0], head: -1, eye: 3 } },
}
