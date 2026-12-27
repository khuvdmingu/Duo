import type { Word } from '@/data/types'
import type { FormEntry } from '@/lib/wordForms'

/** 넣으려는 말이 이미 있는 단어인지 (same), 있는 단어의 모양이 바뀐 말인지 (from) */
export type Known = { same: Word[] } | { from: Word }

/**
 * 단어 넣기에서 치는 동안 알려 줄 것 (12/27). 지문에서 만난 undergoing 을 그대로 넣으면 undergo 가 있어도 새 단어가 따로 생겼다.
 * leaves 처럼 다른 단어의 모양과 겹쳐도 그 말 자체가 단어로 있으면 same 이 먼저다. 알려만 주고 막지는 않는다.
 */
export function knownAs(typed: string, words: readonly Word[], index: ReadonlyMap<string, FormEntry[]>): Known | null {
  const t = typed.trim().toLowerCase()
  if (!t) return null
  const same = words.filter((w) => w.lemma.toLowerCase() === t)
  if (same.length) return { same }
  if (t.length < 2) return null
  const e = index.get(t)?.[0]
  const from = e && words.find((w) => w.id === e.id)
  return from ? { from } : null
}
