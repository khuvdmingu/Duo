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

  it('두 단어가 앱 단어 자료에서 서로 헷갈리는 짝이고 둘 다 문제로 낼 수 있다 (그래야 보기에 짝이 같이 나온다)', () => {
    // 앱 단어 파일(src/data/oxford.generated.json)은 빌드가 만든다: pnpm test 가 먼저 만든다 (load.test.ts 와 같다).
    // 12/26 오후: 유명한 혼동 짝(CLASSIC_CONF)만이 아니라 철자가 비슷한 짝(build-words 가 계산)에도 그림을 붙여서, 목록이 아니라 만들어진 conf 로 본다
    type W = { id: string; lemma: string; conf?: string[]; quiz?: { en: string }[]; examples?: { en: string; s?: number }[] }
    const { words } = JSON.parse(readFileSync(path.join(root, 'src/data/oxford.generated.json'), 'utf8')) as { words: W[] }
    // conf 는 철자가 같은 단어 가운데 첫 단어에만 붙는다 (build-words 의 byLemmaId)
    const first = new Map<string, W>()
    for (const w of words) if (w.conf?.length && !first.has(w.lemma)) first.set(w.lemma, w)
    // ConfuseScreen 의 make 와 같은 조건: 퀴즈 전용 문장이나 대표 뜻 예문 가운데 빈칸 단어가 기본형 그대로인 문장이 있다
    const target = (en: string) => (en.match(/^(.*?)\[(.+?)\](.*)$/)?.[2] ?? '').toLowerCase()
    const makeable = (w: W) => [...(w.quiz ?? []), ...(w.examples ?? []).filter((e) => (e.s ?? 0) === 0)].some((e) => target(e.en) === w.lemma)
    for (const [a, b] of PAIR_ART) {
      const wa = first.get(a)
      const wb = first.get(b)
      expect(wa, a).toBeTruthy()
      expect(wb, b).toBeTruthy()
      expect(wa!.conf, `${a} → ${b}`).toContain(wb!.id)
      expect(wb!.conf, `${b} → ${a}`).toContain(wa!.id)
      expect(makeable(wa!), `${a} 문제`).toBe(true)
      expect(makeable(wb!), `${b} 문제`).toBe(true)
    }
  })

  it('한 단어는 한 짝에만 든다 (보기에 그림 있는 짝이 둘이면 어느 그림을 보일지 흐려진다)', () => {
    const all = PAIR_ART.flat()
    expect(new Set(all).size).toBe(all.length)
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
