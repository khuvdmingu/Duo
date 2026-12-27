import { describe, expect, it } from 'vitest'
import { judge } from '@/fun/riddle'
import { word } from '@/srs/testkit'
import { gradeWrite } from './grade'
import { makeItem } from './items'
import { recordPractice } from './practice'
import { replayGp } from './round'
import { freshState } from './skill'
import { appWordsForTest } from './testdata'
import { buildLexicon } from './tokens'

/* 12/28 밤 검토에서 재현한 것 */
const lex = buildLexicon(appWordsForTest())
const res = (en: string, typed: string) => gradeWrite(makeItem({ key: 'k', wordId: 'x#n', en, ko: '뜻' }, 5, lex, {}, () => 0.42)!, typed, lex, en).res

describe('받아 주는 어순', () => {
  it.each([
    ['The box is heavier than my [bag].', 'than my bag the box is heavier'],
    ['The box was full of old [books].', 'of old books the box was full'],
    ['The driver stopped when a cyclist suddenly crossed the [road].', 'suddenly crossed the road the driver stopped when a cyclist'],
    ['She is as tall as a [door].', 'as a door she is as tall'],
    ['He [slept] for about two hours.', 'about two hours he slept for'],
    ['The [deadline] for the assignment is next Friday.', 'for the assignment is next friday the deadline'],
    ['The [hunt] for a cure for the disease has lasted decades.', 'for the disease has lasted decades the hunt for a cure'],
    ['The museum is [open] from Monday morning to Friday afternoon.', 'to friday afternoon the museum is open from monday morning'],
    ['Press a clean [cloth] on the wound to stop it from starting to bleed.', 'from starting to bleed press a clean cloth on the wound to stop it'],
    ['Many [people] from Asia travel to Europe.', 'from asia travel to europe many people'],
    ['It is [far] from easy to learn.', 'from easy to learn it is far'],
    ['We work from Monday to [Friday].', 'to friday we work from monday'],
    ['It rains [heavily] now and then.', 'then it rains heavily now and'],
  ])('말이 안 되는 앞으로 옮기기는 받지 않는다: %s', (en, typed) => expect(res(en, typed)).not.toBe('ok'))
  it.each([
    ['We met our teacher at the [station].', 'at the station we met our teacher'],
    ['She visits her parents every [week].', 'every week she visits her parents'],
    ['They finished the work [yesterday].', 'yesterday they finished the work'],
    ['He lived in Paris as a [child].', 'as a child he lived in paris'],
    ['She has worked here for ten [years].', 'for ten years she has worked here'],
    ['People from neighbouring towns come to the [market] every Sunday.', 'to the market every sunday people from neighbouring towns come'],
    ['The museum is [open] from Monday morning to Friday afternoon.', 'from monday morning to friday afternoon the museum is open'],
    ['The [store] is open from 9 am to 6 pm.', 'from 9 am to 6 pm the store is open'],
    ['The story is told in a simple [linear] order from beginning to end.', 'from beginning to end the story is told in a simple linear order'],
    ['Social [norms] differ from one culture to another.', 'from one culture to another social norms differ'],
    ['Many [people] from Asia travel to Europe.', 'to europe many people from asia travel'],
    ['He lived alone for a long [time].', 'for a long time he lived alone'],
    ['I saw [snow] for the first time.', 'for the first time i saw snow'],
    ['He played outside for a [while].', 'for a while he played outside'],
    ['She visits [us] from time to time.', 'from time to time she visits us'],
    ['We work from Monday to [Friday].', 'from monday to friday we work'],
    ['She studied [law] for more than ten years.', 'for more than ten years she studied law'],
    ['He [slept] for about two hours.', 'for about two hours he slept'],
    ['We met [her] yesterday at the station.', 'yesterday at the station we met her'],
    ['He [called] later in the evening.', 'later in the evening he called'],
    ['He tried [again] once more.', 'once more he tried again'],
    ['It rains [heavily] now and then.', 'now and then it rains heavily'],
    ['She [cried] once in a while.', 'once in a while she cried'],
  ])('말이 되는 것은 그대로 받는다: %s', (en, typed) => expect(res(en, typed)).toBe('ok'))
})

it("Let's 를 Let us 로 풀어 써도 맞다", () => {
  expect(res("Let's plan a [trip] to Busan.", 'Let us plan a trip to Busan')).toBe('ok')
  expect(res("Let's plan a [trip] to Busan.", "let's plan a trip to busan")).toBe('ok')
})

it('듣고 쓰기: 다른 길이로 고른 판은 지금 길이를 움직이지 않는다', () => {
  let s = freshState()
  const go = (band: number, r: 'ok' | 'miss') => (s = recordPractice(s, { key: `${band}`, stake: [], band }, 'dict', { res: r, diffs: [], ms: 5000 }, 1, '2026-12-28'))
  go(0, 'ok')
  const band = s.px!.dict!.band
  for (let i = 0; i < 6; i++) go(band + 1, 'miss')
  for (let i = 0; i < 6; i++) go(band + 1, 'ok')
  go(band, 'ok')
  expect(s.px!.dict!.band).toBe(band)
})

it('하루 한 단어: 앞글자만 같은 딴 단어는 「다른 모양」이 아니다', () => {
  const j = (t: string, lemma: string) => judge(t, word({ lemma, pos: 'v' }), [])
  for (const [t, l] of [['comedy', 'come'], ['country', 'count'], ['campus', 'camp'], ['castle', 'cast'], ['coincide', 'coin']]) expect(j(t, l), t).toBe('wrong')
  for (const [t, l] of [['darkness', 'dark'], ['adequately', 'adequate'], ['helpful', 'help']]) expect(j(t, l), t).toBe('form')
})

it('자정을 넘긴 「한 번 더」는 약점을 다시 셀 때 빼고, 표시가 없던 옛 줄은 예전 규칙대로다', () => {
  const base = { key: 'a', lv: 2 as const, ms: 1000, stake: ['order' as const] }
  const miss = { ...base, at: 1, d: '2026-12-27', res: 'miss' as const, diffs: [['order', 'x'] as [never, string]] }
  const once = replayGp([miss] as never)
  expect(replayGp([miss, { ...base, at: 2, d: '2026-12-28', res: 'ok', retry: true, again: true }] as never)).toEqual(once)
  expect(replayGp([miss, { ...base, at: 2, d: '2026-12-27', res: 'ok', retry: true }] as never)).toEqual(once)
})
