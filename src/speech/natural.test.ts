import { afterEach, beforeEach, expect, it, vi } from 'vitest'

class FakeAudio {
  static last: FakeAudio
  paused = true
  ended = false
  readyState = 0
  src: string | null
  playbackRate = 1
  preservesPitch = true
  volume = 1
  loads = 0
  onended?: () => void
  onerror?: () => void
  onpause?: () => void
  onplaying?: () => void
  ontimeupdate?: () => void
  onwaiting?: () => void
  onstalled?: () => void
  constructor(src: string) {
    this.src = src
    FakeAudio.last = this
  }
  play() {
    this.paused = false
    return Promise.resolve()
  }
  pause() {
    this.paused = true
    this.onpause?.()
  }
  removeAttribute() {
    this.src = null
  }
  load() {
    this.loads++
  }
}
vi.stubGlobal('Audio', FakeAudio)
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false }, registerPlugin: () => ({}) }))
const { playNatural, stallMs } = await import('./natural')

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())
const settled = async (p: Promise<boolean>) => {
  let v: boolean | 'pending' = 'pending'
  void p.then((x) => (v = x))
  await Promise.resolve()
  await Promise.resolve()
  return v
}

it('소리가 나가지 않고 멈춰 서면 못 튼 것으로 끝내고 요청을 끊는다 (폰 음성으로 넘어가게)', async () => {
  const p = playNatural('https://x.test/a.ogg', 0.9, 1)
  const a = FakeAudio.last
  vi.advanceTimersByTime(stallMs('https://x.test/a.ogg') - 10)
  expect(await settled(p)).toBe('pending')
  vi.advanceTimersByTime(20)
  expect(await settled(p)).toBe(false)
  expect(a.src).toBeNull()
  expect(a.loads).toBe(1)
})

it('소리가 나가기 시작하면 길어도 끊지 않고, 도중에 멈춰 서면 다시 잰다', async () => {
  const p = playNatural('blob:x', 0.9, 1)
  const a = FakeAudio.last
  a.onplaying!()
  vi.advanceTimersByTime(60_000)
  expect(await settled(p)).toBe('pending')
  // 버퍼가 넉넉한데 온 stalled 는 무시한다
  a.readyState = 4
  a.onstalled!()
  vi.advanceTimersByTime(60_000)
  expect(await settled(p)).toBe('pending')
  a.onwaiting!()
  vi.advanceTimersByTime(2000)
  a.ontimeupdate!() // 다시 나감
  vi.advanceTimersByTime(60_000)
  expect(await settled(p)).toBe('pending')
  a.onwaiting!()
  vi.advanceTimersByTime(stallMs('blob:x') + 10)
  expect(await settled(p)).toBe(false)
})

it('끝까지 틀면 true, 도중에 멈추게 해도 true (폰 음성으로 다시 읽지 않는다)', async () => {
  const p = playNatural('blob:x', 0.9, 1)
  FakeAudio.last.ended = true
  FakeAudio.last.onended!()
  expect(await settled(p)).toBe(true)
  const q = playNatural('blob:y', 0.9, 1)
  FakeAudio.last.pause()
  expect(await settled(q)).toBe(true)
  vi.advanceTimersByTime(60_000)
})
