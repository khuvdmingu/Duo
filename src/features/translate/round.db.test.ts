import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { db } from '@/db/db'
import type { CardRow, Word } from '@/data/types'
import { buildRound, glossOf } from './round'

const base = { pos: 'n', posList: ['n'], level: 'B1', status: 'learning', source: 'oxford', priority: 1 }
const address = {
  ...base,
  id: 'address#n',
  lemma: 'address',
  ko: '주소',
  moreSenses: [{ ko: '연설', pos: 'n' }],
  examples: [{ en: 'In her opening [address], the mayor welcomed the guests.', ko: '시장은 개회 연설에서 손님들을 환영했다.', s: 1 }],
} as unknown as Word

describe('해석 연습: 그 문장의 뜻을 먼저 (12/27)', () => {
  it('둘째 뜻의 예문이면 그 뜻이 앞에, 대표 뜻은 뒤에', async () => {
    await db.words.put(address)
    await db.cards.put({ id: 'address#n|meaning', wordId: 'address#n', skill: 'meaning', unlocked: 1, due: 0, fsrs: {} } as unknown as CardRow)
    const { qs, more } = await buildRound()
    expect(qs).toHaveLength(1)
    expect(glossOf(qs[0], qs[0].word, more)).toEqual({ ko: '연설', more: '주소' })
  })

  it('대표 뜻의 예문과 문장 속 다른 단어는 그대로', () => {
    const other = { ...address, id: 'guest#n', lemma: 'guest', ko: '손님' } as Word
    expect(glossOf({ word: address }, address, { 'address#n': '연설' })).toEqual({ ko: '주소', more: '연설' })
    expect(glossOf({ word: address, sense: '연설' }, other, {})).toEqual({ ko: '손님', more: undefined })
  })

  it('물결표만 다른 같은 뜻은 한 번만', () => {
    const between = { ...address, id: 'between#prep', lemma: 'between', ko: '사이에, 중간에' } as Word
    expect(glossOf({ word: between, sense: '~ 사이에' }, between, { 'between#prep': '~ 중간에' })).toEqual({ ko: '~ 사이에', more: '중간에' })
  })
})
