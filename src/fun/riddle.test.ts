import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, getKV, setKV } from '@/db/db'
import type { CardRow, Word } from '@/data/types'
import { word } from '@/srs/testkit'
import { startOfDayOffset } from '@/lib/utils'
import { BLANK, TRIES, cluesOf, cluesOpen, judge, knownLetters, loadRiddle, marks, partInDef, pickRiddle, riddleToday, riddleable, saveRiddle, step, type RiddleState } from './riddle'

const w = (lemma: string, o: Partial<Word> = {}): Word =>
  word({
    id: `${lemma}#v`,
    lemma,
    pos: 'v',
    status: 'learning',
    ko: '뜻',
    def: 'to stop having or doing something',
    examples: [{ en: `They [${lemma}ed] the plan.`, ko: '' }],
    collocations: [{ en: `[${lemma}] a plan`, ko: '' }],
    ...o,
  })
const card = (wordId: string, due: number, o: Partial<CardRow> = {}): CardRow => ({ id: `${wordId}|meaning`, wordId, skill: 'meaning', unlocked: 1, due, fsrs: { reps: 3 } as CardRow['fsrs'], ...o }) as CardRow
const NOW = new Date(2026, 11, 24, 14)
const far = startOfDayOffset(5, NOW)
const S = (guesses: string[] = [], end?: RiddleState['end']): RiddleState => ({ day: '2026-12-24', id: 'x', guesses, ...(end ? { end } : {}) })

describe('하루 한 단어: 단서', () => {
  it('단서 여섯 어디에도 답이 보이지 않는다 (첫 글자, 뜻 제외)', () => {
    const a = w('abandon', { examples: [{ en: 'We [abandoned] it, abandoning hope.' }] })
    const c = cluesOf(a, '동사')
    expect(c).toHaveLength(TRIES)
    expect(c[2].en).toBe(`We ${BLANK} it, ${BLANK} hope.`)
    expect(c[4].en).toBe(`${BLANK} a plan`)
    for (const x of [c[0], c[2], c[4]]) expect(x.en).not.toMatch(/abandon/i)
  })

  it('풀이에 답이나 같은 줄기가 있으면 내지 않는다', () => {
    expect(riddleable(w('abandon'))).toBe(true)
    expect(riddleable(w('dirt', { def: 'mud that makes something dirty' }))).toBe(false)
    expect(riddleable(w('pull', { def: 'an act of pulling something' }))).toBe(false)
    expect(riddleable(w('abandon', { def: undefined }))).toBe(false)
    expect(riddleable(w('ice cream'))).toBe(false)
    expect(riddleable(w('abandon', { userEdited: true }))).toBe(false)
  })
})

describe('하루 한 단어: 답의 한 토막이 나오는 풀이 (12/29)', () => {
  it('앞뒤 토막이나 앞 다섯 글자가 같은 말을 찾는다', () => {
    expect(partInDef(w('battlefield', { def: 'a place where a battle is taking place' }))).toBe(true)
    expect(partInDef(w('novelist', { def: 'a person who writes novels' }))).toBe(true)
    expect(partInDef(w('destruction', { def: 'the act of destroying something' }))).toBe(true)
    expect(partInDef(w('reliable', { def: 'able to be trusted to work well' }))).toBe(false)
    expect(partInDef(w('abandon'))).toBe(false)
  })

  it('새로 고를 때는 내지 않고, 이미 낸 오늘 문제는 그대로 둔다', async () => {
    const n = w('novelist', { def: 'a person who writes novels', examples: [{ en: 'She is a [novelist].', ko: '' }] })
    expect(pickRiddle([n], [card(n.id, far)], { day: '2026-12-24', avoid: new Set(), now: NOW })).toBeNull()
    await db.words.put(n)
    await setKV('riddle', { day: '2026-12-24', id: n.id, guesses: ['writer'] })
    expect((await loadRiddle(NOW))?.state.guesses).toEqual(['writer'])
  })
})

