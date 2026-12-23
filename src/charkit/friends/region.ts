/*
 * 우리 동네 친구 (12/23, 사용자: 「대한민국 지역 중에 넣을만한 캐릭터 있나 보자, 제주는 감귤 같이」 → 「열둘 다 넣기」).
 * 지자체와 단체의 마스코트는 그리지 않는다. 특산물, 동물, 그 고장에 가면 만나는 것만 새로 그린다. 규격은 docs/char-system.md
 * 이름은 앱 글에 그대로 들어간다(「알밤이 기다려요」). 그래서 밤, 배처럼 다른 뜻으로 읽히는 이름은 알밤, 꿀배로 지었다
 */
import type { ClawdPose } from '../../components/clawd'
import type { Put } from '../../components/motionKit'
import { WHITE, backArm, eyesAt, frontArm, mouth, rows, stubArm, stubLegs } from '../body'
import type { FriendDef } from '../friend'

export type RegionKind = 'gyul' | 'harubang' | 'potato' | 'chestnut' | 'melon' | 'pear' | 'persimmon' | 'greentea' | 'jindo' | 'moonbear' | 'gull' | 'moonjar'

const H = 0.5

/** 제주 감귤: 동글납작한 귤, 잎 두 장, 까만 화산섬 돌 같은 발 */
function gyul(pose: ClawdPose, put: Put) {
  const O = '#FF9B33'
  const O_D = '#DE7414'
  const O_L = '#FFC77A'
  stubArm(pose, put, false, [1, 15], 4, O_D)
  rows(put, [[0, 5, 8], [1, 3, 12], [2, 2, 14], [3, 2, 14], [4, 2, 14], [5, 2, 14], [6, 3, 12], [7, 5, 8]], O)
  put(8, -1, 1, 1, '#6B4A2A')
  put(9, -1, 1, 1, '#3F8A33')
  put(9, -2, 4, 1, '#58A845')
  put(10, -1, 4, 1, '#3F8A33')
  put(9.5, -1.5, 3, H, '#8BD070', 1)
  put(5, -1, 3, 1, '#58A845')
  put(8, 0, 2, H, '#58A845', 1)
  put(4, 1.5, 2, H, O_L, 1)
  put(3.5, 2, H, 1.5, O_L, 1)
  for (const [c, r] of [[4, 5], [13, 2], [14, 5], [6, 6.5], [11, 6.5], [12, 1.5]] as const) put(c, r, H, H, O_D, 1)
  put(5, 7.5, 8, H, O_D, 1)
  eyesAt(pose, put, 6, 3, 5)
  mouth(pose, put, 9, 5)
  stubArm(pose, put, true, [1, 15], 4, O_D)
  stubLegs(pose, put, [5, 7, 10, 12], O_D, '#5B4A44')
}

/** 제주 돌하르방: 벙거지, 구멍 숭숭 현무암, 툭 튀어나온 눈, 뭉툭한 코, 배에 얹은 두 손 */
function harubang(pose: ClawdPose, put: Put) {
  const R = '#858B98'
  const R_D = '#565C69'
  const R_L = '#C3C8D1'
  stubArm(pose, put, false, [2, 14], 5, R_D)
  rows(put, [[-3, 6, 6], [-2, 5, 8], [-1, 5, 8], [0, 3, 12], [1, 4, 10], [2, 4, 10], [3, 4, 10], [4, 4, 10], [5, 4, 10], [6, 4, 10], [7, 4, 10]], R)
  put(3, 0, 12, H, R_L, 1)
  put(3, 0.5, 12, H, R_D, 1)
  put(6, -2.5, 1.5, H, R_L, 1)
  // 구멍
  for (const [c, r] of [[10.5, -2], [7, -1], [12, -1], [4.5, 5], [13, 5.5], [12.5, 1]] as const) put(c, r, H, H, R_D, 1)
  // 툭 튀어나온 눈: 밝은 눈두덩과 아래 그늘
  for (const c of [5.5, 10.5]) {
    put(c, 1.5, 2, 3, R_L, 1)
    put(c, 4.5, 2, H, R_D, 1)
  }
  // 뭉툭한 코
  put(8.5, 2, 1, 1.5, '#A5ABB7', 1)
  put(8, 3.5, 2, 1, '#A5ABB7', 1)
  put(8, 4.5, 2, H, R_D, 1)
  // 배에 얹은 두 손: 하나는 위에, 하나는 아래에
  put(5, 6, 4, 1, R_L, 1)
  put(5, 7, 4, H, R_D, 1)
  put(9.5, 6.5, 3.5, 1, R_L, 1)
  put(9.5, 7.5, 3.5, H, R_D, 1)
  eyesAt(pose, put, 6, 2, 5)
  mouth(pose, put, 9, 5, 'line')
  stubArm(pose, put, true, [2, 14], 5, R_D)
  stubLegs(pose, put, [5, 7, 10, 12], R_D, '#454A56')
}

