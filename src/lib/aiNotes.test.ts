import { describe, expect, it } from 'vitest'
import type { Word } from '@/data/types'
import type { WordMiss } from '@/srs/mistakes'
import { NOTES_FORMAT, buildNotesQuestion, cleanText, pickForNotes, readPackage, resolveNotes } from './aiNotes'

/* 「Claude 에게 받은 외우는 법」 (12/22): 고르기, 묻는 글, 받은 글 읽기 */

const word = (id: string, over: Partial<Word> = {}): Word =>
  ({ id, lemma: id.split('#')[0], pos: id.split('#')[1] ?? 'n', level: 'B2', ko: '뜻', examples: [], source: 'oxford', status: 'learning', priority: 0, addedAt: 0, ...over }) as Word

const miss = (w: Word, over: Partial<WordMiss> = {}, typed: string[] = []): WordMiss => ({
  word: w,
  rows: [{ word: w, skill: 'spelling', n: over.n ?? 3, last: over.last ?? 1000, typed, confusedWith: [], mixed: [], dayKeys: ['2026-12-20'] }],
  n: 3,
  days: 1,
  last: 1000,
  fixed: false,
  ...over,
})

describe('pickForNotes', () => {
  it('아직 안 고쳤고 3번 넘게 틀렸거나 이틀 넘게 틀린 단어만', () => {
    const gs = [
      miss(word('a#n'), { n: 3 }),
      miss(word('b#n'), { n: 2, days: 2 }),
      miss(word('c#n'), { n: 2, days: 1 }), // 아직 적음
      miss(word('d#n'), { n: 9, fixed: true }), // 고침
    ]
    expect(pickForNotes(gs).picked.map((g) => g.word.id).sort()).toEqual(['a#n', 'b#n'])
  })

  it('요령을 받은 뒤로 안 틀린 단어는 빼고, 또 틀린 단어는 요령 없는 단어 뒤에', () => {
    const noted = (at: number) => ({ aiNote: { at, tip: '옛 요령' } })
    const gs = [
      miss(word('old#n', noted(500)), { n: 8, days: 4, last: 1000 }), // 받은 뒤 또 틀림
      miss(word('done#n', noted(2000)), { n: 8, days: 4, last: 1000 }), // 받은 뒤로 안 틀림
      miss(word('new#n'), { n: 3, days: 1 }),
    ]
    const r = pickForNotes(gs)
    expect(r.picked.map((g) => g.word.id)).toEqual(['new#n', 'old#n'])
    expect(r.total).toBe(2)
  })

  it('한 번에 n 개까지, 남은 수는 total 로', () => {
    const gs = Array.from({ length: 20 }, (_, i) => miss(word(`w${i}#n`), { n: 3 + i }))
    const r = pickForNotes(gs, 15)
    expect(r.picked).toHaveLength(15)
    expect(r.total).toBe(20)
    expect(r.picked[0].word.id).toBe('w19#n') // 많이 틀린 순
  })
})

describe('buildNotesQuestion', () => {
  it('단어 id, 내 실수, 답 양식이 들어간다', () => {
    const w = word('committee#n', { ko: '위원회', hook: { type: 'part', ko: 'com + mit + tee' }, aiNote: { at: 1, tip: '엠 둘 티 둘 이 둘' } })
    const q = buildNotesQuestion([miss(w, { n: 5, days: 3 }, ['comittee', 'commitee', 'comittee'])])
    expect(q).toContain('id: committee#n')
    expect(q).toContain('내가 쓴 철자: comittee, commitee') // 같은 답은 한 번만
    expect(q).toContain('3일에 걸쳐')
    expect(q).toContain('앱에 이미 있는 요령: com + mit + tee')
    expect(q).toContain('전에 받은 요령')
    expect(q).toContain(`"duo":"${NOTES_FORMAT}"`)
    expect(q).not.toContain('·') // 화면 글 규칙: 가운뎃점 없음
  })
})

const ANSWER = {
  duo: NOTES_FORMAT,
  notes: [
    { id: 'committee#n', tip: 'com + mit + tee, m 둘 t 둘 e 둘', why: '겹글자를 하나로 써요', vs: [{ w: 'commission', diff: '수수료나 위임' }], ox: { o: 'a budget committee', x: 'a budget comittee' }, ex: { en: 'The committee met on Monday.', ko: '위원회는 월요일에 모였다.' } },
    { id: 'affect#v', tip: 'a 는 action, 동사' },
  ],
  habit: '겹글자를 자주 하나로 써요.',
}

