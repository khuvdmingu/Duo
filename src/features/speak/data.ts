import raw from './speakData.json'
import { audioKey } from '@/speech/audioKey'

/*
 * 사진 보고 말하기 (12/24): DET 「Speak About the Photo」 답 틀 네 문장 × 그림 다섯 장. 문장은 모두 새로 썼다.
 * en 의 [ ] 는 다른 그림에도 그대로 쓰는 답 틀. 음성은 work/duo-assets/tts/gen-speak.mjs → public/speak/<목소리>/<key>.ogg
 * 12/26: 시험처럼 사진으로 연습하도록 사진 같은 그림 32장을 더했다 (public/img/speak, 800×600).
 * 원본과 지시문은 work/duo-assets/codex-2026-12-26/speak. 문장은 그림을 한 장씩 보고 그 그림에 있는 것만 썼다.
 * 12/26 이어서: 종류가 다른 장면(동물, 풍경, 물건, 운동, 일터) 40장을 더 더해 77장이 됐고, 갈래를 여덟으로 나눴다.
 * 목록은 group 으로 묶어 접어 두고, 「다음 것」은 items 순서대로 고른다 (묶음이 섞이게 적어 둔다: merge-items.mjs 가 돌아가며 놓는다).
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
  /** 목록에서 묶어 보여 줄 갈래 (groups 에 있는 이름) */
  group: string
  lines: Line[]
}

const data = raw as { voices: string[]; frames: Frame[]; groups: string[]; items: SpeakItem[] }
export const { voices: VOICES, frames: FRAMES, groups: GROUPS, items: ITEMS } = data

export const plain = (en: string) => en.replace(/[[\]]/g, '')

/** 답 틀과 나머지로 나누기: "[This picture shows] a dog." → { frame, rest } */
export function split(en: string): { frame: string; rest: string } {
  const m = /^\[([^\]]+)\]\s*(.*)$/.exec(en)
  return m ? { frame: m[1], rest: m[2] } : { frame: '', rest: en }
}

export const speakUrl = (voice: string, en: string) => `${import.meta.env.BASE_URL}speak/${voice}/${audioKey(plain(en))}.ogg`