/** 강원 감자: 울퉁불퉁 기우뚱한 몸, 하얀 감자꽃 한 송이, 흙 묻은 엉덩이 */
function potato(pose: ClawdPose, put: Put) {
  const P = '#E3BE86'
  const P_D = '#A87E4A'
  const P_L = '#F8E2B8'
  const SOIL = '#6F4D2C'
  stubArm(pose, put, false, [1, 15], 4, P_D)
  rows(put, [[-1, 8, 5], [0, 5, 9], [1, 4, 11], [2, 3, 12], [3, 3, 12], [4, 3, 13], [5, 2, 14], [6, 2, 13], [7, 4, 10]], P)
  // 감자꽃: 잎 하나, 꽃잎 다섯, 노란 가운데
  put(9, -2, 1, 1, '#5E9E47')
  put(6, -2, 3, 1, '#6DB555')
  put(8, -4, 3, 1, '#F3ECFB')
  put(9, -5, 1, 3, '#F3ECFB')
  put(8, -3, 1, 1, '#C9B3E6')
  put(10, -3, 1, 1, '#C9B3E6')
  put(9, -4, 1, 1, '#FFC53D', 1)
  put(6, H, 2, H, P_L, 1)
  put(4.5, 1.5, 1, H, P_L, 1)
  // 씨눈
  for (const [c, r] of [[12.5, 1], [3.5, 5], [13.5, 5], [9.5, 0]] as const) {
    put(c, r, 1, H, P_D, 1)
    put(c + H, r + H, H, H, '#8A6231', 1)
  }
  // 흙
  for (const [c, r, w] of [[4, 7.5, 10], [2, 6.5, 1.5], [5, 7, 2], [10.5, 7, 3], [13.5, 6.5, 1.5]] as const) put(c, r, w, H, SOIL, 1)
  eyesAt(pose, put, 6, 3, 5)
  mouth(pose, put, 9, 5)
  stubArm(pose, put, true, [1, 15], 4, P_D)
  stubLegs(pose, put, [5, 7, 10, 12], P_D, SOIL)
}

/** 공주 밤: 뾰족한 꼭지, 반들반들한 갈색, 아래는 까슬한 밑동 */
function chestnut(pose: ClawdPose, put: Put) {
  const B = '#A4552B'
  const B_D = '#7A3A19'
  const B_L = '#DF9A66'
  const T = '#EBCB9B'
  stubArm(pose, put, false, [1, 15], 4, B_D)
  put(8.5, -2, 1, 1, T)
  rows(put, [[-1, 7, 4], [0, 6, 6], [1, 4, 10], [2, 3, 12], [3, 2, 14], [4, 2, 14], [5, 2, 14]], B)
  // 밝은 얼굴: 보늬를 벗긴 자리
  rows((c, r, w, h, col) => put(c, r, w, h, col, 1), [[1.5, 6, 6], [2, 5, 8], [3, 4.5, 9], [4, 4.5, 9], [5, 5, 8]], T)
  rows(put, [[6, 3, 12], [7, 4, 10]], '#D9AE75')
  for (const c of [4, 6, 8, 10, 12]) put(c, 6.5, H, H, '#A9793F', 1)
  put(7, -H, 1, H, B_L, 1)
  put(4, 1.5, 1, H, B_L, 1)
  put(3, 2.5, H, 1.5, B_L, 1)
  eyesAt(pose, put, 6, 2, 5)
  mouth(pose, put, 9, 4)
  stubArm(pose, put, true, [1, 15], 4, B_D)
  stubLegs(pose, put, [5, 7, 10, 12], B_D, '#5C2A10')
}

