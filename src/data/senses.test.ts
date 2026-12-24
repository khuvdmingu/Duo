import { describe, expect, it } from 'vitest'
import { word } from '@/srs/testkit'
import { senseKey } from '@/srs/pos'
import { addSenses, alignToApp, editSenses, matchSenses, movePosAsk, revertSenses, slotsOf } from './senses'
import type { Word } from './types'

/*
 * 뜻을 지우거나 순서를 바꾸면 그림·예문도 그 뜻을 따라간다 (12/24, Duet V1)
 */
const app: Partial<Word> = {
  pos: 'n',
  ko: '벌레',
  moreSenses: [{ ko: '오류, 버그' }, { ko: '도청기' }, { ko: '괴롭히다', pos: 'v' }],
  image: { src: 'bug.webp', kind: 'scene', cue: 2 },
  story: ['a.webp', 'b.webp'],
  quiz: [{ en: 'A [bug] bit me.', ko: '벌레가 물었다.' }],
  senseImg: { 1: 's1.webp', 2: 's2.webp' },
  examples: [
    { en: 'A green [bug].', ko: '초록 벌레.', s: 0 },
    { en: 'Fix the [bug].', ko: '버그를 고쳐.', s: 1 },
    { en: 'A hidden [bug].', ko: '숨긴 도청기.', s: 2 },
    { en: "Don't [bug] me.", ko: '괴롭히지 마.', s: 3 },
  ],
}
const bug = (p: Partial<Word> = {}) => word({ ...app, id: 'bug#n', lemma: 'bug', ...p } as Partial<Word> & { lemma: string })
const more = (...ko: string[]) => ko.map((k) => (k === '괴롭히다' ? { ko: k, pos: 'v' } : { ko: k }))
const exOf = (w: Pick<Word, 'examples'>) => w.examples.map((e) => `${e.s ?? 0} ${e.ko ?? e.en}`)

describe('editSenses — 단어장에서 뜻 고치기', () => {
  it('고치지 않으면 그림도 예문도 그대로', () => {
    const { word: w, to } = editSenses(bug(), app as Word, app)
    expect(to).toEqual([0, 1, 2, 3])
    expect(w.senseImg).toEqual(app.senseImg)
    expect(w.story).toEqual(app.story)
    expect(w.examples).toEqual(app.examples)
  })

  it('다른 뜻 하나를 지우면 뒤의 뜻이 그림·예문을 데리고 앞으로 온다', () => {
    const { word: w, to } = editSenses(bug(), { ko: '벌레', moreSenses: more('도청기', '괴롭히다') }, app)
    expect(to).toEqual([0, undefined, 1, 2])
    expect(w.senseImg).toEqual({ 1: 's2.webp' })
    expect(exOf(w)).toEqual(['0 초록 벌레.', '1 숨긴 도청기.', '2 괴롭히지 마.'])
  })

  it('다른 뜻끼리 순서를 바꾸면 그림도 바뀐다', () => {
    const { word: w } = editSenses(bug(), { ko: '벌레', moreSenses: more('도청기', '오류, 버그', '괴롭히다') }, app)
    expect(w.senseImg).toEqual({ 1: 's2.webp', 2: 's1.webp' })
    expect(exOf(w)).toEqual(['0 초록 벌레.', '2 버그를 고쳐.', '1 숨긴 도청기.', '3 괴롭히지 마.'])
  })

  it('대표 뜻을 바꾸면 그 뜻의 그림이 큰 그림이 되고, 옛 대표 뜻의 이야기와 퀴즈 문장은 빠진다', () => {
    const { word: w } = editSenses(bug(), { ko: '오류, 버그', moreSenses: more('벌레', '도청기', '괴롭히다') }, app)
    expect(w.image).toEqual({ src: 's1.webp', kind: 'scene' })
    expect('story' in w || 'quiz' in w).toBe(false)
    expect(w.senseImg).toEqual({ 1: 'bug.webp', 2: 's2.webp' })
    // 도로 바꾸면 처음과 같다
    const back = editSenses(w, app as Word, app).word
    expect(back).toMatchObject({ image: app.image, story: app.story, quiz: app.quiz, senseImg: app.senseImg })
    expect(exOf(back)).toEqual(exOf(app as Word))
  })

  it('뜻을 줄여 적거나 다른 말로 바꿔 적어도 같은 뜻으로 본다', () => {
    const cut = editSenses(bug(), { ko: '벌레', moreSenses: more('버그', '도청기') }, app).word
    expect(cut.senseImg).toEqual({ 1: 's1.webp', 2: 's2.webp' })
    const said = editSenses(bug(), { ko: '벌레', moreSenses: more('결함', '도청기', '괴롭히다') }, app).word
    expect(said.senseImg).toEqual({ 1: 's1.webp', 2: 's2.webp' })
    // 바꿔 적은 뜻을 그 뒤에 옮겨도, 자료를 다시 넣어도 그림이 따라온다
    const moved = editSenses(said, { ko: '벌레', moreSenses: more('도청기', '결함', '괴롭히다') }, app).word
    expect(moved.senseImg).toEqual({ 1: 's2.webp', 2: 's1.webp' })
    expect(alignToApp(moved, app).senseImg).toEqual(moved.senseImg)
  })

  it('새로 적은 뜻에는 남의 그림이 붙지 않는다', () => {
    const { word: w, to } = editSenses(bug(), { ko: '벌레', moreSenses: more('도청기', '열광하는 사람') }, app)
    expect(to[1]).toBeUndefined()
    expect(w.senseImg).toEqual({ 1: 's2.webp' })
  })

  it('두 뜻을 한 줄로 합치면 예문도 합쳐진다', () => {
    const { word: w, to } = editSenses(bug(), { ko: '벌레, 오류, 버그', moreSenses: undefined }, app)
    expect(to).toEqual([0, 0, undefined, undefined])
    expect(exOf(w)).toEqual(['0 초록 벌레.', '0 버그를 고쳐.'])
    expect(w.image).toEqual(app.image)
    expect('senseImg' in w).toBe(false)
  })

  it('지웠던 뜻을 다시 적으면 그림과 예문이 돌아온다', () => {
    const cut = editSenses(bug(), { ko: '벌레' }, app).word
    expect(cut.examples).toHaveLength(1)
    const again = editSenses(cut, { ko: '벌레', moreSenses: more('도청기') }, app).word
    expect(again.senseImg).toEqual({ 1: 's2.webp' })
    expect(exOf(again)).toEqual(['0 초록 벌레.', '1 숨긴 도청기.'])
  })

  it('뜻을 지워도 내가 넣은 문장은 남는다', () => {
    const w = bug({ examples: [{ en: 'My [bug].', user: true, s: 1 }, ...app.examples!] })
    expect(exOf(editSenses(w, { ko: '벌레' }, app).word)).toEqual(['0 My [bug].', '0 초록 벌레.'])
  })

  it('앱 자료에 없는 단어(직접 넣은 단어)도 예문 번호를 옮긴다', () => {
    const w = word({ lemma: 'zed', ko: '가', moreSenses: more('나', '다'), examples: [{ en: '[zed]', ko: '다 예문', s: 2 }] })
    expect(exOf(editSenses(w, { ko: '가', moreSenses: more('다') }).word)).toEqual(['1 다 예문'])
  })
})

