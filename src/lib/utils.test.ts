import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { TEXT_SIZES, cn } from './utils'

describe('cn', () => {
  it('글자 크기 단계와 색을 같이 줘도 둘 다 남는다. 크기끼리, 색끼리는 뒤의 것이 이긴다', () => {
    for (const t of TEXT_SIZES) {
      expect(cn(`text-${t} text-primary`)).toBe(`text-${t} text-primary`)
      expect(cn('text-muted-foreground', `text-${t}`)).toBe(`text-muted-foreground text-${t}`)
      expect(cn(`text-${t}`, 'text-xl')).toBe('text-xl')
    }
    expect(cn('text-cap text-primary', 'text-danger')).toBe('text-cap text-danger')
  })
  it('index.css 의 단계를 빠짐없이 안다', () => {
    const css = readFileSync(path.resolve(__dirname, '../index.css'), 'utf8')
    const own = [...css.matchAll(/^\s*--text-([a-z0-9]+):/gm)].map((m) => m[1])
    expect(own.length).toBeGreaterThan(5)
    expect(own.filter((x) => !TEXT_SIZES.includes(x))).toEqual([])
  })
})