/** 성주 참외: 샛노란 몸에 하얀 골, 꼭지 하나 */
function melon(pose: ClawdPose, put: Put) {
  const Y = '#FFD23C'
  const Y_D = '#E0A315'
  stubArm(pose, put, false, [1, 15], 4, Y_D)
  put(9, -3, 1, 1, '#7DBB52')
  put(8, -2, 2, 1, '#5E9A3A')
  rows(put, [[-1, 6, 6], [0, 5, 8], [1, 4, 10], [2, 3, 12], [3, 3, 12], [4, 3, 12], [5, 3, 12], [6, 4, 10], [7, 5, 8]], Y)
  // 하얀 골: 바깥으로 휜다
  for (const [c, r, h] of [[6.5, -1, 1], [6, 0, 1], [5, 1, 1], [4, 2, 4], [5, 6, 1], [6, 7, 1], [11, -1, 1], [11.5, 0, 1], [12.5, 1, 1], [13.5, 2, 4], [12.5, 6, 1], [11.5, 7, 1], [8.5, -1, 3]] as const) put(c, r, H, h, '#FFF9DC', 1)
  put(8.5, 6, H, 2, '#FFF9DC', 1)
  put(5, 7.5, 8, H, Y_D, 1)
  eyesAt(pose, put, 6, 3, 5)
  mouth(pose, put, 9, 5)
  stubArm(pose, put, true, [1, 15], 4, Y_D)
  stubLegs(pose, put, [6, 7, 10, 11], Y_D, '#B47E0C')
}

/** 나주 배: 커다란 황금빛 배, 점점이 박힌 무늬, 긴 꼭지. 멍들지 말라고 하얀 그물 망을 입었다 */
function pear(pose: ClawdPose, put: Put) {
  const P = '#E5AF45'
  const P_D = '#B27C22'
  const P_L = '#FBE09A'
  const NET = '#FFFFFF'
  stubArm(pose, put, false, [0, 16], 4, P_D)
  put(9, -4, 1, 2, '#6B4A2A')
  put(8, -2, 2, 1, '#6B4A2A')
  put(10, -4, 3, 1, '#7CC05E')
  rows(put, [[-1, 6, 6], [0, 4, 10], [1, 3, 12], [2, 2, 14], [3, 2, 14], [4, 2, 14], [5, 2, 14], [6, 2, 14], [7, 3, 12]], P)
  for (const [c, r] of [[5, 1], [9, H], [12, 1.5], [3, 3], [14.5, 3.5], [8.5, 2], [13.5, 2]] as const) put(c, r, H, H, P_L, 1)
  put(4, H, 2, H, P_L, 1)
  put(3, 1.5, H, 1, P_L, 1)
  // 그물 망: 아래쪽을 감싼 마름모 무늬
  for (let i = 0; i < 28; i++) {
    const c = 2 + i / 2
    const k = i % 4
    const rowsOn = k === 0 ? [6] : k === 2 ? [7] : [6.5, 7.5]
    for (const r of rowsOn) if (r < 7 || (c >= 3 && c < 15)) put(c, r, H, H, NET, 1)
    if (k === 0) put(c, 5.5, H, H, NET, 1)
  }
  eyesAt(pose, put, 6, 3, 5)
  mouth(pose, put, 9, 5)
  stubArm(pose, put, true, [0, 16], 4, P_D)
  stubLegs(pose, put, [5, 7, 10, 12], P_D, '#7E561F')
}

