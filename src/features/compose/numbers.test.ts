import { describe, expect, it } from 'vitest'
import { appWordsForTest } from './testdata'
import { gradeWrite } from './grade'
import { makeItem } from './items'
import { matchNumbers, numberWords, spoken } from './numbers'
import { buildLexicon } from './tokens'

const lex = buildLexicon(appWordsForTest())
const g = (en: string, typed: string) => gradeWrite(makeItem({ key: 'k', wordId: 'decision#n', en, ko: '뜻' }, 5, lex, {}, () => 0.4)!, typed, lex, en)

describe('숫자를 글자로, 글자를 숫자로 (12/27)', () => {
  it('읽는 말', () => {
    expect(numberWords(25)).toEqual(['twenty-five'])
    expect(numberWords(200)).toEqual(['two hundred'])
    expect(numberWords(100)).toEqual(['one hundred', 'a hundred'])
    expect(numberWords(1250)).toContain('one thousand two hundred and fifty')
    expect(spoken('1995')).toContain('nineteen ninety-five')
    expect(spoken('1950s')).toContain('nineteen fifties')
    expect(spoken('25th')).toContain('twenty-fifth')
    expect(spoken('20th')).toContain('twentieth')
    expect(spoken('$30')).toEqual(['thirty dollars'])
    expect(spoken('50%')).toContain('fifty percent')
    expect(spoken('1.4')).toEqual(['one point four'])
    expect(spoken('seven')).toEqual([])
  })

  it('값이 같을 때만 바꾼다', () => {
    expect(matchNumbers('we saw 200 birds', 'we saw two hundred birds')).toBe('we saw two hundred birds')
    expect(matchNumbers('we saw 300 birds', 'we saw two hundred birds')).toBe('we saw 300 birds')
    expect(matchNumbers('it closed in nineteen ninety', 'it closed in 1990')).toBe('it closed in 1990')
  })

  it('듣고 쓰기에서 숫자로 써도 맞다', () => {
    const both: [string, string][] = [
      ['The [decision] helped two hundred people.', 'The decision helped 200 people'],
      ['The [decision] cost us twenty-five dollars.', 'The decision cost us $25.'],
      ['We saved fifty percent after the [decision].', 'we saved 50% after the decision'],
      ['The first [decision] was wrong.', 'The 1st decision was wrong'],
      ['The [decision] came in 1995.', 'the decision came in nineteen ninety-five'],
      ['It took 100 [decisions] to finish.', 'it took a hundred decisions to finish'],
      ['The [decision] was okay.', 'The decision was OK.'],
      ['We made the [decision] at 7 p.m. today.', 'We made the decision at 7 pm today'],
      ['The [decision] about the café was easy.', 'The decision about the cafe was easy'],
      ['The [decision] about the neighbourhood was easy.', 'the decision about the neighborhood was easy'],
      ["We made the [decision] at seven o'clock.", "We made the decision at 7 o'clock"],
    ]
    for (const [en, s] of both) expect([en, g(en, s).res]).toEqual([en, 'ok'])
    expect(g('The [decision] helped two hundred people.', 'The decision helped 300 people').res).not.toBe('ok')
  })

  it('줄임말의 따옴표를 빠뜨리면 맞게 치고 그것만 알려 준다', () => {
    const r = g("The [decision] isn't final.", 'the decision isnt final')
    expect(r.res).toBe('soft')
    expect(r.diffs).toEqual([{ gp: 'spell', sub: 'apos', hard: false, got: 'isnt', want: "isn't" }])
    expect(g("I'm sure they don't like the [decision].", 'im sure they dont like the decision').res).toBe('soft')
    // were, well 은 정답에 we're, we'll 이 있을 때만
    expect(g("We're happy with the [decision].", 'were happy with the decision').res).toBe('soft')
    expect(g('They were happy with the [decision].', 'they were happy with the decision').res).toBe('ok')
    // 다른 데가 틀렸으면 그대로 틀림이다
    expect(g("The [decision] isn't final.", 'the decision isnt here now').res).not.toBe('soft')
    expect(g("The [decision] isn't final.", "the decision isn't final").res).toBe('ok')
  })
})
