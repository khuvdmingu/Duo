import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { getRadioPrefs, setRadioPrefs } from './radioStore'

describe('라디오 설정 저장 (12/27)', () => {
  it('거의 동시에 두 가지를 바꿔도 둘 다 남는다', async () => {
    await setRadioPrefs({ speed: 1, autoNext: true })
    // 빠르기 칩과 이어 틀기 스위치를 잇달아 누른 경우: 기다리지 않고 둘을 같이 건다
    await Promise.all([setRadioPrefs({ speed: 1.3 }), setRadioPrefs({ autoNext: false })])
    const p = await getRadioPrefs()
    expect([p.speed, p.autoNext]).toEqual([1.3, false])
  })
  it('돌려주는 값은 그 저장까지 반영된 것', async () => {
    const [a, b] = await Promise.all([setRadioPrefs({ speed: 0.9 }), setRadioPrefs({ view: 'script' })])
    expect(a.speed).toBe(0.9)
    expect([b.speed, b.view]).toEqual([0.9, 'script'])
  })
})