/** 상주 곶감: 하얗게 분이 핀 주홍색 감, 매달던 끈과 꼭지 잎 */
function persimmon(pose: ClawdPose, put: Put) {
  const O = '#E2703A'
  const O_D = '#B24A1D'
  const POW = '#FBE3D2'
  stubArm(pose, put, false, [1, 15], 4, O_D)
  // 끈: 고리로 묶었다
  for (const [c, r, w, h] of [[8.5, -5, 1, H], [8, -4.5, H, 1.5], [9.5, -4.5, H, 1.5], [8.5, -3, 1, 1]] as const) put(c, r, w, h, '#E8D6AE')
  put(6, -1, 6, 1, '#8A6B3C')
  put(5, 0, 2, 1, '#8A6B3C', 1)
  put(11, 0, 2, 1, '#8A6B3C', 1)
  put(8, -2, 2, 1, '#6B5029')
  rows(put, [[0, 4, 10], [1, 3, 12], [2, 3, 12], [3, 3, 12], [4, 3, 12], [5, 4, 10], [6, 5, 8], [7, 7, 4]], O)
  put(7, 0, 4, H, '#8A6B3C', 1)
  // 하얀 분: 위쪽과 가장자리에 소복이
  for (const [c, r, w] of [[4, 1, 2], [3.5, 1.5, 1], [12, 1, 1.5], [13.5, 2, 1], [3.5, 4.5, 1], [13, 4.5, 1], [6, 6.5, 1.5], [10.5, 6, 1.5], [8, 7, 1], [5, 5.5, H], [9, 1, 1]] as const) put(c, r, w, H, POW, 1)
  for (const [c, r, h] of [[5.5, 2, 1], [12.5, 5, 1]] as const) put(c, r, H, h, O_D, 1)
  eyesAt(pose, put, 6, 2, 5)
  mouth(pose, put, 9, 4)
  stubArm(pose, put, true, [1, 15], 4, O_D)
  stubLegs(pose, put, [6, 7, 10, 11], O_D, '#7E3312')
}

/** 보성 녹차: 김이 오르는 찻잔, 동동 뜬 찻잎 */
function greentea(pose: ClawdPose, put: Put) {
  const C = '#F2F0E4'
  const C_D = '#C8C4AF'
  const G = '#9CC65A'
  stubArm(pose, put, false, [1, 15], 4, '#7FA447')
  const w = Math.floor((pose.phase ?? 0) * 1.5) % 2 ? H : 0
  for (const [c, r] of [[4, -3], [13, -4]] as const) {
    put(c + w, r, H, 1, 'rgba(255,255,255,0.7)', 1)
    put(c + H - w, r + 1, H, 1, 'rgba(255,255,255,0.5)', 1)
  }
  // 머리 위 찻잎 셋
  put(8.5, -2, 1, 2, '#4E8A35')
  put(8.5, -4, 1, 2, '#A5DB86')
  put(9.5, -2, 2, 1, '#5FA544')
  put(10.5, -3, 2, 1, '#7CC05E')
  put(6.5, -2, 2, 1, '#5FA544')
  put(5.5, -3, 2, 1, '#7CC05E')
  rows(put, [[0, 3, 12], [1, 3, 12]], G)
  put(3, 0, 12, H, '#C6E48E', 1)
  put(2, 1, 14, 1, '#FFFFFF')
  rows(put, [[2, 3, 12], [3, 3, 12], [4, 3, 12], [5, 3, 12], [6, 4, 10], [7, 6, 6]], C)
  // 잔에 그은 파란 줄과 잎 무늬
  put(3, 2.5, 12, H, '#8FB3D9', 1)
  put(12, 5.5, 1.5, H, '#7CC05E', 1)
  put(12.5, 5, H, H, '#7CC05E', 1)
  put(6, 7.5, 6, H, C_D, 1)
  put(4, 6.5, H, H, C_D, 1)
  eyesAt(pose, put, 6, 3, 5)
  mouth(pose, put, 9, 5.5)
  stubArm(pose, put, true, [1, 15], 4, '#7FA447')
  stubLegs(pose, put, [6, 7, 10, 11], '#7FA447', '#587A2C')
}

