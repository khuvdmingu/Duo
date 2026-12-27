import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { db } from '@/db/db'
import { answerOf, buildMistakes, classifySpelling, spellAnswer, recentMistakes, spellPatterns, viewMistakes, type MissFilter, type MistakeRow } from './mistakes'
import type { LogRow, Word } from '@/data/types'
import { tipsFor } from './tips'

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
    const row = (lemma: string, skill: MistakeRow['skill'], typed: string[], confusedWith: string[] = []): MistakeRow => ({ word: w(lemma), skill, n: typed.length || 1, last: 0, typed, confusedWith, mixed: [], dayKeys: [] })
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

describe('오답노트: 단어로 묶기 · 고쳤어요 · 필터 (12/13)', () => {
  const D = 86_400_000
  const t0 = new Date(2026, 11, 1, 12).getTime()
  const w = (lemma: string) => ({ id: `${lemma}#n`, lemma, pos: 'n', ko: lemma }) as Word
  const words = [w('committee'), w('adapt'), w('abandon')]
  const getWords = async (ids: string[]) => words.filter((x) => ids.includes(x.id))
  const log = (lemma: string, skill: LogRow['skill'], day: number, correct: boolean, o: Partial<LogRow> = {}): LogRow =>
    ({ cardId: `${lemma}#n|${skill}`, wordId: `${lemma}#n`, skill, rating: correct ? 3 : 1, correct, ms: 1000, ...o, at: t0 + day * D + (o.at ?? 0) }) as LogRow
  const f0: MissFilter = { skill: 'all', min: 1, hideFixed: false, kind: null, sort: 'most' }

  it('틀린 날 수를 세고, 다음 날부터 힌트 없이 맞히면 고쳤어요 (같은 날 · 힌트로 맞힌 건 아님)', async () => {
    const rows = await buildMistakes(
      [
        log('committee', 'spelling', 0, false, { typed: 'comittee' }),
        log('committee', 'spelling', 2, false, { typed: 'commitee' }),
        log('committee', 'spelling', 2, true, { at: 60_000 }), // 같은 날 바로 다시 맞힘 → 아직
        log('committee', 'spelling', 3, true, { hint: true }), // 힌트 → 아직
        log('adapt', 'meaning', 0, false),
        log('adapt', 'meaning', 1, true), // 다음 날 맞힘 → 고침
      ],
      [],
      getWords,
    )
    const c = rows.find((r) => r.word.lemma === 'committee')!
    expect(c.n).toBe(2)
    expect(c.dayKeys.length).toBe(2)
    expect(c.fixedAt).toBeUndefined()
    expect(rows.find((r) => r.word.lemma === 'adapt')!.fixedAt).toBe(t0 + D)
  })

  it('뜻 글이 없는 「헷갈린 뜻」 기록(사실 잘 모르겠어요로 남은 옛 기록)은 건너뛴다 (12/20 오답노트 split 멈춤)', async () => {
    const rows = await buildMistakes(
      [],
      [
        { wordId: 'adapt#n', ko: undefined as unknown as string, at: t0, src: 'check' },
        { wordId: 'adapt#n', ko: '  ', at: t0 + 1, src: 'check' },
        { wordId: 'abandon#n', ko: '버리다', lemma: 'abandon', at: t0 + 2, src: 'check' },
      ],
      getWords,
    )
    expect(rows.find((r) => r.word.lemma === 'adapt')).toBeUndefined()
    const a = rows.find((r) => r.word.lemma === 'abandon')!
    expect(a.mixed).toEqual([{ ko: '버리다', lemma: 'abandon' }])
    expect(() => rows.flatMap((r) => r.mixed.map((m) => m.ko.split(/[;,]/)[0]))).not.toThrow()
  })

  it('단어마다 한 줄로 묶고 2번 이상 · 고친 단어 빼기 · 철자 유형 · 기술로 거른다', async () => {
    const rows = await buildMistakes(
      [
        log('committee', 'spelling', 0, false, { typed: 'comittee' }),
        log('committee', 'meaning', 1, false),
        log('adapt', 'spelling', 0, false, { typed: 'adopt', fmt: 'confuse' }),
        log('adapt', 'spelling', 0, false, { typed: 'adopt', fmt: 'confuse', at: 1000 }),
        log('adapt', 'spelling', 1, true),
        log('abandon', 'meaning', 0, false),
      ],
      [{ wordId: 'abandon#n', ko: '버리다', at: t0 + 2 * D, src: 'check' }],
      getWords,
    )
    const all = viewMistakes(rows, f0)
    expect(all.map((g) => [g.word.lemma, g.n])).toEqual([
      ['abandon', 2], // 횟수 · 날 수가 같으면 최근 것부터
      ['committee', 2],
      ['adapt', 2], // 하루에 두 번 = 1일
    ])
    expect(all[1].rows.map((r) => r.skill).sort()).toEqual(['meaning', 'spelling'])
    expect(viewMistakes(rows, { ...f0, hideFixed: true }).map((g) => g.word.lemma)).not.toContain('adapt')
    expect(viewMistakes(rows, { ...f0, kind: 'double' }).map((g) => g.word.lemma)).toEqual(['committee'])
    expect(viewMistakes(rows, { ...f0, kind: 'confuse' }).map((g) => g.word.lemma)).toEqual(['adapt'])
    // 기술로 거르면 그 기술 횟수만 센다 → committee 철자 1번은 「2번 이상」에서 빠진다
    expect(viewMistakes(rows, { ...f0, skill: 'spelling', min: 2 }).map((g) => g.word.lemma)).toEqual(['adapt'])
    expect(viewMistakes(rows, { ...f0, sort: 'recent' })[0].word.lemma).toBe('abandon')
    expect(viewMistakes(rows, { ...f0, sort: 'days' }).map((g) => [g.word.lemma, g.days]).at(-1)).toEqual(['adapt', 1])
  })
})

