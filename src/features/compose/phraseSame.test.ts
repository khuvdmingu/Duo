import { describe, expect, it } from 'vitest'
import { gradeWrite, normText } from './grade'
import { makeItem } from './items'
import { GROUPS, swapPhrases } from './phraseSame'
import { appWordsForTest } from './testdata'
import { buildLexicon } from './tokens'

const words = appWordsForTest()
const lex = buildLexicon(words)
const res = (en: string, mine: string, ko = '', heard = false) => {
  const rnd = () => 0.4
  return gradeWrite(makeItem({ key: 'k', wordId: 'k', en, ko }, 5, lex, {}, rnd)!, mine, lex, en, heard)
}
const ok = (en: string, mine: string) => expect([mine, res(en, mine).res]).toEqual([mine, 'soft'])
const no = (en: string, mine: string) => expect([mine, /^(near|miss)$/.test(res(en, mine).res)]).toEqual([mine, true])

describe('덩어리째 바꿔 써도 되는 말 (12/27)', () => {
  it('뜻이 같은 덩어리는 맞다고 하고 정답의 말을 알려 준다', () => {
    ok('Many children believe in [magic].', 'A lot of children believe in magic')
    ok('Many children believe in [magic].', 'Lots of children believe in magic')
    ok('He went out despite the heavy [rain].', 'He went out in spite of the heavy rain')
    ok('She left her [job] to care for her mother.', 'She left her job to look after her mother')
    ok('She left her [job] to care for her mother.', 'She left her job to take care of her mother')
    ok('The [committee] meets every Tuesday morning.', 'The committee meets on Tuesday mornings')
    ok('The [operator] must wear safety glasses.', 'The operator has to wear safety glasses')
    ok('The [bus] is almost never late.', 'The bus is rarely late')
    const g = res('Many children believe in [magic].', 'A lot of children believe in magic')
    expect(g.diffs.map((d) => [d.got, d.want, d.ri])).toContainEqual(['a lot of', 'many', 0])
  })

  it('that, please, 약 몇, -ly 의 자리는 어느 쪽이나 맞다', () => {
    ok('Doctors say regular exercise lowers the risk of [stroke].', 'Doctors say that regular exercise lowers the risk of stroke')
    ok('The [soup] is very hot, so be careful.', 'The soup is very hot, so please be careful')
    ok('Women make up about half of the [students].', 'Women make up around half of the students')
    ok('Good managers build [trust] by listening carefully to their teams.', 'Good managers build trust by carefully listening to their teams')
    ok('Police arrested a [militant] who planned to disrupt the talks.', 'The police arrested a militant who was planning to disrupt the talks')
    no('The [film] was extremely interesting.', 'The film was interesting extremely')
    no('Police arrested a [militant] who planned to disrupt the talks.', 'Police arrested a militant who were planning to disrupt the talks')
    no('We talked about the [trip].', 'We talked around the trip')
  })

  it('한 곳에 더하고 다른 곳에서 빠뜨린 관사는 어순이 아니라 관사로 말한다', () => {
    const en = 'Police arrested a [militant] who planned to disrupt the peace talks.'
    const g = res(en, 'The police arrested a militant who planned to disrupt peace talks')
    expect(g.diffs.map((d) => `${d.gp}.${d.sub} ${d.hard}`).sort()).toEqual(['art.drop true', 'art.police false'])
    expect(g.res).toBe('near')
    // 이름말째 옮긴 것은 어순이다
    expect(res('He gave the [book] to his sister after dinner.', 'He gave to his sister the book after dinner').diffs.some((d) => d.gp === 'order')).toBe(true)
  })

  it('수 일치나 때를 틀린 덩어리는 그대로 틀린 것이다', () => {
    no('The [operator] must wear safety glasses.', 'The operator have to wear safety glasses')
    no('We can ship this [parcel] today.', 'We is able to ship this parcel today')
    no('The [soldiers] returned to their home country.', 'The soldiers come back to their home country')
    no('The [soldiers] have returned to their home country.', 'The soldiers have came back to their home country')
  })

  it('뜻이 달라지는 자리에서는 바꾸지 않는다', () => {
    const same = (typed: string, want: string) => expect(swapPhrases(typed, want, []).swaps).toEqual([])
    same('how a lot of people came', 'how many people came')
    same('you do not have to go', 'you must not go')
    same('please come back your library books', 'please return your library books')
    same('i do not would like to go', 'i do not want to go')
    same('a unexpected put off at the airport', 'an unexpected delay at the airport')
    same('he works on sundays morning', 'he works every sunday morning')
  })

  it('목표 단어가 든 덩어리와 듣고 쓰기는 들은 그대로 써야 한다', () => {
    expect(swapPhrases('he went out in spite of the rain', 'he went out despite the rain', ['despite']).swaps).toEqual([])
    expect(res('Many children believe in [magic].', 'A lot of children believe in magic', '', true).res).not.toBe('soft')
  })

  it('정답을 그대로 쓰면 아무것도 바꾸지 않는다', () => {
    for (let i = 0; i < words.length; i += 6)
      for (const e of words[i].examples ?? []) {
        const s = normText(e.en.replace(/[[\]]/g, ''))
        expect(swapPhrases(s, s, []).swaps).toEqual([])
      }
    for (const g of GROUPS) expect(new Set(g.xs).size).toBe(g.xs.length)
  })
})
