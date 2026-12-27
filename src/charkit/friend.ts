/*
 * 친구 하나의 정의 (12/23). 새 친구는 이 모양의 객체 하나로 끝난다. 규격과 만드는 순서는 docs/char-system.md
 *   보기: friends/food.ts · 규격 검사: check.ts (시험 charkit.test.ts 가 모든 친구에 돌린다)
 */
import type { ClawdPose } from '../components/clawd'
import type { Anchors, Put } from '../components/motionKit'

/** 몸 격자 규격 */
export const GRID = {
  /** 가로 칸 (가운데 = 9) */
  cols: 18,
  /** 몸 줄 (0 = 머리, 8~9 = 다리, 땅 = 10) */
  rows: 10,
  /** 다리가 시작하는 줄. 앉거나 누우면 여기부터 없다 */
  legRow: 8,
  /** 머리 위로 솟아도 되는 줄 (뿔 · 꼬치 · 빨대). 이보다 높으면 말풍선과 부딪힌다 */
  above: 5,
  /** 몸 옆으로 나가도 되는 칸 (팔 · 꼬리 · 손잡이) */
  side: 2,
  /** 소품의 가장 작은 크기 (칸). 몸은 한 칸, 소품과 무늬만 반 칸 */
  half: 0.5,
  /** 무대에서 한 칸의 크기: 친구 키 k 의 이만큼 */
  cell: 0.075,
} as const

/** 고르기 화면에서 묶는 갈래 */
export type FriendGroup = 'basic' | 'frog' | 'dust' | 'winter' | 'season' | 'food' | 'region'
export const GROUP_NAME: Record<FriendGroup, string> = { basic: '늘 있는 친구', frog: '개구리 친구', dust: '먼지 친구', winter: '겨울 친구', season: '철마다 친구', food: '먹을거리 친구', region: '우리 동네 친구' }

export interface FriendDef {
  name: string
  group: FriendGroup
  /** 우리 동네 친구가 사는 곳. 고르기 화면에서 이름 옆에 적고, 톡 누르면 옆 친구가 이곳 이야기로 받아 준다 */
  place?: string
  body: (pose: ClawdPose, put: Put) => void
  /** 소품 자리표 (뜻은 motionKit.ts 의 Anchors) */
  spots: Anchors
  /** 다리가 없는 몸 (앉거나 누워도 내려앉지 않는다) */
  legless?: boolean
  /** 털모자 색 번호 (scene.ts 의 KNITS). 몸 색과 겹치지 않게 */
  knit?: number
  /** 뒷모습에서 덮을 색: [앞면 색, 등 색] */
  back?: readonly [string, string]
  /** 톡 눌렀을 때 이 친구만 하는 말 (이모지로 시작, 열네 글자까지) */
  talk?: readonly string[]
}