describe('하루 한 단어: 판정', () => {
  it('글자 표시는 답에 있는 수만큼만', () => {
    expect(marks('abandon', 'abandon').every((m) => m === 'hit')).toBe(true)
    expect(marks('aaab', 'abcd')).toEqual(['hit', 'none', 'none', 'near'])
    expect(marks('banana', 'ban')).toEqual(['hit', 'hit', 'hit', 'none', 'none', 'none'])
  })

  it('다른 꼴, 이미 쓴 말, 빈 답은 기회를 쓰지 않는 판정', () => {
    const a = w('abandon')
    expect(judge(' Abandon ', a, [])).toBe('right')
    expect(judge('abandoned', a, [])).toBe('form')
    expect(judge('adequately', w('adequate', { pos: 'adj' }), [])).toBe('form')
    expect(judge('adequacy', w('adequate', { pos: 'adj', family: ['adequacy'] }), [])).toBe('form')
    expect(judge('leave', a, ['leave'])).toBe('again')
    expect(judge('', a, [])).toBe('short')
    expect(judge('leave', a, [])).toBe('wrong')
  })

  it('틀릴 때마다 단서가 하나씩, 여섯 번이면 끝', () => {
    let s = S()
    expect(cluesOpen(s)).toBe(1)
    for (let i = 0; i < 5; i++) s = step(s, i % 2 ? '' : `word${i}`, false)
    expect([cluesOpen(s), s.end]).toEqual([6, undefined])
    expect(cluesOpen(step(s, 'abandon', true))).toBe(6)
    expect(step(s, 'abandon', true).end).toBe('solved')
    expect(step(s, '', false).end).toBe('missed')
    expect(cluesOpen(step(S(), 'abandon', true))).toBe(1)
  })

  it('자리까지 맞은 글자와 넷째 단서의 첫 글자를 칸에 채운다', () => {
    const a = w('abandon')
    expect(knownLetters(a, S(['oxandxx'])).join('')).toBe('and')
    expect(knownLetters(a, S(['', '', '']))[0]).toBe('a')
    expect(knownLetters(a, S([], 'missed')).join('')).toBe('abandon')
  })
})

describe('하루 한 단어: 고르기', () => {
  it('내일까지 복습할 단어, 피할 단어, 아직 안 배운 단어는 빼고, 같은 날엔 늘 같다', () => {
    const words = [w('abandon'), w('borrow'), w('collect'), w('deliver'), w('explain', { status: 'new' })]
    const cards = [card('abandon#v', startOfDayOffset(1, NOW)), card('borrow#v', far), card('collect#v', far), card('deliver#v', far), card('explain#v', far)]
    const pick = (day: string) => pickRiddle(words, cards, { day, avoid: new Set(['borrow#v']), now: NOW })!.id
    const days = Array.from({ length: 20 }, (_, i) => pick(`2026-12-${i + 1}`))
    expect([...new Set(days)].sort()).toEqual(['collect#v', 'deliver#v'])
    expect(pick('2026-12-1')).toBe(days[0])
    // 모두 내일 복습이면 그중에서라도
    expect(pickRiddle([words[0]], [cards[0]], { day: 'd', avoid: new Set(), now: NOW })!.id).toBe('abandon#v')
    expect(pickRiddle([words[0]], [card('abandon#v', NOW.getTime() - 1)], { day: 'd', avoid: new Set(), now: NOW })).toBeNull()
  })

  beforeEach(async () => {
    await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear()])
  })
  it('하던 것을 이어서 열고, 끝나면 기록에 남고, 카드와 답 기록은 건드리지 않는다', async () => {
    await db.words.bulkPut([w('collect'), w('deliver')])
    await db.cards.bulkPut([card('collect#v', far), card('deliver#v', far)])
    expect(await riddleToday(NOW)).toBe('new')
    const a = (await loadRiddle(NOW))!
    await saveRiddle(step(a.state, 'nothing', false))
    expect(await riddleToday(NOW)).toBe('open')
    const b = (await loadRiddle(NOW))!
    expect([b.word.id, b.state.guesses]).toEqual([a.word.id, ['nothing']])
    await saveRiddle(step(b.state, b.word.lemma, true))
    expect(await riddleToday(NOW)).toBe('solved')
    expect(await getKV('riddlePast', [])).toEqual([{ id: a.word.id, day: '2026-12-24', clues: 2, solved: true }])
    expect(await db.logs.count()).toBe(0)
    expect((await db.cards.get(`${a.word.id}|meaning`))!.due).toBe(far)
    // 다음 날은 다른 단어, 보스전 단어는 피한다
    const next = (await loadRiddle(new Date(2026, 11, 25, 9)))!
    expect(next.word.id).not.toBe(a.word.id)
    await setKV('riddle', null)
    await setKV('boss', { id: next.word.id, hp: 3, tries: 0 })
    expect(await loadRiddle(new Date(2026, 11, 25, 9))).toBeNull()
  })
})
