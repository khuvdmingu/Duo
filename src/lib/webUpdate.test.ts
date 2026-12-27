import { afterEach, expect, it, vi } from 'vitest'
import { onScreenChange, updateReady, watchCalm } from './webUpdate'

afterEach(() => vi.useRealTimers())

it('학습 중에는 새로 고치지 않고, 탭 화면으로 돌아오면 한 번만 새로 고친다 (Duet B8)', () => {
  vi.useFakeTimers()
  let screen = 'study'
  const stop = watchCalm(() => screen === 'home')
  const go = vi.fn()
  updateReady(go)
  vi.advanceTimersByTime(120_000)
  onScreenChange()
  expect(go).not.toHaveBeenCalled()
  screen = 'home'
  onScreenChange()
  vi.advanceTimersByTime(60_000)
  expect(go).toHaveBeenCalledTimes(1)
  stop()
})
it('화면이 뜨기 전에 받은 새 버전은 뜬 뒤에, 창이 열려 있었으면 닫힌 뒤에 넣는다', () => {
  vi.useFakeTimers()
  const go = vi.fn()
  updateReady(go)
  expect(go).not.toHaveBeenCalled()
  let dialog = true
  const stop = watchCalm(() => !dialog)
  expect(go).not.toHaveBeenCalled()
  dialog = false
  vi.advanceTimersByTime(20_000)
  expect(go).toHaveBeenCalledTimes(1)
  stop()
})
