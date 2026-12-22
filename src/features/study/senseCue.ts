import type { Word } from '@/data/types'
import { plainDots } from '@/lib/utils'

/** 뜻의 첫 낱말: 괄호 풀이와 쉼표 뒤를 뗀다. 「(총이나 활 등으로 쏜) 한 발」 → 「한 발」 */
function firstGloss(ko: string): string {
  const cut = (s: string) => plainDots(s).split(/[,;]/)[0].trim()
  return cut(ko.replace(/\([^)]*\)/g, ' ')) || cut(ko)
}

/**
 * 「다른 뜻」 카드의 앞면 단서 (12/23): 묻는 뜻과 품사가 같은 나머지 뜻들.
 * 앞면에 품사만 보이면 어느 뜻을 묻는지 알 수 없는 카드가 많았다 (Oxford 5000 의 다른 뜻 2,194개 중 1,522개.
 * address 의 「연설」을 물을 때 대표 뜻 「주소」도 명사다). 비어 있으면 품사만으로 뜻이 정해진다
 */
export function samePosGlosses(word: Pick<Word, 'pos' | 'ko' | 'moreSenses'>, sense: number): string[] {
  const all = [{ ko: word.ko, pos: word.pos }, ...(word.moreSenses ?? []).map((s) => ({ ko: s.ko, pos: s.pos ?? word.pos }))]
  const target = all[sense + 1]
  if (!target) return []
  const answer = firstGloss(target.ko)
  const out = all.filter((s, i) => i !== sense + 1 && s.pos === target.pos).map((s) => firstGloss(s.ko))
  // 직접 고친 뜻처럼 첫 낱말이 답과 같으면 뺀다 (「오늘」 말고 다른 뜻 = 「오늘」이 되니까)
  return [...new Set(out)].filter((g) => g && g !== answer)
}
