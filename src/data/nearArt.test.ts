import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { NEAR_ART, nearArtFor, nearArtUrl, nearPartner } from './nearArt'
import { eitherFits } from './sameMeaning'
import { koParts } from './senses'

const root = path.resolve(__dirname, '../..')
const dir = path.join(root, 'public/img/near')

describe('뜻이 가까운 짝 그림', () => {
  it('짝마다 그림 두 장이 있고, 목록에 없는 그림은 없다', () => {
    const want = NEAR_ART.flatMap(([, a, b]) => [`${a}-${b}-a.webp`, `${a}-${b}-b.webp`]).sort()
    for (const f of want) expect(existsSync(path.join(dir, f)), f).toBe(true)
    expect(readdirSync(dir).sort()).toEqual(want)
  })

  it('두 단어가 「비슷한 뜻」에서 서로의 보기로 나올 수 있다', () => {
    // ConfuseScreen buildMeaningRound 의 규칙과 같다: 같은 품사, 유의어가 아님, 둘 다 맞는 짝이 아님, 뜻 토막이 안 겹침, 해석 있는 기본형 문장
    type W = { id: string; lemma: string; pos: string[]; syn?: string[]; senses: { ko: string }[]; examples?: { en: string; ko?: string; s?: number }[] }
    const { words } = JSON.parse(readFileSync(path.join(root, 'src/data/oxford.generated.json'), 'utf8')) as { words: W[] }
    const asks = (w: W) => (w.examples ?? []).some((e) => (e.s ?? 0) === 0 && !!e.ko && (e.en.match(/\[(.+?)\]/)?.[1] ?? '').toLowerCase() === w.lemma)
    for (const [pos, a, b] of NEAR_ART) {
      const [wa, wb] = [a, b].map((l) => words.find((w) => w.lemma === l && w.pos[0] === pos))
      expect(wa, a).toBeTruthy()
      expect(wb, b).toBeTruthy()
      const name = `${a}, ${b}`
      expect(wa!.syn ?? [], name).not.toContain(b)
      expect(wb!.syn ?? [], name).not.toContain(a)
      expect(eitherFits(a, b), name).toBe(false)
      const mine = koParts(wa!.senses[0].ko)
      expect(koParts(wb!.senses[0].ko).some((k) => mine.includes(k)), name).toBe(false)
      expect(asks(wa!), `${a} 문장`).toBe(true)
      expect(asks(wb!), `${b} 문장`).toBe(true)
    }
  })

  it('한 단어는 품사마다 한 짝에만 든다', () => {
    const all = NEAR_ART.flatMap(([pos, a, b]) => [`${a}#${pos}`, `${b}#${pos}`])
    expect(new Set(all).size).toBe(all.length)
  })

  it('짝은 품사가 같을 때만 찾고, 그림은 늘 목록 순서대로다', () => {
    expect(nearPartner({ lemma: 'glance', pos: 'v' })).toBe('stare')
    expect(nearPartner({ lemma: 'stare', pos: 'v' })).toBe('glance')
    expect(nearPartner({ lemma: 'glance', pos: 'n' })).toBeUndefined()
    expect(nearArtFor({ lemma: 'stare', pos: 'v' }, ['stare', 'glance', 'blink'])).toEqual(['glance', 'stare'])
    expect(nearArtFor({ lemma: 'stare', pos: 'v' }, ['stare', 'blink'])).toBeNull()
    expect(nearArtUrl(['glance', 'stare'], 0)).toMatch(/img\/near\/glance-stare-a\.webp$/)
    expect(nearArtUrl(['glance', 'stare'], 1)).toMatch(/img\/near\/glance-stare-b\.webp$/)
  })
})
