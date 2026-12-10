import { describe, expect, it } from 'vitest'
import { misspellings, pickMisspellings, spellingVariants } from './misspell'

/* 철자 고르기의 틀린 보기 (12/10 Q4): 맞는 영국식·미국식 철자가 「틀린 보기」로 나오면 안 된다 */
describe('misspellings — 영·미 철자', () => {
  const pairs: [string, string][] = [
    ['colour', 'color'],
    ['favourite', 'favorite'],
    ['behaviour', 'behavior'],
    ['centre', 'center'],
    ['theatre', 'theater'],
    ['defence', 'defense'],
    ['traveller', 'traveler'],
    ['cancelled', 'canceled'],
    ['grey', 'gray'],
    ['catalogue', 'catalog'],
    ['organise', 'organize'],
    ['analyse', 'analyze'],
    ['judgement', 'judgment'],
    ['jewellery', 'jewelry'],
  ]
  it.each(pairs)('%s 의 틀린 보기에 %s 가 없다', (uk, us) => {
    expect(spellingVariants(uk).has(us)).toBe(true)
    expect(misspellings(uk).flat()).not.toContain(us)
    for (let i = 0; i < 20; i++) expect(pickMisspellings(uk, 3)).not.toContain(us)
  })
  it('미국식 표제어도 영국식을 틀린 보기로 안 낸다', () => {
    expect(misspellings('color').flat()).not.toContain('colour')
    expect(misspellings('center').flat()).not.toContain('centre')
  })
  it('흔한 틀린 철자는 그대로 낸다', () => {
    expect(misspellings('necessary').flat()).toContain('necesary')
    expect(misspellings('careful').flat()).toContain('carefull')
    expect(misspellings('independent').flat()).toContain('independant')
  })
})
