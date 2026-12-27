import { describe, expect, it } from 'vitest'
import type { Word } from '@/data/types'
import { buildFormIndex } from '@/lib/wordForms'
import { knownAs } from './known'

const w = (lemma: string, pos: string, ko: string, extra: object = {}) => ({ id: `${lemma}#${pos}`, lemma, pos, posList: [pos], ko, examples: [], ...extra }) as unknown as Word
const words = [w('undergo', 'v', '겪다', { irr: { kind: 'verb', forms: ['underwent', 'undergone'] } }), w('leaf', 'n', '잎', { irr: { kind: 'plural', forms: ['leaves'] } }), w('account', 'n', '계좌'), w('account', 'v', '설명하다')]
const index = buildFormIndex(words)

describe('단어 넣기: 이미 있는 단어인지', () => {
  it('모양이 바뀐 말이면 원래 단어를 알려 준다', () => {
    expect(knownAs('undergoing', words, index)).toEqual({ from: words[0] })
    expect(knownAs(' Underwent ', words, index)).toEqual({ from: words[0] })
  })
  it('같은 단어는 품사마다 모두', () => {
    expect(knownAs('account', words, index)).toEqual({ same: [words[2], words[3]] })
  })
  it('그 말 자체가 단어로 있으면 원래 단어보다 먼저', () => {
    const xs = [...words, w('leaves', 'n', '휴가')]
    expect(knownAs('leaves', xs, buildFormIndex(xs))).toEqual({ same: [xs[4]] })
  })
  it('없는 단어와 한 글자는 조용히', () => {
    expect(knownAs('zebra', words, index)).toBeNull()
    expect(knownAs('a', words, index)).toBeNull()
  })
  it('한 글자라도 앱에 있는 단어면 알려 준다 (12/27)', () => {
    const xs = [...words, w('I', 'pron', '나')]
    expect(knownAs('I', xs, buildFormIndex(xs))).toEqual({ same: [xs[4]] })
  })
})
