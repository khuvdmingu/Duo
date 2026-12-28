import { db, wordsById } from '@/db/db'
import { recallAt, reviveCard, schedulerFor } from '@/srs/scheduler'
import type { Word } from '@/data/types'

/*
 * 「내 단어 한눈에」의 셈 (12/28): 배운 단어 하나가 칸 하나. 색은 지금(또는 며칠 뒤) 떠올릴 확률.
 * 확률은 단어 상세의 「떠올릴 확률 보기」, 도감과 같은 recallAt 이다
 */
const DAY = 86_400_000

export interface MapWord {
  word: Pick<Word, 'id' | 'lemma' | 'ko'>
  /** 오늘부터 days 일 뒤, 그동안 복습하지 않았을 때 떠올릴 확률 (0~1) */
  at: (days: number) => number
  /** 뜻 카드의 다음 복습 때 */
  due: number
}

/** 확률 다섯 단계. from 이상이면 그 단계 */
export const STEPS = [
  { from: 0.95, label: '95% 넘게', tone: 'bg-primary' },
  { from: 0.9, label: '90~95%', tone: 'bg-primary/75' },
  { from: 0.8, label: '80~90%', tone: 'bg-primary/50' },
  { from: 0.6, label: '60~80%', tone: 'bg-primary/25' },
  { from: 0, label: '60% 아래', tone: 'bg-muted' },
] as const
export const stepOf = (r: number) => STEPS.findIndex((s) => r >= s.from)

/** 한 번이라도 복습한 뜻 카드가 있는 단어. 뺀 단어는 빼고, 지금 또렷한 것부터 */
export async function loadWordMap(now = Date.now()): Promise<MapWord[]> {
  const cards = (await db.cards.where('skill').equals('meaning').toArray()).filter((c) => c.unlocked === 1 && c.fsrs.reps > 0)
  const words = await wordsById(cards.map((c) => c.wordId))
  const s = await schedulerFor('meaning')
  return cards
    .flatMap((c): MapWord[] => {
      const w = words.get(c.wordId)
      if (!w || w.status === 'suspended') return []
      const card = reviveCard(c.fsrs)
      return [{ word: { id: w.id, lemma: w.lemma, ko: w.ko }, at: (d) => recallAt(s, card, now + d * DAY), due: c.due }]
    })
    .map((x) => [x, x.at(0)] as const)
    .sort((a, b) => b[1] - a[1] || a[0].word.lemma.localeCompare(b[0].word.lemma))
    .map(([x]) => x)
}
