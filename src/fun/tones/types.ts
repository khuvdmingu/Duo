/** 말투 한 벌 (12/22): 주접 채팅의 대사, 닉네임, 도장 글씨, 후원 알림 문구를 통째로 바꾼다. 쓰는 규칙은 docs/hype-chat-style.md */
export type ToneKey = 'live' | 'fan' | 'soccer' | 'court' | 'shopping'

export interface TonePack {
  key: ToneKey
  emoji: string
  title: string
  /** 설정에 보여 줄 맛보기 두 줄: 맞혔을 때, 틀렸을 때 */
  sample: [string, string]
  /** 채팅 위 빨간 딱지 */
  badge: string
  /** 후원 알림 한 줄 = 이모지 + 닉네임 + mid + 금액 + unit + tail */
  gift: { emoji: string; mid: string; unit: string; tail: string }
  nicks: readonly string[]
  correct: readonly string[]
  fast: readonly string[]
  hard: readonly string[]
  high: readonly string[]
  combo: readonly string[]
  betWin: readonly string[]
  betLose: readonly string[]
  comeback: readonly string[]
  known: readonly string[]
  learn: readonly string[]
  reveal: readonly string[]
  /** 놀림은 늘 defend 답글과 짝으로 나간다 */
  tease: readonly string[]
  defend: readonly string[]
  wrong: readonly string[]
  /** 잇달아 3번 넘게 틀렸을 때: 놀림 없이 응원만 */
  support: readonly string[]
  gold: readonly string[]
  shine: readonly string[]
  done: readonly string[]
  donate: readonly string[]
  donateWrong: readonly string[]
  night?: readonly string[]
  /** 🤖 GPT식 아첨 시청자 (없는 말투도 있다) */
  botCorrect?: readonly string[]
  botWrong?: readonly string[]
  /** 도장 글씨: 네모반듯체에 있는 한글, 숫자, !? 만 */
  stamp: Record<'correct' | 'combo' | 'wrong' | 'betWin' | 'betLose' | 'comeback' | 'gold', readonly string[]>
}
