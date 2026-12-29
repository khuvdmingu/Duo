import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { HOMOPHONES, hasHomophone, sameSound } from './homophones'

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
    expect([...lemmas].filter((l) => hasHomophone(l)).length).toBeGreaterThan(200)
  })

  it('wait 와 weight 는 걸리고 library 는 안 걸린다', () => {
    expect(hasHomophone('wait')).toBe(true)
    expect(hasHomophone('weight')).toBe(true)
    expect(hasHomophone('I')).toBe(true)
    expect(hasHomophone('library')).toBe(false)
  })

  it('품사에 따라 소리가 다르면 그 품사만 걸린다: desert(버리다)는 dessert 와 같고 desert(사막)는 다르다', () => {
    expect(hasHomophone('desert', 'desert#v')).toBe(true)
    expect(hasHomophone('desert', 'desert#n')).toBe(false)
    expect(sameSound('dessert', 'desert', 'desert#n')).toBe(false)
    expect(sameSound('dessert', 'desert', 'desert#v')).toBe(true)
    expect(hasHomophone('tear', 'tear#v')).toBe(false)
    expect(hasHomophone('tear', 'tear#n')).toBe(true)
  })
})
