import { describe, expect, it } from 'vitest'
import type { Synth } from '@/lib/sfx'
import { BAD, BIG, CUE, TICK, type HypeSound } from './hypeSfx'
import { TONES } from './tones'

/** 소리를 내는 대신 언제 끝나고 얼마나 큰지만 적는다 */
function record(x: HypeSound) {
  const notes: { end: number; vol: number; top: number }[] = []
  const s: Synth = {
    tone: (f, at, dur, _t, vol = 0.16) => void notes.push({ end: at + dur, vol, top: f }),
    sweep: (a, b, at, dur, _t, vol = 0.08) => void notes.push({ end: at + dur, vol, top: Math.max(a, b) }),
    noise: (at, dur, vol = 0.05, hp = 2000) => void notes.push({ end: at + dur, vol, top: hp }),
    swell: (at, dur, vol, f0, f1 = f0) => void notes.push({ end: at + dur, vol, top: Math.max(f0, f1) }),
    bell: (f, at, dur, vol, parts) => void notes.push({ end: at + dur, vol, top: f * Math.max(...parts) }),
    pluck: (f, at, dur, vol) => void notes.push({ end: at + dur, vol, top: f * 5 }),
  }
  x.play(s)
  return notes
}
const all = [...Object.values(BIG), ...Object.values(BAD), ...Object.values(TICK), ...Object.values(CUE)] as HypeSound[]

describe('주접 채팅 효과음', () => {
  it('말투마다 맞힌 소리, 틀린 소리, 채팅 소리가 있다 (인방의 맞힘과 채팅은 원래 소리)', () => {
    for (const { key } of TONES) {
      expect(BAD[key], key).toBeTruthy()
      if (key === 'live') continue
      expect(BIG[key], key).toBeTruthy()
      expect(TICK[key], key).toBeTruthy()
    }
  })
  it('이름이 겹치지 않는다', () => {
    expect(new Set(all.map((x) => x.name)).size).toBe(all.length)
  })
  it.each(all.map((x) => [x.name, x] as const))('%s: 적어 둔 길이 안에 끝나고, 폰에서 들리는 높이가 섞인다', (_n, x) => {
    const notes = record(x)
    expect(notes.length).toBeGreaterThan(0)
    expect(Math.max(...notes.map((n) => n.end))).toBeLessThanOrEqual(x.len + 0.001)
    expect(x.len).toBeLessThanOrEqual(1.6)
    expect(Math.max(...notes.map((n) => n.vol))).toBeLessThanOrEqual(0.2)
    expect(Math.max(...notes.map((n) => n.top))).toBeGreaterThan(300)
  })
})
