import { describe, expect, it } from 'vitest'
import { ask, askNow, onAsk } from './ask'

describe('확인 묻기', () => {
  it('누른 답을 돌려주고 창이 사라진다', async () => {
    let n = 0
    const off = onAsk(() => n++)
    const p = ask({ title: '지울까요?', yes: '지우기' })
    expect(askNow()?.title).toBe('지울까요?')
    askNow()!.done(true)
    expect(await p).toBe(true)
    expect(askNow()).toBeUndefined()
    expect(n).toBe(2)
    off()
  })
  it('겹쳐 물으면 하나씩, 같은 창을 두 번 눌러도 다음 창이 넘어가지 않는다', async () => {
    const a = ask({ title: '하나', yes: '네' })
    const b = ask({ title: '둘', yes: '네' })
    const first = askNow()!
    first.done(false)
    first.done(true)
    expect(askNow()?.title).toBe('둘')
    askNow()!.done(true)
    expect([await a, await b]).toEqual([false, true])
  })
})
