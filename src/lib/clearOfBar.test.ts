import { describe, expect, it } from 'vitest'
import { liftBy } from './clearOfBar'

describe('보기 줄이 문장을 가릴 때 올리는 만큼', () => {
  it('가리지 않으면 움직이지 않는다', () => expect(liftBy({ top: 300, bottom: 380 }, 420, 60)).toBe(0))
  it('가린 만큼에 여백 12px 를 더해 올린다', () => expect(liftBy({ top: 300, bottom: 470 }, 420, 60)).toBe(62))
  it('문장이 아주 길면 첫 줄이 제목 줄 밑으로 들어가기 전까지만 올린다', () => expect(liftBy({ top: 120, bottom: 700 }, 420, 60)).toBe(52))
  it('이미 제목 줄에 닿아 있으면 더 올리지 않는다', () => expect(liftBy({ top: 60, bottom: 700 }, 420, 60)).toBe(0))
})
