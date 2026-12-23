import { describe, expect, it } from 'vitest'
import { wordDiff } from './wordDiff'

const missed = (t: string, h: string) => wordDiff(t, h).words.filter((w) => !w.ok).map((w) => w.text)

describe('말한 문장 낱말로 맞대 보기', () => {
  it('똑같이 말하면 다 맞다 (대소문자, 문장부호는 안 본다)', () => {
    const d = wordDiff('The woman is wearing a straw hat.', 'the woman is wearing a straw hat')
    expect(d.score).toBe(1)
    expect(d.extra).toEqual([])
    expect(d.articles).toEqual({ ok: 2, n: 2 })
  })
  it('빠뜨린 관사만 짚고 따로 센다', () => {
    const d = wordDiff('I watched a movie in a theater.', 'I watched movie in theater')
    expect(d.words.filter((w) => !w.ok).map((w) => w.text)).toEqual(['a', 'a'])
    expect(d.articles).toEqual({ ok: 0, n: 2 })
  })
  it('다르게 들린 말은 빠진 것과 더 들린 것으로', () => {
    const d = wordDiff('They are eating lunch.', 'they are eating launch')
    expect(d.words.filter((w) => !w.ok).map((w) => w.text)).toEqual(['lunch.'])
    expect(d.extra).toEqual(['launch'])
  })
  it('a 를 the 로 말하면 관사 하나가 틀린 것', () => {
    expect(missed('It is a dog.', 'it is the dog')).toEqual(['a'])
  })
  it('줄임말과 숫자는 같은 말로 본다', () => {
    expect(missed('They are giving four students a book.', "they're giving 4 students a book")).toEqual([])
    expect(missed("It's a dog.", 'it is a dog')).toEqual([])
  })
  it('아무 말도 안 들렸으면 0점', () => {
    expect(wordDiff('A dog runs.', '').score).toBe(0)
  })
})
