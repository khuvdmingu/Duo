import { beforeEach, describe, expect, it, vi } from 'vitest'

/** 소리는 내지 않고 틀었는지 멈췄는지만 적는 가짜 */
class FakeAudio {
  static made: FakeAudio[] = []
  src = ''
  paused = true
  ended = false
  volume = 1
  preload = ''
  onended: (() => void) | null = null
  onerror: (() => void) | null = null
  onplaying: (() => void) | null = null
  constructor() {
    FakeAudio.made.push(this)
  }
  play() {
    this.paused = false
    return Promise.resolve()
  }
  pause() {
    this.paused = true
  }
  getAttribute() {
    return this.src
  }
}

type Bgm = typeof import('./bgm')
let bgm: Bgm

describe('bgmQuiet: 녹음하는 화면에서 배경음악 잡아 두기', () => {
  beforeEach(async () => {
    vi.resetModules()
    FakeAudio.made = []
    vi.stubGlobal('Audio', FakeAudio)
    vi.stubGlobal('document', { hidden: false, addEventListener() {} })
    bgm = await import('./bgm')
    bgm.bgmConfigure({ mode: 'day', volume: 0.3, muted: false })
    bgm.bgmPlay(bgm.BGM_TRACKS[0].id)
  })

  it('잡아 두면 멈추고, 풀면 다시 튼다', () => {
    const a = FakeAudio.made[0]
    expect(a.paused).toBe(false)
    bgm.bgmQuiet(true)
    expect(a.paused).toBe(true)
    bgm.bgmQuiet(false)
    expect(a.paused).toBe(false)
  })

  it('잡아 둔 동안에는 설정을 다시 적용해도 틀지 않는다 (라디오를 멈추면 설정대로 되돌리는 경우)', () => {
    const a = FakeAudio.made[0]
    bgm.bgmQuiet(true)
    // radioPlayer 의 holdOthers(false) → applyAudioSettings 가 하는 일
    bgm.bgmConfigure({ mode: 'day', volume: 0.3, muted: false })
    expect(a.paused).toBe(true)
    bgm.bgmNext()
    bgm.bgmPlay(bgm.BGM_TRACKS[1].id)
    expect(a.paused).toBe(true)
    expect(FakeAudio.made).toHaveLength(1)
  })

  it('「소리 끄기」나 라디오가 잡아 둔 동안이면 풀어도 틀지 않는다', () => {
    const a = FakeAudio.made[0]
    bgm.bgmQuiet(true)
    bgm.bgmConfigure({ muted: true })
    bgm.bgmQuiet(false)
    expect(a.paused).toBe(true)
    bgm.bgmConfigure({ muted: false })
    expect(a.paused).toBe(false)
  })
})
