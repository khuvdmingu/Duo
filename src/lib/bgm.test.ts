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

describe('bgmConfigure: 곡이 바뀌어도 같이 온 값이 빠지지 않는다 (Duet D9)', () => {
  let a: FakeAudio
  beforeEach(async () => {
    vi.resetModules()
    FakeAudio.made = []
    vi.stubGlobal('Audio', FakeAudio)
    vi.stubGlobal('document', { hidden: false, addEventListener() {} })
    bgm = await import('./bgm')
    bgm.bgmConfigure({ mode: 'day', volume: 0.3, muted: false })
    bgm.bgmPlay(bgm.bgmPoolFor({ mode: 'day' })[0])
    a = FakeAudio.made[0]
  })
  const now = () => bgm.bgmPoolFor({ mode: 'day' })[0]

  it('트는 곡을 빼면서 소리도 끄면 멈춘다', () => {
    bgm.bgmConfigure({ skip: [now()], muted: true })
    expect(a.paused).toBe(true)
  })
  it('트는 곡을 빼면서 크기를 바꾸면 다음 곡이 새 크기로 나온다', () => {
    const was = a.src
    bgm.bgmConfigure({ skip: [now()], volume: 0.1 })
    expect(a.src).not.toBe(was)
    expect(a.volume).toBeCloseTo(0.1)
  })
  it('빼 둔 곡을 미리 듣는 동안 다른 설정을 저장해도 그 곡이 이어진다', () => {
    const id = now()
    bgm.bgmConfigure({ skip: [id] })
    bgm.bgmPlay(id)
    const was = a.src
    bgm.bgmConfigure({ skip: [id], pick: [], volume: 0.2 })
    expect(a.src).toBe(was)
    expect(a.volume).toBeCloseTo(0.2)
  })
  it('골라 듣던 곡이 「끄기」 뒤 「자동」의 곡에 없으면 그 곡을 잇지 않는다', () => {
    const night = bgm.bgmPoolFor({ mode: 'night' }).find((id) => !bgm.bgmPoolFor({ mode: 'day' }).includes(id))!
    bgm.bgmConfigure({ mode: 'pick', pick: [night] })
    bgm.bgmPlay(night)
    bgm.bgmConfigure({ mode: 'off' })
    bgm.bgmConfigure({ mode: 'day', pick: [night] })
    bgm.bgmConfigure({ mode: 'day', pick: [night] })
    expect(bgm.bgmPoolFor({ mode: 'day' })).toContain(bgm.bgmCurrent())
  })
  it('미리 듣던 곡을 켰다가 다시 끄면 다음 곡으로 넘어간다', () => {
    const id = now()
    bgm.bgmConfigure({ skip: [id] })
    bgm.bgmPlay(id)
    bgm.bgmConfigure({ skip: [] })
    expect(bgm.bgmCurrent()).toBe(id)
    bgm.bgmConfigure({ skip: [id] })
    expect(bgm.bgmCurrent()).not.toBe(id)
  })
  it('소리를 끈 동안 뺀 곡은 다시 켤 때 나오지 않는다', () => {
    const id = now()
    bgm.bgmConfigure({ muted: true })
    bgm.bgmConfigure({ skip: [id] })
    bgm.bgmConfigure({ muted: false })
    expect(bgm.bgmCurrent()).not.toBe(id)
    expect(a.paused).toBe(false)
  })
})
