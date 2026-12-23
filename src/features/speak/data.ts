import raw from './speakData.json'
import { audioKey } from '@/speech/audioKey'

/*
 * 사진 보고 말하기 (12/24): DET 「Speak About the Photo」 답 틀 네 문장 × 그림 다섯 장. 문장은 모두 새로 썼다.
 * en 의 [ ] 는 다른 그림에도 그대로 쓰는 답 틀. 음성은 work/duo-assets/tts/gen-speak.mjs → public/speak/<목소리>/<key>.ogg
 */
export interface Line {
  en: string
  ko: string
}
export interface Frame {
  key: string
  label: string
  tip: string
}
export interface SpeakItem {
  id: string
  img: string
  title: string
  lines: Line[]
}

const data = raw as { voices: string[]; frames: Frame[]; items: SpeakItem[] }
export const { voices: VOICES, frames: FRAMES, items: ITEMS } = data

export const plain = (en: string) => en.replace(/[[\]]/g, '')

/** 답 틀과 나머지로 나누기: "[This picture shows] a dog." → { frame, rest } */
export function split(en: string): { frame: string; rest: string } {
  const m = /^\[([^\]]+)\]\s*(.*)$/.exec(en)
  return m ? { frame: m[1], rest: m[2] } : { frame: '', rest: en }
}

export const speakUrl = (voice: string, en: string) => `${import.meta.env.BASE_URL}speak/${voice}/${audioKey(plain(en))}.ogg`