/** 진도 진돗개: 쫑긋한 귀, 말린 꼬리, 밝은 주둥이 */
function jindo(pose: ClawdPose, put: Put) {
  const F = '#F0BE7C'
  const F_D = '#C68843'
  const F_L = '#FFF0D9'
  const wag = pose.legs?.[0] || pose.cheer ? H : 0
  // 등으로 말린 꼬리
  put(1, 1 - wag, 2, 3, F, -1)
  put(0, H - wag, 2, 1, F, -1)
  put(0, 1.5 - wag, 1, 1, F_L, -1)
  stubArm(pose, put, false, [2, 14], 5, F_D)
  // 귀
  for (const c of [4, 11]) {
    put(c, -2, 3, 2, F)
    put(c + 1, -3, 1, 1, F)
    put(c + 1, -1.5, 1, 1.5, '#F3A08A', 1)
  }
  rows(put, [[0, 4, 10], [1, 3, 12], [2, 3, 12], [3, 3, 12], [4, 3, 12], [5, 4, 10], [6, 4, 10], [7, 5, 8]], F)
  // 주둥이와 볼, 가슴털
  rows((c, r, w, h, col) => put(c, r, w, h, col, 1), [[3.5, 7, 4], [4, 6.5, 5], [5, 7, 4], [6, 6, 6], [7, 7, 4]], F_L)
  for (const c of [5.5, 11]) put(c, 1, 1, H, F_L, 1)
  put(8.5, 3.5, 1, H, '#1b1310', 1)
  eyesAt(pose, put, 6, 2, 5)
  mouth(pose, put, 9, 4.5)
  stubArm(pose, put, true, [2, 14], 5, F_D)
  stubLegs(pose, put, [5, 7, 10, 12], F, F_L)
}

/** 지리산 반달곰: 까만 털 대신 밤색을 써서 어두운 화면에서도 보인다. 가슴에 반달 */
function moonbear(pose: ClawdPose, put: Put) {
  const B = '#6E5A66'
  const B_D = '#4C3D48'
  const M = '#D9BFA6'
  stubArm(pose, put, false, [1, 15], 5, B_D)
  for (const c of [3, 12]) {
    put(c, -2, 3, 2, B)
    put(c + 1, -1.5, 1, 1.5, '#B98A86', 1)
  }
  rows(put, [[-1, 5, 8], [0, 4, 10], [1, 3, 12], [2, 3, 12], [3, 3, 12], [4, 3, 12], [5, 3, 12], [6, 3, 12], [7, 4, 10]], B)
  // 눈 둘레와 주둥이는 밝게
  rows((c, r, w, h, col) => put(c, r, w, h, col, 1), [[1, 5, 3], [1, 10, 3], [2, 5, 8], [3, 6, 6]], M)
  put(8.5, 2.5, 1, H, '#1b1310', 1)
  // 가슴의 반달: 옆으로 넓으면 웃는 입으로 보인다. 좁고 깊은 V 로
  for (const [c, r, w] of [[6, 4.5, 1], [11, 4.5, 1], [6, 5, 1.5], [10.5, 5, 1.5], [6.5, 5.5, 1.5], [10, 5.5, 1.5], [7, 6, 1.5], [9.5, 6, 1.5], [7.5, 6.5, 3], [8, 7, 2], [8.5, 7.5, 1]] as const) put(c, r, w, H, '#FFF4D6', 1)
  eyesAt(pose, put, 6, 1, 5)
  mouth(pose, put, 9, 3.5)
  stubArm(pose, put, true, [1, 15], 5, B_D)
  stubLegs(pose, put, [5, 7, 10, 12], B_D, '#3B2F38')
}

