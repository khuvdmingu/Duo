import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { PAIR_ART, PAIR_ART_PER_ROUND, hasPairArt, pairArtFirst, pairArtFor, pairArtUrl } from './pairArt'

const root = path.resolve(__dirname, '../..')
const dir = path.join(root, 'public/img/pairs')

describe('헷갈리는 짝 그림', () => {
  it('짝마다 그림 두 장이 있고, 목록에 없는 그림은 없다', () => {
    const want = PAIR_ART.flatMap(([a, b]) => [`${a}-${b}-a.webp`, `${a}-${b}-b.webp`]).sort()
    for (const f of want) expect(existsSync(path.join(dir, f)), f).toBe(true)
    expect(readdirSync(dir).sort()).toEqual(want)
  })

  it('그림 주소는 앞 단어가 a, 뒤 단어가 b', () => {
    expect(pairArtUrl(['affect', 'effect'], 0)).toMatch(/img\/pairs\/affect-effect-a\.webp$/)
    expect(pairArtUrl(['affect', 'effect'], 1)).toMatch(/img\/pairs\/affect-effect-b\.webp$/)
  })

  it('두 단어가 단어장에 있고 유명한 혼동 짝 목록에 있다 (그래야 보기에 짝이 같이 나온다)', () => {
    const lemmas = new Set(
      readFileSync(path.join(root, 'data/lexicon/words.jsonl'), 'utf8')
        .split(/\r?\n/)
        .filter(Boolean)
        .map((l) => (JSON.parse(l) as { lemma: string }).lemma),
    )
    const classic = readFileSync(path.join(root, 'scripts/build-words.mjs'), 'utf8')
    for (const [a, b] of PAIR_ART) {
      expect(lemmas.has(a), a).toBe(true)
      expect(lemmas.has(b), b).toBe(true)
      expect(classic.includes(`['${a}', '${b}']`), `${a}/${b}`).toBe(true)
    }
  })

  it('문제 단어와 보기 가운데 짝이 있으면 그 짝을 그림 순서대로 돌려준다', () => {
    expect(pairArtFor('affect', ['effect', 'afford'])).toEqual(['affect', 'effect'])
    expect(pairArtFor('effect', ['affect'])).toEqual(['affect', 'effect'])
    expect(pairArtFor('affect', ['afford'])).toBeNull()
    expect(pairArtFor('banana', ['effect'])).toBeNull()
    expect(hasPairArt('principle')).toBe(true)
    expect(hasPairArt('banana')).toBe(false)
  })

  it('그림 있는 짝의 단어를 정한 수만큼만 앞으로 당기고, 한 짝에서는 하나만 당긴다', () => {
    const w = (lemma: string) => ({ lemma })
    const words = ['banana', 'affect', 'cherry', 'effect', 'adopt', 'accept', 'date'].map(w)
    expect(pairArtFirst(words, 2).map((x) => x.lemma)).toEqual(['affect', 'adopt', 'banana', 'cherry', 'effect', 'accept', 'date'])
    expect(pairArtFirst(words, 1).map((x) => x.lemma)).toEqual(['affect', 'banana', 'cherry', 'effect', 'adopt', 'accept', 'date'])
    expect(pairArtFirst(words, 0).map((x) => x.lemma)).toEqual(words.map((x) => x.lemma))
    expect(pairArtFirst(words)).toHaveLength(words.length)
    expect([1, 2]).toContain(PAIR_ART_PER_ROUND)
  })

  it('조건을 주면 맞는 단어만 당기고, 안 맞는 단어는 제자리에 둔다', () => {
    const w = (lemma: string) => ({ lemma })
    const words = ['banana', 'affect', 'cherry', 'effect', 'adopt', 'accept', 'date'].map(w)
    // affect 는 문제로 못 만든다고 치면 같은 짝의 effect 를 당긴다
    expect(pairArtFirst(words, 1, (x) => x.lemma !== 'affect').map((x) => x.lemma)).toEqual(['effect', 'banana', 'affect', 'cherry', 'adopt', 'accept', 'date'])
    expect(pairArtFirst(words, 2, (x) => x.lemma !== 'affect').map((x) => x.lemma)).toEqual(['effect', 'adopt', 'banana', 'affect', 'cherry', 'accept', 'date'])
    // 맞는 단어가 하나도 없으면 순서 그대로
    expect(pairArtFirst(words, 2, () => false).map((x) => x.lemma)).toEqual(words.map((x) => x.lemma))
  })
})
