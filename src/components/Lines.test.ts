import { describe, expect, it } from 'vitest'
import { lines, stick } from './Lines'

const J = '\u2060'

describe('줄바꿈 글', () => {
  it('닫는 괄호와 뒤 조사를 붙인다. 괄호로 끝나거나 뒤가 한글이 아니면 그대로', () => {
    expect(stick('「위젯」에서 (작게)를 골라요')).toBe(`「위젯」${J}에서 (작게)${J}를 골라요`)
    expect(stick('「위젯」, 「소식」.')).toBe('「위젯」, 「소식」.')
    expect(stick('그대로')).toBe('그대로')
    expect(stick('동사에 -s가 붙어요. -er/-or, well-known, a - b')).toBe(`동사에 -${J}s가 붙어요. -${J}er/-${J}or, well-known, a - b`)
  })
  it('문장이 하나면 글로, 여럿이면 나눠서 돌려준다', () => {
    expect(lines('「학습」을 눌러요.')).toBe(`「학습」${J}을 눌러요.`)
    expect(lines('떠올려요. 그다음 「확인」을 눌러요.')).toHaveLength(2)
  })
})