describe('revertSenses — 원본으로 되돌리기', () => {
  it('뜻·예문·그림이 앱 자료 그대로 돌아오고, 바꿔 적은 뜻도 제 뜻을 찾는다', () => {
    const start = bug({ mnemonic: '내 메모' })
    const a = editSenses(start, { ko: '결함', moreSenses: more('도청기') }, app).word
    const b = editSenses(a, { ko: '도청기', moreSenses: more('결함') }, app).word
    const { word: w, to } = revertSenses(b, app as Word)
    expect(w).toEqual({ ...start, userEdited: false })
    expect(to).toEqual([2, 0])
  })
  it('앱 자료에 없는 그림은 남기지 않는다', () => {
    const bare = { ...app, image: undefined, story: undefined }
    const w = editSenses(bug(bare), { ko: '도청기', moreSenses: more('벌레') }, bare).word
    expect(w.image?.src).toBe('s2.webp')
    expect('image' in revertSenses(w, bare as Word).word).toBe(false)
  })
})

describe('alignToApp — 앱 자료를 다시 넣을 때', () => {
  const old = (p: Partial<Word>) => bug({ userEdited: true, ...p })

  it('예전 판에서 뜻을 지워 어긋난 단어를 바로잡는다', () => {
    const r = alignToApp(old({ moreSenses: more('도청기', '괴롭히다') }), app)
    expect(r.senseImg).toEqual({ 1: 's2.webp' })
    expect(exOf(r)).toEqual(['0 초록 벌레.', '1 숨긴 도청기.', '2 괴롭히지 마.'])
  })

  it('대표 뜻을 다른 말로 바꿔 적은 단어는 앱 그림을 그대로 쓴다', () => {
    const r = alignToApp(old({ ko: '작은 생물' }), app)
    expect(r).toMatchObject({ image: app.image, story: app.story, senseImg: app.senseImg })
    expect(exOf(r)).toEqual(exOf(app as Word))
    expect(r.senseFrom?.[0]).toBe('벌레')
  })

  it('첫 예문의 뜻 번호가 빠져 있던 단어도 되찾는다', () => {
    const r = alignToApp(old({ examples: [{ en: 'Fix the [bug].', ko: '버그를 고쳐.' }] }), app)
    expect(exOf(r)).toEqual(['1 버그를 고쳐.'])
  })

  it('두 번 넣어도 같다', () => {
    const w = old({ ko: '작은 생물', moreSenses: more('도청기') })
    const once = { ...w, ...alignToApp(w, app) }
    expect({ ...once, ...alignToApp(once, app) }).toEqual(once)
  })
})

