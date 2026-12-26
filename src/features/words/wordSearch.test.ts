import { describe, expect, it } from 'vitest'
import type { Word } from '@/data/types'
import { searchKey, searchRank } from './wordSearch'

const w = (lemma: string, pos: Word['pos'], ko: string, extra: Partial<Word> = {}) => ({ id: `${lemma}#${pos}`, lemma, pos, ko, examples: [], ...extra }) as unknown as Word
const rank = (x: Word, q: string) => searchRank(searchKey(x), q)
const find = (xs: Word[], q: string) =>
  xs
    .map((x) => [x.lemma, rank(x, q)] as const)
    .filter((x) => x[1] !== null)
    .sort((a, b) => a[1]! - b[1]! || a[0].localeCompare(b[0]))
    .map((x) => x[0])

describe('단어장 찾기', () => {
  it('모양이 바뀐 말로도 찾는다', () => {
    expect(rank(w('go', 'v', '가다', { irr: { kind: 'verb', forms: ['went', 'gone'] } } as Partial<Word>), 'went')).toBe(1)
    expect(rank(w('study', 'v', '공부하다'), 'studied')).toBe(1)
    expect(rank(w('color', 'n', '색', { forms: ['colour'] }), 'colour')).toBe(1)
    expect(rank(w('go', 'v', '가다'), 'xyz')).toBeNull()
  })

  it('단어 그대로가 먼저, 그다음 바뀐 모양, 그다음 앞 글자', () => {
    const xs = [w('leaves', 'n', '휴가'), w('leaf', 'n', '잎', { irr: { kind: 'plural', forms: ['leaves'] } } as Partial<Word>), w('leavesdrop', 'v', '-')]
    expect(find(xs, 'leaves')).toEqual(['leaves', 'leaf', 'leavesdrop'])
  })

  it('한글은 뜻이 꼭 맞는 단어가 먼저다', () => {
    const xs = [w('ape', 'n', '사과나무에 사는 것'), w('apology', 'n', '사과, 사죄'), w('apple', 'n', '사과'), w('admit', 'v', '인정하다', { moreSenses: [{ ko: '사과' }] } as Partial<Word>)]
    expect(find(xs, '사과')).toEqual(['apology', 'apple', 'admit', 'ape'])
  })

  it('뜻 가운데에 든 말도 찾는다', () => {
    expect(rank(w('tree', 'n', '큰 나무'), '나무')).toBe(6)
  })
})
