/** 말투 한 벌 (12/22): 주접 채팅의 대사, 닉네임, 도장 글씨, 후원 알림 문구를 통째로 바꾼다. 쓰는 규칙은 docs/hype-chat-style.md */
export type ToneKey = 'live' | 'mbti' | 'fan' | 'soccer' | 'court' | 'shopping'

/** 순간마다 대사 묶음 */
export interface Pools {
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
}

/** 이름 앞 작은 딱지 (매니저, 구독 개월 수, MBTI) */
export interface Tag {
  text: string
  color: string
}

/** 말하는 사람: 이 대사들은 이 닉네임(과 딱지)으로만 나온다 */
export interface Voice {
  nicks: readonly string[]
  tag?: Tag
  lines: Partial<Pools>
  /** 묶음 밖에서 하는 말 (잡담 chatter 의 한마디나 답글) */
  extra?: readonly string[]
}

export interface TonePack extends Pools {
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
  night?: readonly string[]
  /** 🤖 AI 챗봇 개그 (없는 말투도 있다) */
  botCorrect?: readonly string[]
  botWrong?: readonly string[]
  /** 시청자와 🤖 의 짧은 대화 (시청자부터 번갈아) */
  botChat?: readonly (readonly string[])[]
  /** 도장 글씨: 네모반듯체에 있는 한글, 숫자, !? 만 */
  stamp: Record<'correct' | 'combo' | 'wrong' | 'betWin' | 'betLose' | 'comeback' | 'gold', readonly string[]>

  /* ---------- 실제 채팅창처럼 (12/22) ---------- */
  /** 도배: 큰 순간에 여럿이 같은 말을 조금씩 다르게. 한 묶음에서 서너 줄 */
  waves?: readonly (readonly string[])[]
  wavesWrong?: readonly (readonly string[])[]
  /** 도배하는 사람들 (없으면 nicks) */
  waveNicks?: readonly string[]
  /** 공부와 상관없는 잡담 [한마디, 답글?] */
  chatter?: readonly (readonly [string, string?])[]
  /** 채팅창 알림. {u} 닉네임, {m} 개월 수, {r} 순위 */
  system?: readonly string[]
  /** 이 대사를 하는 사람 (voices.ts 의 withVoices 가 채운다) */
  speaker?: (line: string) => Voice
  /** 닉네임마다 늘 같은 딱지 (구독 개월 수, 매니저) */
  tagOf?: (nick: string) => Tag | undefined
  /** 앞사람 딱지를 보고 이 답글이 말이 되는지 (「너 T야?」는 T 에게만) */
  replyOk?: (line: string, prev?: Tag) => boolean
  /** 한 반응 안에서 같은 딱지(유형)는 한 번만 말한다 */
  oneEach?: boolean
}