describe('matchSenses · addSenses', () => {
  it('글자가 같으면 품사가 같은 쪽이 먼저', () => {
    const a = slotsOf({ pos: 'n', ko: '공격', moreSenses: [{ ko: '시도' }, { ko: '공격', pos: 'v' }] })
    const b = slotsOf({ pos: 'n', ko: '시도', moreSenses: [{ ko: '공격', pos: 'v' }, { ko: '공격' }] })
    expect(matchSenses(a, b).to).toEqual([2, 0, 1])
  })

  it('단어 넣기: 적은 뜻이 대표가 되고, 이미 있던 뜻이면 두 번 나오지 않는다', () => {
    const s = addSenses(bug(), { ko: '도청기' })
    expect([s.ko, ...s.moreSenses!.map((x) => x.ko)]).toEqual(['도청기', '오류, 버그', '괴롭히다', '벌레'])
    const w = editSenses(bug(), s, app).word
    expect(w.image?.src).toBe('s2.webp')
    expect(w.senseImg).toEqual({ 1: 's1.webp', 3: 'bug.webp' })
  })

  it('단어 넣기: 원래 대표 뜻과 겹치게 적으면 한 줄로 합친다', () => {
    expect(addSenses({ ko: '벌레' }, { ko: '벌레, 곤충' })).toEqual({ ko: '벌레, 곤충', moreSenses: undefined })
    expect(addSenses({ ko: '버리다, 떠나다' }, { ko: '버리다' })).toEqual({ ko: '버리다, 떠나다', moreSenses: undefined })
  })

  it('단어 넣기: 다른 뜻과 겹치게 적으면 그 뜻이 그림을 데리고 대표가 된다', () => {
    const s = addSenses(bug(), { ko: '버그' })
    expect([s.ko, ...s.moreSenses!.map((x) => x.ko)]).toEqual(['오류, 버그', '도청기', '괴롭히다', '벌레'])
    expect(editSenses(bug(), s, app).word.image?.src).toBe('s1.webp')
    expect(addSenses(bug(), { ko: '버그, 결함' }).ko).toBe('버그, 결함, 오류')
    // 품사가 다른 뜻과는 합치지 않는다
    expect(addSenses(bug(), { ko: '괴롭히다' }).moreSenses).toHaveLength(4 - 1)
  })
})

describe('movePosAsk — 뜻 글을 바꿔 적어도 「다른 품사 한 번 묻기」 기록이 이어진다 (12/24 QA)', () => {
  const charge = () =>
    word({ lemma: 'charge', ko: '요금', moreSenses: [{ ko: '청구하다, 충전하다', pos: 'v' }, { ko: '돌격', pos: 'n' }], posAsk: [{ k: senseKey('청구하다, 충전하다'), at: 10, ok: true }] })

  it('뜻 글을 줄여 적으면 열쇠가 새 글로 옮겨 간다 (다시 묻지 않고, 빈칸 예문도 그대로)', () => {
    const w = editSenses(charge(), { ko: '요금', moreSenses: [{ ko: '청구하다', pos: 'v' }, { ko: '돌격', pos: 'n' }] }).word
    expect(w.posAsk).toEqual([{ k: senseKey('청구하다'), at: 10, ok: true }])
  })
  it('순서만 바꾸거나 다른 뜻을 지우면 기록은 그대로다', () => {
    const w = editSenses(charge(), { ko: '요금', moreSenses: [{ ko: '청구하다, 충전하다', pos: 'v' }] }).word
    expect(w.posAsk).toEqual(charge().posAsk)
  })
  it('원본으로 되돌리면 처음 뜻 글의 열쇠로 돌아온다', () => {
    const app = { ko: '요금', moreSenses: [{ ko: '청구하다, 충전하다', pos: 'v' }, { ko: '돌격', pos: 'n' }], examples: [] }
    const edited = editSenses(charge(), { ko: '요금', moreSenses: [{ ko: '청구하다', pos: 'v' }, { ko: '돌격', pos: 'n' }] }).word
    expect(revertSenses(edited, app as unknown as Word).word.posAsk).toEqual(charge().posAsk)
  })
  it('두 뜻을 한 줄로 합치면 나중에 답한 기록 하나만 남는다', () => {
    const asked = [
      { k: senseKey('가'), at: 1, ok: false },
      { k: senseKey('나'), at: 2, ok: true },
    ]
    const before = { ko: '대표', moreSenses: [{ ko: '가' }, { ko: '나' }] }
    expect(movePosAsk(asked, before, { ko: '대표', moreSenses: [{ ko: '가, 나' }] }, [0, 1, 1])).toEqual([{ k: senseKey('가, 나'), at: 2, ok: true }])
  })
})