/** 부산 갈매기: 하얀 몸, 회색 날개, 노란 부리 끝에 빨간 점 */
function gull(pose: ClawdPose, put: Put) {
  const W = WHITE
  const G = '#9FB0C4'
  const G_D = '#54647A'
  const f = Math.max(-1, backArm(pose))
  // 꽁지와 뒷날개
  put(1, 5, 2, 1, G, -1)
  put(0, 6, 2, 1, G_D, -1)
  put(2, 3 - f, 2, 3, G, -1)
  put(1, 4 - f, 1, 2, G_D, -1)
  rows(put, [[-1, 6, 6], [0, 5, 8], [1, 4, 10], [2, 4, 10], [3, 4, 10], [4, 3, 12], [5, 3, 12], [6, 3, 12], [7, 5, 8]], W)
  // 등은 잿빛, 배는 옅은 그늘 (흰 몸은 밝은 화면에서 안 보인다)
  put(4, 1, 1, 3, G)
  put(3, 4, 2, 3, G)
  put(4, 0, 2, 1, '#C9D4E1')
  put(5, 6, 8, 1, '#C3D0DE')
  put(5, 7, 8, 1, '#AEBDCE')
  put(7, -1.5, 1.5, H, W)
  eyesAt(pose, put, 7, 1, 5)
  // 앞날개
  const a = Math.max(-1, frontArm(pose))
  put(12, 5 - a, 3, 2, G)
  put(14, 5 - a, 2, 1, G_D, 1)
  put(12, 5 - a, 2, H, '#C7D3E0', 1)
  // 부리: 앞으로 길게. 날개를 들어도 보이게 맨 나중에
  put(13, 3, 3, 1, '#FFC53D', 1)
  put(14, 4, 2, H, '#E79A1C', 1)
  put(15, 3.5, H, 1, '#E5483B', 1)
  stubLegs(pose, put, [6, 7, 10, 11], '#FFB02E', '#E08A12')
}

/** 이천 달항아리: 우윳빛 둥근 몸, 살짝 이지러진 어깨, 달처럼 한쪽으로 기운 그늘. 무늬는 없다 */
function moonjar(pose: ClawdPose, put: Put) {
  const J = '#F1E9D6'
  const J_M = '#DCCFB2'
  const J_D = '#B9AB8C'
  stubArm(pose, put, false, [1, 15], 4, J_D)
  put(6, -3, 6, 1, J)
  put(6, -3, 6, H, '#FFFFFF', 1)
  put(6.5, -2, 5, 1, J_D)
  rows(put, [[-1, 6, 6], [0, 4, 10], [1, 3, 12], [2, 3, 12], [3, 3, 12], [4, 3, 12], [5, 3, 12], [6, 4, 10], [7, 5, 8]], J)
  // 초승달 모양 그늘: 오른쪽 어깨에서 바닥으로
  for (const [c, r, w] of [[12, H, 2], [13, 1, 2], [13.5, 1.5, 1.5], [14, 2, 1], [14, 2.5, 1], [14, 3, 1], [14, 3.5, 1], [14, 4, 1], [13.5, 4.5, 1.5], [13, 5, 2], [12, 5.5, 3], [4, 6, 10], [4, 6.5, 10], [5, 7, 8]] as const) put(c, r, w, H, J_M, 1)
  put(5, 7.5, 8, H, J_D, 1)
  put(11, 6.5, 3, H, J_D, 1)
  // 물레 자국과 빛
  put(3, 5.5, 4, H, J_M, 1)
  put(5, H, 2, H, '#FFFFFF', 1)
  put(4, 1, 1, 1.5, '#FFFFFF', 1)
  eyesAt(pose, put, 6, 2, 5)
  mouth(pose, put, 9, 4)
  stubArm(pose, put, true, [1, 15], 4, J_D)
  stubLegs(pose, put, [6, 7, 10, 11], J_D, '#93876A')
}

