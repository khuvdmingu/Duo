import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Episode } from './episodes'
import { affixMarks, episodeNo, freshEpisodes, lookOf, queueAfter, rowText, shelfGroups, shortTitle, upNext } from './shelf'

const file = JSON.parse(readFileSync('public/radio/episodes.json', 'utf8')) as { categories: { key: string }[]; episodes: Episode[] }
const eps = file.episodes
const of = (c: string) => eps.filter((e) => e.category === c)
const mk = (o: Partial<Episode>): Episode => ({ id: 'x', category: 'words', lang: 'ko', title: '', summary: '', durationSec: 600, audio: 'x.ogg', words: [], priority: 1, createdAt: '2026-12-25', ...o })

describe('라디오 서가 묶음', () => {
  it('앱에 든 회차가 하나도 빠지거나 겹치지 않고 묶음에 들어간다', () => {
    for (const { key } of file.categories) {
      const ids = shelfGroups(of(key)).flatMap((g) => g.eps.map((e) => e.id))
      expect(ids.length, key).toBe(of(key).length)
      expect(new Set(ids).size, key).toBe(ids.length)
    }
  })
  it('단어는 번호 차례로 열 회씩, 번호 없는 것과 영어 진행은 뒤에 따로', () => {
    const g = shelfGroups(of('words'))
    expect(g.slice(0, 2).map((x) => x.label)).toEqual(['1~10회', '11~20회'])
    expect(g[0].eps.map(episodeNo)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(g.at(-1)!.key).toBe('en')
  })
  it('접사는 앞뒤로 나뉘고 모두 접사 글자가 있다', () => {
    for (const e of of('affix')) expect(affixMarks(e).length, e.id).toBeGreaterThan(0)
    const g = shelfGroups(of('affix'))
    expect(g.map((x) => x.key)).toEqual(['prefix', 'suffix'])
    expect(g[0].eps.every((e) => affixMarks(e)[0].endsWith('-'))).toBe(true)
    expect(g[1].eps.every((e) => affixMarks(e)[0].startsWith('-'))).toBe(true)
  })
  it('발음은 자음, 모음, 리듬으로', () => {
    const at = (id: string) => shelfGroups(of('pron')).find((g) => g.eps.some((e) => e.id === id))?.key
    expect([at('ep003-ko'), at('p-flap'), at('p-vowel'), at('p-rvowel'), at('ep004-ko'), at('p-weak')]).toEqual(['cons', 'cons', 'vowel', 'vowel', 'flow', 'flow'])
  })
  it('사진 묘사는 쓰기와 말하기로 갈린다', () => {
    const at = (id: string) => shelfGroups(of('test')).find((g) => g.eps.some((e) => e.id === id))?.key
    expect([at('t-wap'), at('t-sap'), at('t-lt'), at('t-rac')]).toEqual(['write', 'speak', 'hear', 'read'])
  })
})

describe('앞으로 들어올 회차', () => {
  it('접사 글자를 여러 꼴 제목에서 찾는다', () => {
    expect(affixMarks({ id: 'a-able', title: '접미사 -able, -ible - 철자와 뜻' })).toEqual(['-able', '-ible'])
    expect(affixMarks({ id: 'a-ex', title: '접두사 ex-, e-, ec- — 밖으로, 끝까지' })).toEqual(['ex-', 'e-', 'ec-'])
    expect(affixMarks({ id: 'a-dis', title: '부정 접두사 - 반대, 분리, 파괴' })).toEqual(['dis-'])
    expect(affixMarks({ id: 'a-ence', title: '명사형 접미사 - 상태, 존재, 능력' })).toEqual(['-ence'])
    expect(affixMarks({ id: 'ep002-ko', title: '접두사 con의 변형 원리와 핵심 의미' })).toEqual(['con-'])
    expect(affixMarks({ id: 'a-trans', title: '어휘 학습: 접두사 trans- 마스터하기' })).toEqual(['trans-'])
    expect(affixMarks({ id: 'a-er', title: '-er, -or 접미사의 어원과 단어 학습' })).toEqual(['-er', '-or'])
  })
  it('말하기와 쓰기 카테고리도 묶음과 짧은 이름이 있다', () => {
    const g = shelfGroups([mk({ id: 'wr-frame', category: 'speak' }), mk({ id: 'sp-routine', category: 'speak', priority: 2 })])
    expect(g.map((x) => x.label)).toEqual(['말하기', '쓰기'])
    expect(lookOf('speak').short).toBe('표현')
  })
  it('모르는 카테고리도 한 묶음으로 보인다', () => {
    expect(shelfGroups([mk({ category: 'story' })])).toHaveLength(1)
    expect(lookOf('story', '지문 이야기').short).toBe('지문')
  })
})

describe('줄에 보일 글', () => {
  it('단어 회차는 단어를, 접사 회차는 뜻을 앞세운다', () => {
    expect(rowText(eps.find((e) => e.id === 'w012')!)).toMatchObject({ main: 'swear, wealth, wise', en: true })
    // 제목 「B2 단어 10개 - facility, threat, bond」 와 같은 단어로 시작하고, 나머지는 빠짐없이
    const w1 = eps.find((e) => e.id === 'w001')!
    const t = rowText(w1)
    expect(t.main).toBe('facility, threat, bond')
    expect([...t.main.split(', '), ...t.sub.split(', ')].sort()).toEqual([...w1.words].sort())
    expect(rowText(eps.find((e) => e.id === 'a-re')!).main).toBe('다시, 뒤로, 그 너머')
    expect(rowText(eps.find((e) => e.id === 'ep002-ko')!).main).toBe('con의 변형 원리와 핵심 의미')
  })
  it('막대 제목은 접사 글자를 앞에 붙인다', () => {
    expect(shortTitle(eps.find((e) => e.id === 'a-re')!)).toEqual({ mark: 're-', text: '다시, 뒤로, 그 너머', en: false })
    expect(shortTitle(eps.find((e) => e.id === 'w012')!)).toMatchObject({ mark: '', text: 'swear, wealth, wise' })
  })
  it('다음 차례는 다 들은 회차를 빼고 영어 진행을 뒤로, 새 회차는 이레 안에 들어온 안 튼 것만', () => {
    const now = Date.parse('2026-12-25T12:00:00Z')
    const day = 86_400_000
    const a = mk({ id: 'a', priority: 1 })
    const b = mk({ id: 'b', priority: 2, lang: 'en' })
    const d = mk({ id: 'd', priority: 3 })
    const pos = { a: { pos: 0, dur: 600, heard: 600, at: 1, done: true } }
    expect(upNext([a, b, d], pos).map((e) => e.id)).toEqual(['d', 'b'])
    expect(freshEpisodes([a, b, d], pos, { a: now, b: now - 8 * day, d: now - day }, now).map((e) => e.id)).toEqual(['d'])
  })
})

describe('이어 틀 차례', () => {
  const done = { pos: 0, dur: 600, heard: 600, at: 1, done: true }
  it('단어는 다음 번호로, 다 들은 회차는 건너뛴다', () => {
    expect(queueAfter(eps, {}, 'w012')[0].id).toBe('w013')
    expect(queueAfter(eps, { w013: done }, 'w012')[0].id).toBe('w014')
  })
  it('카테고리 끝까지 가면 앞에 남은 것, 그것도 없으면 다른 카테고리로', () => {
    const words = shelfGroups(of('words')).flatMap((g) => g.eps).filter((e) => e.lang === 'ko')
    const last = words.at(-1)!
    expect(queueAfter(eps, {}, last.id)[0].id).toBe(words[0].id)
    const all = Object.fromEntries(words.map((e) => [e.id, done]))
    const q = queueAfter(eps, all, last.id)
    expect(q[0].category).not.toBe('words')
    // 영어 진행은 같은 카테고리에 있어도 맨 뒤
    expect(q.at(-1)!.id).toBe('ep001-en')
  })
  it('지금 회차는 들어가지 않고, 나머지는 한 번씩', () => {
    const q = queueAfter(eps, {}, 'a-re').map((e) => e.id)
    expect(q).not.toContain('a-re')
    expect(new Set(q).size).toBe(eps.length - 1)
    expect(q.length).toBe(eps.length - 1)
  })
})
