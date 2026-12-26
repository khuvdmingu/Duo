import type { Word } from '@/data/types'
import { koParts } from '@/data/senses'
import { formsOf } from '@/lib/wordForms'

/** 단어장 찾기에서 한 단어가 갖는 찾을 거리. 단어 목록이 바뀔 때 한 번만 만든다 (글자를 칠 때마다 활용형을 새로 만들지 않게) */
export interface SearchKey {
  lemma: string
  forms: ReadonlySet<string>
  /** 대표 뜻, 그 밖의 뜻 (글자 그대로) */
  ko: string
  more: string[]
  /** 뜻 토막 (「사과, 사죄」 → 사과 / 사죄) */
  mainParts: ReadonlySet<string>
  moreParts: ReadonlySet<string>
}

export function searchKey(w: Word): SearchKey {
  const more = (w.moreSenses ?? []).map((s) => s.ko)
  return { lemma: w.lemma.toLowerCase(), forms: new Set(formsOf(w)), ko: w.ko, more, mainParts: new Set(koParts(w.ko)), moreParts: new Set(more.flatMap((k) => koParts(k))) }
}

/**
 * 찾는 말과 얼마나 맞나 (작을수록 먼저, null = 안 맞음). q 는 앞뒤 빈칸을 뗀 소문자.
 * 0 단어 그대로, 1 모양이 바뀐 말 (went → go, children → child, colour → color), 2 그 글자로 시작하는 단어,
 * 3 대표 뜻이 꼭 맞음, 4 다른 뜻이 꼭 맞음, 5 대표 뜻이 그 말로 시작, 6 어딘가에 들어 있음
 */
export function searchRank(k: SearchKey, q: string): number | null {
  if (k.lemma === q) return 0
  if (k.forms.has(q)) return 1
  if (k.lemma.startsWith(q)) return 2
  if (k.mainParts.has(q)) return 3
  if (k.moreParts.has(q)) return 4
  if (k.ko.startsWith(q)) return 5
  if (k.lemma.includes(q) || k.ko.includes(q) || k.more.some((m) => m.includes(q))) return 6
  return null
}
