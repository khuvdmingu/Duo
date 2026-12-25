import { allWords, getKV, setKV } from '@/db/db'
import { bgmDuck } from '@/lib/bgm'
import { playNatural, stopNatural } from '@/speech/natural'
import { speaker, speechVolume } from '@/speech/tts'
import { emptyState, type SoundState } from './ladder'
import { SPELL, soundUrl, type SoundKind } from './data'

/*
 * 귀 훈련 저장·재생 (12/13). 진도는 KV 'soundTrain' 하나 (Dexie 판을 올리지 않는다 — 백업에도 KV 로 같이 들어간다)
 */
const KEY = 'soundTrain'

export async function loadSound(): Promise<SoundState> {
  const s = await getKV<SoundState | null>(KEY, null)
  return s?.v === 1 ? { ...emptyState(), ...s } : emptyState()
}

export const saveSound = (s: SoundState) => setKV(KEY, s)

/** 가장 마지막에 튼 소리만 배경음악을 되돌린다 (tts.ts 의 speakGen 과 같은 까닭) */
let playGen = 0

/** 미리 만든 음성을 튼다. 파일이 없거나 못 틀면 폰 음성으로 (글만 읽음) */
export async function playSound(voice: string, kind: SoundKind, text: string, rate = 1): Promise<void> {
  const me = ++playGen
  speaker.stop() // 배경음악을 되돌리므로 줄이기보다 먼저
  bgmDuck(true)
  try {
    // playNatural 은 0.9 가 보통 빠르기
    if (await playNatural(soundUrl(voice, kind, text), 0.9 * rate, speechVolume())) return
    await speaker.speak(text, 0.9 * rate)
  } finally {
    if (me === playGen) bgmDuck(false)
  }
}

export function stopSound() {
  stopNatural()
  speaker.stop()
}

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** 내 단어(배우는 중·알아요) 철자 목록 */
export async function myLemmas(): Promise<string[]> {
  const ws = (await allWords()).filter((w) => w.status === 'learning' || w.status === 'known')
  return [...new Set(ws.map((w) => w.lemma.toLowerCase()))]
}

/** 짝마다 「이 소리가 든 내 단어」 수 (모음 짝은 철자로 못 가려서 없음) */
export function myWordCounts(lemmas: string[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [k, re] of Object.entries(SPELL)) if (re) out[k] = lemmas.filter((w) => re.test(w)).length
  return out
}
