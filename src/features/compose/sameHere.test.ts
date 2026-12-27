import { describe, expect, it } from 'vitest'
import { gradePick, gradeWrite } from './grade'
import { makeItem, ZERO } from './items'
import { appWordsForTest } from './testdata'
import { buildLexicon } from './tokens'

const seeded = (n = 7) => () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646

const lex = buildLexicon(appWordsForTest())
/** 정답 문장(목표 단어는 [ ])에 내가 쓴 문장을 견준다 */
const grade = (en: string, mine: string, ko = '뜻', heard = false) => {
  const item = makeItem({ key: 'k', wordId: 'k', en, ko }, 5, lex, {}, seeded())!
  return gradeWrite(item, mine, lex, en, heard)
}
const pass = (en: string, mine: string, ko?: string) => expect([mine, grade(en, mine, ko).res]).toEqual([mine, 'soft'])
const fail = (en: string, mine: string, ko?: string) => expect([mine, ['near', 'miss'].includes(grade(en, mine, ko).res)]).toEqual([mine, true])

describe('이 자리에서는 바꿔 써도 되는 말 (12/27)', () => {
  it('어디서나 바꿔 쓰는 말', () => {
    pass('Scientists study the [outer] layer of the atmosphere.', 'Researchers study the outer layer of the atmosphere.')
    pass('The physician spoke [slowly] to him.', 'The doctor spoke slowly to him.')
    pass('The protesters held a [banner] in the rain.', 'The demonstrators held a banner in the rain.')
  })
  it('쉬운 말로는 되고 거꾸로는 안 된다', () => {
    pass('She received a [letter] from him.', 'She got a letter from him.')
    fail('She got [angry] with him.', 'She received angry with him.')
    // was received 를 was got 으로 쓰지는 않는다
    fail('The letter was received by the [manager].', 'The letter was got by the manager.')
  })
  it('목표 단어 자리는 받지 않고, 듣고 쓰기에서는 들은 말만 된다', () => {
    fail('She dropped her [smartphone] in the lake.', 'She dropped her phone in the lake.')
    pass('She dropped her smartphone in the [lake].', 'She dropped her phone in the lake.')
    expect(grade('Scientists study the [outer] layer.', 'Researchers study the outer layer.', '뜻', true).res).not.toBe('soft')
  })
  it('둘레를 보고 정하는 말', () => {
    pass('They sold cookies to raise money for the [library].', 'They sold cookies to collect money for the library.')
    fail('She raised her [hand] quickly.', 'She collected her hand quickly.')
    pass('We want to see the [annual] parade.', 'We want to watch the annual parade.')
    fail('I saw a [strange] cat.', 'I watched a strange cat.')
    fail('He got an [upgrade] to business class.', 'He got an upgrade to business course.')
  })
  it('이름말 자리에 동사를 넣은 것은 틀린다', () => {
    fail('You need a permit to enter the [building].', 'You need a allow to enter the building.')
    fail('I await your reply with great [interest].', 'I await your respond with great interest.')
  })
  it('바꿔 쓴 말에 관사도 맞춰야 한다', () => {
    pass('It is a strange [symbol].', 'It is an unusual symbol.')
    fail('It is a strange [symbol].', 'It is a unusual symbol.')
  })
  it('한국어 뜻에 그 말이 있으면 this, our, one 도 된다', () => {
    pass('The report explains the [cause].'.replace('the [cause]', 'every [cause]'), 'This report explains every cause.', '이 보고서는 모든 원인을 설명한다.')
    fail('The report explains every [cause].', 'This report explains every cause.', '그 보고서는 모든 원인을 설명한다.')
    fail('The reports explain every [cause].', 'This reports explain every cause.', '이 보고서들은 모든 원인을 설명한다.')
    pass('One [listener] called the show.', 'A listener called the show.', '한 청취자가 방송에 전화했다.')
    fail('There is only one [bathroom].', 'There is only a bathroom.', '화장실이 하나뿐이다.')
    // 「우리」가 we 에서 온 말이면 our 가 아니다
    fail('We heard birds above the [waves].', 'We heard birds above our waves.', '우리는 파도 위에서 새소리를 들었다.')
  })
  it('요일, 전치사, 대명사', () => {
    pass('Most shops close on Sundays in this [town].', 'Most shops close on Sunday in this town.')
    pass('Most shops close on Sundays in this [town].', 'Most shops close Sundays in this town.')
    fail('We met on Sunday at the [station].', 'We met on Sundays at the station.')
    pass('He needs constant [care] after the operation.', 'He needs constant care following the operation.')
    fail('She cried after the [team] won.', 'She cried following the team won.')
    pass('The team thanked its [coach] warmly.', 'The team thanked their coach warmly.')
    fail('Staff must show their [badge] at the door.', 'Staff must show its badge at the door.')
  })
  it('-ly 말은 목적어 뒤에도 동사 앞에도 온다', () => {
    pass('The family [welcomed] her warmly.', 'The family warmly welcomed her.')
    fail('The family [welcomed] her warmly.', 'The family welcomed warmly her.')
  })
  it('관사를 빼거나 더한 것은 그대로 틀린 것으로 둔다', () => {
    fail('She bought a new [bike] yesterday.', 'She bought new bike yesterday.')
    fail('Dogs are [loyal] animals.', 'The dogs are loyal animals.')
  })

  it('직접 쓰면 맞다고 하는 말을 고르기의 틀린 보기로 내지 않는다', () => {
    const bad: string[] = []
    let n = 0
    appWordsForTest().forEach((w, wi) => {
      // 전부 보면 30초가 걸려 서른에 하나만 본다. 문제가 있던 made of 는 아래에서 따로 본다
      if (wi % 30) return
      for (const e of w.examples ?? []) {
        const [src, rng] = [{ key: 'k', wordId: w.id, en: e.en, ko: e.ko ?? '' }, seeded()]
        const [pick, write] = [makeItem(src, 4, lex, {}, rng), makeItem(src, 5, lex, {}, rng)]
        for (const s of pick?.slots ?? [])
          for (const o of (s.kind === 'pick' && s.options) || []) {
            if (o === s.answer || !gradePick(pick!, s, o).diff?.hard) continue
            n++
            const ws = pick!.ans.map((t) => t.t)
            ws.splice(s.at, s.len, ...(o === ZERO ? [] : [o]))
            if (/^(ok|soft)$/.test(gradeWrite(write!, ws.join(' '), lex, e.en).res)) bad.push(`${s.answer} > ${o}: ${ws.join(' ')}`)
          }
      }
    })
    expect(n).toBeGreaterThan(500)
    expect(bad).toEqual([])
    for (let k = 1; k < 30; k++)
      for (const s of makeItem({ key: 'k', wordId: 'k', en: 'The [window] is made of thick glass.', ko: '뜻' }, 4, lex, {}, seeded(k))?.slots ?? []) if (s.answer === 'of') expect(s.options).not.toContain('from')
  })
})
