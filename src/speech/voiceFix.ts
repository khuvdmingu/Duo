import { audioKey } from './audioKey'
import fix from './voiceFix.json'

/*
 * 품사에 따라 소리가 다른 단어 (12/29).
 * 음성 파일 이름은 글의 해시라 live(살다)와 live(생방송의)가 같은 파일을 썼고, 앞의 것이 「라이브」로 들렸다.
 * 표제어 38개는 카드 번호(live#v)를 글 대신 써서 따로 만든 파일을 틀고, 그 단어가 든 예문과 연어 124개도 바로 읽은 파일을 먼저 튼다.
 * - 목록과 발음 기호: voiceFix.json (표제어 = 카드 번호, 글 = 대괄호가 든 예문·연어)
 * - 파일: public/voice-fix/{f,fm}/<key>.ogg. 작아서(두 목소리 합쳐 1.8MB) 앱에 같이 넣는다. 받아 둔 묶음(w·s·x)은 그대로라 폰이 다시 받지 않는다
 * - 만들기: scripts/voice-fix.py
 */
const KEYS = new Set([...Object.keys(fix.words), ...Object.keys(fix.texts)].map(audioKey))

export type FixKind = 'f' | 'fm'

/** 바로 읽은 파일이 따로 있는 글인지 (글의 해시로) */
export const isFixed = (key: string) => KEYS.has(key)

/** 표제어를 읽을 때 넘길 글: 품사에 맞는 소리가 따로 있으면 카드 번호, 없으면 글 그대로 */
export function voiceText(w: { id: string; lemma: string }, text: string = w.lemma): string {
  return w.id in fix.words && text.trim().toLowerCase() === w.lemma.toLowerCase() ? w.id : text
}

/** 폰 음성이 읽을 글 (카드 번호면 표제어만) */
export const spokenText = (text: string) => (text in fix.words ? text.slice(0, text.indexOf('#')) : text)

/** 앱에 든 파일의 자리 (웹 주소는 앞에 BASE_URL, 안드로이드 서비스는 assets/public) */
export const fixPath = (kind: FixKind, key: string) => `voice-fix/${kind}/${key}.ogg`
