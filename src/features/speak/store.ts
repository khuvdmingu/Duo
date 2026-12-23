import { getKV, setKV } from '@/db/db'

/** 말하기 진도 (KV 하나, Dexie 판 그대로). 녹음은 저장하지 않는다 */
export interface SpeakState {
  v: 1
  /** 그림마다 끝까지 한 횟수와 마지막 날 */
  done: Record<string, { n: number; last: number }>
  /** 받아쓰기로 본 관사: 말한 것 / 있어야 할 것 */
  articles: { ok: number; n: number }
  /** 받아쓰기 켜기 (목소리가 브라우저 회사 서버로 가므로 기본 끔) */
  dictate: boolean
}
export const emptySpeak = (): SpeakState => ({ v: 1, done: {}, articles: { ok: 0, n: 0 }, dictate: false })

const KEY = 'speakTrain'
export async function loadSpeak(): Promise<SpeakState> {
  const s = await getKV<SpeakState | null>(KEY, null)
  return s?.v === 1 ? { ...emptySpeak(), ...s } : emptySpeak()
}
export const saveSpeak = (s: SpeakState) => setKV(KEY, s)
