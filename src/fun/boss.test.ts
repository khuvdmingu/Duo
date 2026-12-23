import { describe, expect, it } from 'vitest'
import type { CardRow, Word } from '@/data/types'
import type { WordMiss } from '@/srs/mistakes'
import { BOSS_HP, bossItem, bossSkill, pickBoss, strike, type BossState } from './boss'
import { BOSS_H, BOSS_W, bossCells } from './bossArt'

const word = (id: string, o: Partial<Word> = {}) => ({ id, lemma: id, ko: '뜻', status: 'learning', examples: [], ...o }) as unknown as Word
const miss = (id: string, o: Partial<WordMiss> = {}): WordMiss => ({ word: word(id), rows: [], n: 4, days: 3, last: 1, fixed: false, ...o })
const TODAY = new Date(2026, 11, 23, 9)

describe('보스전', () => {
  it('여러 날 자꾸 틀린, 아직 못 고친 단어만 보스가 된다', () => {
    expect(pickBoss([miss('a', { n: 2 }), miss('b', { days: 1 }), miss('c', { fixed: true }), miss('d', { word: word('d', { status: 'known' }) })], {}, [], TODAY)).toBeNull()
    expect(pickBoss([miss('a', { days: 2 }), miss('b', { days: 4 })], {}, [], TODAY)?.word.id).toBe('b')
  })

  it('확신하고 틀린 단어가 먼저, 잡은 지 한 달 안 된 단어는 쉰다', () => {
    const xs = [miss('a', { days: 2 }), miss('b', { days: 5 })]
    expect(pickBoss(xs, { a: 1 }, [], TODAY)?.word.id).toBe('a')
    expect(pickBoss(xs, { a: 1 }, [{ id: 'a', lemma: 'a', day: '2026-12-10', tries: 3 }], TODAY)?.word.id).toBe('b')
    expect(pickBoss(xs, { a: 1 }, [{ id: 'a', lemma: 'a', day: '2026-11-01', tries: 3 }], TODAY)?.word.id).toBe('a')
  })

  it('하루에 한 칸만 깎이고, 서로 다른 사흘을 맞혀야 쓰러진다. 틀려도 체력은 그대로', () => {
    let s: BossState = { id: 'a', hp: BOSS_HP, tries: 0 }
    s = strike(s, true, '2026-12-20').next
    expect(strike(s, true, '2026-12-20')).toEqual({ next: s, won: false })
    s = strike(s, false, '2026-12-21').next
    expect(s).toMatchObject({ hp: 2, tries: 2 })
    s = strike(s, true, '2026-12-22').next
    expect(strike(s, true, '2026-12-23')).toMatchObject({ next: { hp: 0, tries: 4 }, won: true })
  })

  it('묻는 방식: 뜻 → 쓰기 → 듣기. 카드만 고르면 늘 뜻, 소리를 끄면 듣기 대신 쓰기', () => {
    const o = { quiz: 'auto' as const, silent: false, sentence: true }
    expect([3, 2, 1].map((hp) => bossSkill(hp, o))).toEqual(['meaning', 'spelling', 'listening'])
    expect([3, 2, 1].map((hp) => bossSkill(hp, { ...o, quiz: 'card' }))).toEqual(['meaning', 'meaning', 'meaning'])
    expect(bossSkill(1, { ...o, silent: true })).toBe('spelling')
    expect(bossSkill(2, { ...o, sentence: false })).toBe('meaning')
  })

  it('따로 내는 문제는 채점하지 않고, 붙을 때마다 다른 예문 차례다', () => {
    const base = { id: 'a|meaning', wordId: 'a', skill: 'meaning', fsrs: { reps: 5, lapses: 0 } } as unknown as CardRow
    const at = (tries: number) => bossItem(word('a'), base, { id: 'a', hp: 2, tries }, 'spelling')
    const [x, y] = [at(1), at(2)]
    if (x.kind !== 'review' || y.kind !== 'review') throw new Error()
    expect(x.practice).toBe(true)
    expect(x.card.id).not.toBe(base.id)
    expect(x.card.fsrs.reps).not.toBe(y.card.fsrs.reps)
    expect(base.fsrs.reps).toBe(5)
  })

  it('그림: 칸 안에 그려지고, 체력마다 모습이 다르다', () => {
    const all = [bossCells(3), bossCells(2), bossCells(1), bossCells(2, 'hit'), bossCells(0, 'down')]
    for (const g of all) {
      expect(g.length === BOSS_H && g.every((r) => r.length === BOSS_W)).toBe(true)
      expect(g.flat().filter(Boolean).length).toBeGreaterThan(200)
    }
    expect(new Set(all.map((g) => JSON.stringify(g))).size).toBe(all.length)
  })
})
