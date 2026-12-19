import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'

/*
 * 단어 한 벌 같이 쓰기 (12/14, db.ts allWords): 잠깐(3초) 같이 쓰되, 단어가 바뀌면 바로 새로 읽어야 한다.
 * 낡은 한 벌이 남으면 홈 숫자 · 새 단어 순서가 틀어지므로, 단어를 바꾸는 길마다 확인한다.
 */
const { allWords, db } = await import('./db')
const { word } = await import('@/srs/testkit')

beforeEach(async () => {
  await db.words.clear()
})

describe('allWords', () => {
  it('바로 이어 부르면 같은 한 벌을 돌려준다 (다시 읽지 않는다)', async () => {
    await db.words.bulkAdd([word({ lemma: 'apple' }), word({ lemma: 'banana' })])
    const a = await allWords()
    const b = await allWords()
    expect(a).toHaveLength(2)
    expect(b).toBe(a)
  })

  it('넣기 · 고치기 · 지우기 · 여러 개 넣기 · 비우기 뒤에는 새로 읽는다', async () => {
    await db.words.add(word({ lemma: 'apple' }))
    expect(await allWords()).toHaveLength(1)

    await db.words.add(word({ lemma: 'banana' }))
    expect(await allWords()).toHaveLength(2)

    await db.words.update('apple#n', { status: 'known' })
    expect((await allWords()).find((w) => w.id === 'apple#n')?.status).toBe('known')

    await db.words.where('id').equals('banana#n').modify({ status: 'learning' })
    expect((await allWords()).find((w) => w.id === 'banana#n')?.status).toBe('learning')

    await db.words.bulkPut([word({ lemma: 'cherry' }), { ...word({ lemma: 'apple' }), status: 'suspended' as const }])
    const afterPut = await allWords()
    expect(afterPut).toHaveLength(3)
    expect(afterPut.find((w) => w.id === 'apple#n')?.status).toBe('suspended')

    await db.words.delete('cherry#n')
    expect(await allWords()).toHaveLength(2)

    await db.words.clear()
    expect(await allWords()).toHaveLength(0)
  })

  it('거래(transaction) 안에서 고쳐도 끝난 뒤에는 새 값이다', async () => {
    await db.words.add(word({ lemma: 'apple' }))
    expect((await allWords())[0].status).toBe('new')
    await db.transaction('rw', db.words, db.kv, async () => {
      await db.words.update('apple#n', { status: 'known' })
      await db.kv.put({ key: 'x', value: 1 })
    })
    expect((await allWords())[0].status).toBe('known')
  })
})
