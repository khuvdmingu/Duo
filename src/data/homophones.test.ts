import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { HOMOPHONES, hasHomophone } from './homophones'

const root = path.resolve(__dirname, '../..')

describe('소리가 같은 단어', () => {
  it('묶음마다 단어가 둘 이상이고, 한 단어는 한 묶음에만 있다', () => {
    for (const g of HOMOPHONES) expect(g.length, g.join(' ')).toBeGreaterThan(1)
    const all = HOMOPHONES.flat()
    expect(all.filter((w, i) => all.indexOf(w) !== i)).toEqual([])
  })

  it('앱의 단어 가운데 200개 넘게 걸린다 (앱에 없는 묶음은 직접 넣은 단어에 쓰인다)', () => {
    const { words } = JSON.parse(readFileSync(path.join(root, 'src/data/oxford.generated.json'), 'utf8')) as { words: { lemma: string }[] }
    const lemmas = new Set(words.map((w) => w.lemma.toLowerCase()))
    expect([...lemmas].filter(hasHomophone).length).toBeGreaterThan(200)
  })

  it('wait 와 weight 는 걸리고 library 는 안 걸린다', () => {
    expect(hasHomophone('wait')).toBe(true)
    expect(hasHomophone('weight')).toBe(true)
    expect(hasHomophone('I')).toBe(true)
    expect(hasHomophone('library')).toBe(false)
  })
})
