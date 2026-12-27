import { describe, expect, it } from 'vitest'
import { soundTwins } from '@/data/homophones'
import { hideAnswer, targetOf } from '@/data/load'

/* 12/28 밤 검토에서 재현한 것: 빈칸 문장에 보이는 정답, 소리와 뜻이 같은 짝 */
describe('hideAnswer', () => {
  const show = (en: string) => {
    const t = hideAnswer(targetOf(en, ''))
    return `${t.before}[${t.target}]${t.after}`
  }
  it('다른 자리에 있는 같은 낱말을 가린다', () => {
    expect(show('The [need] for clean water is greater than the need for new phones.')).toBe('The [need] for clean water is greater than the ____ for new phones.')
    expect(show('Monday, then [Monday] again.')).toBe('____, then [Monday] again.')
  })
  it('글자가 겹칠 뿐인 말과 관사 같은 말은 둔다', () => {
    expect(show('He [needed] what he needs.')).toBe('He [needed] what he needs.')
    expect(show('I put [the] cup on the table.')).toBe('I put [the] cup on the table.')
  })
})

it('license 와 licence 는 듣고 쓰기에서 서로 받아 준다', () => {
  expect(soundTwins('license')).toEqual(['licence'])
  expect(soundTwins('Tonne')).toEqual(['ton'])
  expect(soundTwins('wait')).toEqual([])
})