describe('오답노트 기간은 0시에 바뀐다 (12/25)', () => {
  it('「오늘」은 오늘 0시부터, 7일은 오늘까지 이레', async () => {
    const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m).getTime()
    const now = at(25, 9)
    const miss = (id: string, t: number) => ({ cardId: `${id}|meaning`, wordId: id, skill: 'meaning', at: t, rating: 1, correct: false, ms: 1000 }) as LogRow
    await db.words.bulkPut(['a#n', 'b#n', 'c#n', 'd#n'].map((id) => ({ id, lemma: id[0], pos: 'n', ko: id }) as Word))
    await db.logs.bulkAdd([miss('a#n', at(25, 0, 10)), miss('b#n', at(24, 22)), miss('c#n', at(19, 0, 10)), miss('d#n', at(18, 23, 50))])
    const ids = async (days: number) => (await recentMistakes(days, now)).map((r) => r.word.id).sort()
    expect(await ids(1)).toEqual(['a#n'])
    expect(await ids(7)).toEqual(['a#n', 'b#n', 'c#n'])
    expect(await ids(0)).toHaveLength(4)
  })
})

describe('빈칸이 바뀐 꼴이면 그 꼴과 견준다 (12/27)', () => {
  const prefer = { id: 'prefer#v', lemma: 'prefer', pos: 'v', posList: ['v'], ko: '선호하다', level: 'B1', examples: [{ en: 'I [prefer] tea.' }, { en: 'She [preferred] tea.' }], quiz: [{ en: 'He [preferred] to walk.' }] } as unknown as Word

  it('보여 준 예문에서 정답을 찾고, 옛 기록이면 가장 가까운 꼴로 본다', () => {
    expect(spellAnswer(prefer, 'prefered', 'e1')).toBe('preferred')
    expect(spellAnswer(prefer, 'prefer', 'q0')).toBe('preferred')
    expect(spellAnswer(prefer, 'prefur', 'e0')).toBe('prefer')
    expect(spellAnswer(prefer, 'prefered')).toBe('preferred')
    expect(spellAnswer(prefer, 'prefar')).toBe('prefer')
    // 없는 예문을 가리키는 기록
    expect(spellAnswer(prefer, 'prefar', 'e9')).toBe('prefer')
  })

  it('실수 종류, 예, 외우는 팁이 모두 preferred 를 말한다', async () => {
    const log = (typed: string, ex?: string, skill = 'spelling') => ({ cardId: `prefer#v|${skill}`, wordId: 'prefer#v', skill, at: 1, rating: 1, correct: false, ms: 1, typed, ex }) as LogRow
    const [r] = await buildMistakes([log('prefered', 'e1')], [], async () => [prefer])
    expect(r.answers).toEqual({ prefered: 'preferred' })
    expect(spellPatterns([r])).toEqual([{ kind: 'double', n: 1, examples: [{ typed: 'prefered', answer: 'preferred' }] }])
    expect(tipsFor(prefer, { skill: 'spelling', typed: r.typed, answers: r.answers })[0].text).toBe('겹치는 글자 rr: prefeRRed')
    // 꼴만 다르게 썼으면 철자가 아니라 꼴을 말한다
    const [f] = await buildMistakes([log('prefer', 'q0')], [], async () => [prefer])
    expect(tipsFor(prefer, { skill: 'spelling', typed: f.typed, answers: f.answers })[0].text).toBe('같은 단어의 다른 꼴이에요. 이 자리에는 preferred')
    // 실수 갈래에서도 철자 실수(여러 군데 다름)가 아니라 꼴로 센다 (12/27)
    expect(spellPatterns([f]).map((p) => [p.kind, p.n])).toEqual([['form', 1]])
    expect(viewMistakes([f], { skill: 'all', min: 1, hideFixed: false, kind: 'form', sort: 'most' })).toHaveLength(1)
    // 듣기 카드는 표제어를 들려준다
    const [h] = await buildMistakes([log('prefered', 'e1', 'listening')], [], async () => [prefer])
    expect(h.answers).toBeUndefined()
  })
})

