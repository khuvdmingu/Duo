import * as L from '../hypeLines'
import type { Tag, TonePack } from './types'

/** 닉네임마다 늘 같은 딱지: 매니저 둘, 셋에 하나쯤은 구독 개월 수 */
const MODS = ['두부조아', '눈팅3년차']
function tagOf(nick: string): Tag | undefined {
  if (MODS.includes(nick)) return { text: '매니저', color: '#34d399' }
  const h = [...nick].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7)
  return h % 3 === 0 ? { text: `${(h % 23) + 1}개월`, color: '#a78bfa' } : undefined
}

/** 인방 (기본): 인터넷 방송 채팅창. 대사는 hypeLines.ts */
export const LIVE: TonePack = {
  key: 'live',
  emoji: '📺',
  title: '인방',
  sample: ['?? 어케 앎', '아니 ㅋㅋㅋㅋ'],
  badge: 'LIVE',
  gift: { emoji: '💸', mid: '님이 ', unit: '원', tail: ' 후원!' },
  nicks: L.NICKS,
  correct: L.CORRECT,
  fast: L.FAST,
  hard: L.HARD,
  high: L.HIGH,
  combo: L.COMBO,
  betWin: L.BET_WIN,
  betLose: L.BET_LOSE,
  comeback: L.COMEBACK,
  known: L.KNOWN,
  learn: L.LEARN,
  reveal: L.REVEAL,
  tease: L.TEASE,
  defend: L.DEFEND,
  wrong: L.WRONG,
  support: L.SUPPORT,
  gold: L.RARE_GOLD,
  shine: L.RARE_SHINY,
  done: L.DONE,
  donate: L.DONATE_MSG,
  donateWrong: L.DONATE_WRONG_MSG,
  night: L.NIGHT,
  botCorrect: L.BOT_CORRECT,
  botWrong: L.BOT_WRONG,
  botChat: L.BOT_CHAT,
  stamp: L.STAMP,
  waves: L.WAVES,
  wavesWrong: L.WAVES_WRONG,
  chatter: L.CHATTER,
  system: L.SYSTEM,
  tagOf,
}
