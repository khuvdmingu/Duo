import { sameSound } from '@/data/homophones'
import type { Word } from '@/data/types'
import { normalize } from './grading'

export type WrongKind = 'form' | 'syn' | 'sound'

/**
 * 틀린 답이 철자 실수가 아니라 다른 말일 때 무엇인지 (12/27).
 * 「정답과 6글자 달라요」는 commence 자리에 begin 을 쓴 사람에게 알려 주는 것이 없다. 철자를 견주는 말 대신 이것을 보여 준다.
 * form = 같은 단어의 다른 꼴 (began 자리에 begin). 표제어와 자료에 적힌 불규칙 꼴만 본다: 규칙으로 만든 꼴(formsOf)에는 stoped, goed 처럼 틀린 모양도 있다
 * syn = 비슷한 말, sound = 소리가 같은 다른 단어 (듣고 쓰기)
 */
export function wrongKind(word: Word, typed: string, answer: string): WrongKind | null {
  const t = normalize(typed)
  if (!t || t === normalize(answer)) return null
  if (sameSound(t, answer)) return 'sound'
  const forms = [word.lemma, ...(word.irr?.forms ?? []).flatMap((f) => f.split('/'))].map((f) => f.trim().toLowerCase())
  if (forms.includes(t)) return 'form'
  if (word.syn?.some((s) => s.toLowerCase() === t)) return 'syn'
  return null
}

export const WRONG_NOTE: Record<WrongKind, string> = {
  form: '같은 단어의 다른 꼴이에요. 이 자리에는 위의 꼴이 맞아요.',
  syn: '뜻이 비슷한 다른 단어예요. 여기서는 위 단어를 물었어요.',
  sound: '소리가 같은 다른 단어예요. 뜻을 같이 봐 두세요.',
}
