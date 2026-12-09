import { describe, expect, it } from 'vitest'
import { classifySpelling, spellPatterns, type MistakeRow } from './mistakes'
import type { Word } from '@/data/types'

describe('오답노트: 철자 실수 나누기 (12/10)', () => {
  it.each([
    ['comittee', 'committee', 'double'],
    ['neccessary', 'necessary', 'double'],
    ['independance', 'independence', 'suffix'],
    ['responsable', 'responsible', 'suffix'],
    ['nee', 'knee', 'silent'],
    ['det', 'debt', 'silent'],
    ['rist', 'wrist', 'silent'],
    ['onest', 'honest', 'silent'],
    ['seperate', 'separate', 'vowel'],
    ['definate', 'definite', 'vowel'],
    ['recieve', 'receive', 'swap'],
    ['enviroment', 'environment', 'missing'],
    ['untill', 'until', 'double'],
    ['arguement', 'argument', 'extra'],
    ['beautful', 'beautiful', 'missing'],
    ['xyz', 'abandon', 'other'],
  ])('%s → %s = %s', (typed, answer, kind) => {
    expect(classifySpelling(typed, answer)).toBe(kind)
  })

  it('헷갈리는 짝 연습에서 고른 다른 단어는 「비슷한 단어」', () => {
    expect(classifySpelling('adopt', 'adapt', true)).toBe('confuse')
  })

  it('종류별로 묶고 많은 순, 뜻 오답은 빼기', () => {
    const w = (lemma: string) => ({ id: `${lemma}#n`, lemma }) as Word
    const row = (lemma: string, skill: MistakeRow['skill'], typed: string[], confusedWith: string[] = []): MistakeRow => ({ word: w(lemma), skill, n: typed.length || 1, last: 0, typed, confusedWith, mixed: [] })
    const ps = spellPatterns([
      row('committee', 'spelling', ['comittee', 'commitee']),
      row('separate', 'listening', ['seperate']),
      row('adapt', 'spelling', [], ['adopt']),
      row('abandon', 'meaning', ['xx']),
    ])
    expect(ps.map((p) => [p.kind, p.n])).toEqual([
      ['double', 2],
      ['vowel', 1],
      ['confuse', 1],
    ])
    expect(ps[0].examples[0]).toEqual({ typed: 'comittee', answer: 'committee' })
  })
})
