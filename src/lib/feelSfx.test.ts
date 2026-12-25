import { describe, expect, it } from 'vitest'
import type { Synth } from './sfx'
import { FEEL, type FeelSound } from './feelSfx'

/** 소리를 내는 대신 언제 끝나고 얼마나 큰지만 적는다 */
function record(x: FeelSound) {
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
const all = Object.values(FEEL) as FeelSound[]

describe('순간 효과음 (12/25)', () => {
  it('이름이 겹치지 않고, 언제 나는지 적혀 있다', () => {
    expect(new Set(all.map((x) => x.name)).size).toBe(all.length)
    for (const x of all) {
      expect(x.when.length, x.name).toBeGreaterThan(4)
      expect(x.name + x.when + (x.say ?? ''), x.name).not.toContain('·')
    }
  })
  it.each(all.map((x) => [x.name, x] as const))('%s: 적어 둔 길이 안에 끝나고, 작고, 폰에서 들리는 높이가 섞인다', (_n, x) => {
    const notes = record(x)
    expect(notes.length).toBeGreaterThan(0)
    expect(Math.max(...notes.map((n) => n.end))).toBeLessThanOrEqual(x.len + 0.001)
    expect(x.len).toBeLessThanOrEqual(1.6)
    // 평소 학습 소리라 주접 채팅 소리(0.2)보다 작게
    expect(Math.max(...notes.map((n) => n.vol))).toBeLessThanOrEqual(0.14)
    expect(Math.max(...notes.map((n) => n.top))).toBeGreaterThan(300)
  })
  it('카드마다 나는 넘김 소리는 아주 짧고 작다', () => {
    const notes = record(FEEL.turn)
    expect(FEEL.turn.len).toBeLessThanOrEqual(0.15)
    expect(Math.max(...notes.map((n) => n.vol))).toBeLessThanOrEqual(0.04)
  })
})