describe('readPackage', () => {
  it('코드 상자만 복사한 글', () => {
    const p = readPackage(JSON.stringify(ANSWER))
    expect(p.error).toBeUndefined()
    expect(p.items.map((x) => x.key)).toEqual(['committee#n', 'affect#v'])
    expect(p.items[0].vs).toEqual([{ w: 'commission', diff: '수수료나 위임' }])
    expect(p.habit).toBe('겹글자를 자주 하나로 써요.')
  })

  it('답 전체를 복사한 글 (앞뒤 말, 코드 상자 표시)', () => {
    const text = `네, 정리했어요!\n\n\`\`\`json\n${JSON.stringify(ANSWER, null, 2)}\n\`\`\`\n\n더 필요하면 말해 주세요 {웃음}`
    expect(readPackage(text).items).toHaveLength(2)
  })

  it('코드 상자 표시 없이 말과 섞인 글, 둥근 따옴표, 끝 쉼표', () => {
    const body = '{“duo”:“notes-1”,“notes”:[{“id”:“affect#v”,“tip”:“a 는 action”,},],}'
    const p = readPackage(`아래를 붙여 넣으세요.\n${body}\n끝`)
    expect(p.error).toBeUndefined()
    expect(p.items[0]).toEqual({ key: 'affect#v', tip: 'a 는 action' })
  })

  it('notes 배열만 온 글도 읽는다', () => {
    expect(readPackage('[{"id":"affect#v","tip":"동사"}]').items).toHaveLength(1)
  })

  it('요령이 비었거나 단어 이름이 없는 줄은 까닭과 함께 버린다', () => {
    const p = readPackage(JSON.stringify({ notes: [{ id: 'a#n', tip: '  ' }, { tip: '이름 없음' }, { id: 'b#n', tip: '좋아요' }, 'x'] }))
    expect(p.items.map((x) => x.key)).toEqual(['b#n'])
    expect(p.dropped).toHaveLength(3)
  })

  it('양식이 아니면 까닭을 알린다', () => {
    expect(readPackage('committee 는 이렇게 외우세요').error).toMatch(/양식/)
    expect(readPackage('{"hello":1}').error).toMatch(/양식/)
    expect(readPackage('   ')).toEqual({ items: [], dropped: [] })
  })

  it('모르는 칸은 버리고, 반쪽짜리 ox 와 vs 는 뺀다', () => {
    const p = readPackage(JSON.stringify({ notes: [{ id: 'a#n', tip: 't', html: '<b>x</b>', ox: { o: 'only o' }, vs: [{ w: 'x' }, { w: 'y', diff: 'd' }, { w: 'z', diff: 'd' }, { w: 'q', diff: 'd' }] }] }))
    expect(p.items[0]).toEqual({ key: 'a#n', tip: 't', vs: [{ w: 'y', diff: 'd' }, { w: 'z', diff: 'd' }] })
  })
})

describe('cleanText', () => {
  it('마크다운 표시와 줄바꿈을 지우고 길면 자른다', () => {
    expect(cleanText('**sep**-a-`rate`\n가운데는 a', 100)).toBe('sep-a-rate 가운데는 a')
    expect(cleanText('가'.repeat(200), 50)).toHaveLength(50)
    expect(cleanText({ a: 1 }, 50)).toBe('')
  })
})

describe('resolveNotes', () => {
  const words = [word('committee#n'), word('affect#v', { status: 'new' }), word('account#n', { status: 'known' }), word('account#v', { status: 'learning' })]

  it('id 가 맞으면 그 단어, 없는 단어는 건너뛴다', () => {
    const r = resolveNotes(readPackage(JSON.stringify({ notes: [...ANSWER.notes, { id: 'nowhere#n', tip: 'x' }] })), words, 777)
    expect(r.notes.map((n) => n.word.id)).toEqual(['committee#n', 'affect#v'])
    expect(r.notes[0].note.at).toBe(777)
    expect(r.notes[0].note.tip).toContain('com + mit + tee')
    expect(r.skipped).toEqual([{ key: 'nowhere#n', why: '앱에 없는 단어예요' }])
  })

  it('id 대신 단어만 적혀 있으면 표제어로: 방금 물어본 단어 먼저, 그다음 배우는 중인 단어', () => {
    const pkg = readPackage('[{"id":"Account","tip":"회계"}]')
    expect(resolveNotes(pkg, words).notes[0].word.id).toBe('account#v')
    expect(resolveNotes(pkg, words, 1, new Set(['account#n'])).notes[0].word.id).toBe('account#n')
  })

  it('같은 단어가 두 번이면 뒤의 것', () => {
    const r = resolveNotes(readPackage('[{"id":"affect#v","tip":"첫째"},{"id":"affect#v","tip":"둘째"}]'), words)
    expect(r.notes).toHaveLength(1)
    expect(r.notes[0].note.tip).toBe('둘째')
  })
})