const at = (eye: number, head = -1, hand: [number, number] = [0, 0]): FriendDef['spots'] => ({ blush: [4, 12, eye + 2, 2], tear: [5, 12, eye + 2], hand, head, eye })

export const REGION_FRIENDS: Record<RegionKind, FriendDef> = {
  gyul: { name: '감귤', place: '제주', group: 'region', talk: ['🍊 혼저 옵서예!', '🤭 까다 보면 열 개야', '✋ 손끝이 노래졌어', '😚 새콤달콤!'], body: gyul, knit: 1, spots: at(3) },
  harubang: { name: '돌하르방', place: '제주', group: 'region', talk: ['🗿 나 지금 웃는 거야', '🌬️ 바람쯤은 익숙해', '🤲 배 위에 손 얹어 봐', '🗿 서두르지 마'], body: harubang, knit: 0, spots: at(2, -3) },
  potato: { name: '감자', place: '강원', group: 'region', talk: ['🥔 포슬포슬해', '🧈 버터 한 조각만', '🌼 내 꽃 처음 보지?', '⛰️ 산 공기 좋다'], body: potato, knit: 0, spots: at(3) },
  chestnut: { name: '알밤', place: '공주', group: 'region', talk: ['🌰 속이 꽉 찼어', '🔥 군밤 냄새 난다', '🦔 가시옷은 두고 왔어'], body: chestnut, knit: 2, spots: at(2) },
  melon: { name: '참외', place: '성주', group: 'region', talk: ['💛 노랄수록 달아', '😋 씨까지 먹어야지', '☀️ 햇살을 듬뿍 먹었어'], body: melon, knit: 2, spots: at(3) },
  pear: { name: '꿀배', place: '나주', group: 'region', talk: ['🍐 한 입에 과즙이 팡!', '💧 목마를 땐 나지', '🤍 이 망이 내 옷이야'], body: pear, knit: 1, spots: at(3) },
  persimmon: { name: '곶감', place: '상주', group: 'region', talk: ['🐯 호랑이도 나 무서워해', '❄️ 하얀 건 달콤한 분이야', '🧡 말랑말랑해'], body: persimmon, knit: 2, spots: at(2) },
  greentea: { name: '녹차', place: '보성', group: 'region', talk: ['🍵 한 잔 하고 하자', '😌 천천히 우러나는 거야', '🌿 초록 언덕 봤어?'], body: greentea, knit: 1, spots: at(3, -2) },
  jindo: { name: '진돗개', place: '진도', group: 'region', talk: ['🐾 길은 내가 기억해', '🐕 멍! 단어 물어 왔어', '👃 간식 냄새 난다'], body: jindo, knit: 1, spots: at(2, -2) },
  moonbear: { name: '반달곰', place: '지리산', group: 'region', talk: ['🌙 내 가슴에 반달 봤어?', '🍯 꿀 있는 데 알아', '😴 겨울잠은 좀 이따가'], body: moonbear, knit: 0, spots: at(1, -1) },
  gull: { name: '갈매기', place: '부산', group: 'region', talk: ['🌊 끼룩끼룩', '🍤 새우 과자 있어?', '🏖️ 바다 보러 갈래?', '🐦 마, 단어 외웠나?'], body: gull, knit: 0, spots: { blush: [5, 11, 4, 2], tear: [6, 12, 4], hand: [0, 0], head: -1, eye: 1 } },
  moonjar: { name: '달항아리', place: '이천', group: 'region', talk: ['🌕 보름달 아니야', '🤍 조금 기울어도 예뻐', '🤫 살살 다뤄 줘'], body: moonjar, knit: 3, spots: at(2, -2) },
}