describe('철자 실수 유형의 예', () => {
  it('같은 실수를 여러 번 해도 예는 한 번만, 횟수는 그대로 센다', () => {
    const row = (lemma: string, typed: string[]) => ({ skill: 'spelling', word: { lemma }, typed, confusedWith: [] }) as unknown as MistakeRow
    const [p] = spellPatterns([row('immediate', ['immediat', 'immediat']), row('ultimate', ['ultimat'])])
    expect(p.n).toBe(3)
    expect(p.examples.map((e) => e.typed)).toEqual(['immediat', 'ultimat'])
  })
})

describe('그때의 정답', () => {
  it('constructor 처럼 객체에 원래 있는 이름을 써도 표제어를 돌려준다 (12/27)', () => {
    const r = { word: { lemma: 'builder' }, answers: { bilders: 'builders' } } as unknown as MistakeRow
    expect(answerOf(r, 'bilders')).toBe('builders')
    expect(answerOf(r, 'constructor')).toBe('builder')
  })
})

describe('「고른 단어」 확인 (12/28)', () => {
  const w = { id: 'adapt#v', lemma: 'adapt' } as Word
  const at = new Date('2026-12-28T10:00:00').getTime()
  const log = (x: Partial<LogRow>) => ({ wordId: w.id, skill: 'meaning', correct: false, rating: 1, ms: 0, at, ...x }) as LogRow
  const mix = (x: number) => ({ wordId: w.id, ko: '채택하다', at: x, src: 'check' as const })
  it('한 번 틀리면 한 번으로 센다. 고른 뜻은 그대로 보인다', async () => {
    const [r] = await buildMistakes([log({ at: at + 20_000, fmt: 'check' })], [mix(at)], async () => [w])
    expect(r).toMatchObject({ n: 1, mixed: [{ ko: '채택하다' }] })
  })
  it('기록에 없는 확인(어휘량 재기)과 따로 틀린 카드는 각각 센다', async () => {
    const [r] = await buildMistakes([log({ at: at + 20_000, fmt: 'card' })], [mix(at)], async () => [w])
    expect(r.n).toBe(2)
  })
})
