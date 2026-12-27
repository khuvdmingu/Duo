import { describe, expect, it, vi } from 'vitest'
import { SaveQueue } from './saveQueue'

describe('SaveQueue: 하나가 실패해도 뒤의 것은 저장한다 (12/27)', () => {
  it('차례대로 저장하고, 실패한 것은 끝낼 때 다시 저장한다', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const got: string[] = []
    let full = true
    const q = new SaveQueue()
    q.add(async () => void got.push('a'))
    q.add(async () => {
      if (full) throw new Error('QuotaExceeded')
      got.push('b')
    })
    q.add(async () => void got.push('c'))
    await expect(q.flush()).rejects.toThrow('QuotaExceeded')
    expect(got).toEqual(['a', 'c'])
    full = false
    await q.flush()
    expect(got).toEqual(['a', 'c', 'b'])
    await q.flush()
    expect(got).toEqual(['a', 'c', 'b'])
  })
  it('저장하지 않고 나가면 실패한 것을 다시 저장하지 않는다', async () => {
    const job = vi.fn(async () => {
      throw new Error('x')
    })
    const q = new SaveQueue()
    q.add(job)
    await q.drop()
    await q.flush()
    expect(job).toHaveBeenCalledTimes(1)
  })
})
