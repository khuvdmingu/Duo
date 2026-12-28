import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { db, wordsById } from '@/db/db'
import { word } from '@/srs/testkit'

beforeEach(() => db.words.clear())

it('적으면 하나씩, 많으면 한 벌에서 골라도 같은 단어를 주고, 없는 번호는 뺀다', async () => {
  const ids = Array.from({ length: 700 }, (_, i) => `w${i}#n`)
  await db.words.bulkPut(ids.map((id) => word({ id, status: 'learning' })))
  for (const n of [3, 299, 301, 650]) {
    const ask = [...ids.slice(0, n), ids[0], 'none#n']
    const got = await wordsById(ask)
    expect(got.size).toBe(n)
    expect(got.has('none#n')).toBe(false)
    expect(got.get(ids[n - 1])).toEqual(await db.words.get(ids[n - 1]))
  }
  // 방금 고친 상태가 보인다
  await wordsById(ids)
  await db.words.update(ids[5], { status: 'suspended' })
  expect((await wordsById(ids)).get(ids[5])!.status).toBe('suspended')
  await db.words.delete(ids[6])
  expect((await wordsById(ids)).has(ids[6])).toBe(false)
})
