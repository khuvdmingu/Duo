import { afterEach, describe, expect, it } from 'vitest'
import { hype, onHype, type HypeShow } from './hype'
import { setLab } from './lab'
import { agoWords, memoryOf } from './memory'
import { TONES } from './tones'
import { PAST, PAST_NAMES } from './tones/past'

const at = (d: number, h = 12) => new Date(2026, 11, d, h).getTime()
const NOW = at(23, 8)

describe('기억하는 시청자', () => {
  afterEach(() => setLab({}))

  it('처음 보는 단어나 오늘만 본 단어는 할 말이 없다', () => {
    expect(memoryOf([], true, NOW)).toBeNull()
    expect(memoryOf([{ at: at(23, 7), correct: false }], true, NOW)).toBeNull()
  })

  it('밤 11시에 틀리고 아침에 보면 어제, 방금 틀린 것까지 센다', () => {
    const logs = [{ at: at(20), correct: false }, { at: at(22, 23), correct: false }]
    expect(memoryOf(logs, false, NOW)).toEqual({ misses: 3, missDays: 1, seenDays: 1, lastWrong: true })
    expect(memoryOf(logs, true, NOW)!.misses).toBe(2)
    expect([1, 2, 5].map((d) => agoWords(d).also)).toEqual(['어제도', '그저께도', '5일 전에도'])
  })

  it.each(TONES.map((t) => [t.title, t] as const))('%s: 대사 규칙 (길이, 조사, 겹침, 자리)', (_, P) => {
    const all = PAST_NAMES.flatMap((k) => PAST[P.key][k])
    expect(new Set(all).size).toBe(all.length)
    for (const name of PAST_NAMES) {
      const xs = PAST[P.key][name]
      expect(xs.length, name).toBeGreaterThanOrEqual(4)
      for (const t of xs) {
        const full = t.replaceAll('{w}', 'abandon').replaceAll('{k}', '4').replaceAll('{d}', '21').replaceAll('{agodo}', '3일 전에도').replaceAll('{ago}', '3일 전에')
        expect(full, t).not.toMatch(/[{}·]/)
        expect([...full].length, `${name}: ${t}`).toBeLessThanOrEqual(32)
        expect(t).not.toMatch(/\{w\}[을를이가은는의도와과에로랑]/)
        // 「3일 전에에」처럼 겹치지 않게
        expect(t).not.toMatch(/\{ago(do)?\}[가-힣]/)
        // 자리는 그 순간에 값이 있는 것만
        if (name === 'rightCount' || name === 'long' || name.startsWith('boss')) expect(t).not.toContain('{ago')
        if (name !== 'long') expect(t).not.toContain('{d}')
        if (name === 'long' || name.startsWith('boss') || name === 'wrongDay' || name === 'rightAfter') expect(t).not.toContain('{k}')
      }
    }
  })

  it.each(TONES.map((t) => [t.title, t] as const))('%s: 기록 이야기가 나오고, 놀림에는 편들기 답글이 붙고, 틀이 다 채워진다', (_, P) => {
    setLab({ hypeTones: [P.key] })
    const out: HypeShow[] = []
    const off = onHype((s) => out.push(s))
    const mem = { misses: 4, missDays: 1, seenDays: 1, lastWrong: true }
    for (let i = 0; i < 200; i++) hype({ t: 'wrong', w: 'abandon', run: 0, mem })
    const teased = out.filter((s) => s.lines.some((l) => /어제도|4번/.test(l.text) && !l.reply))
    expect(teased.length).toBeGreaterThan(50)
    for (const s of teased) expect(s.lines.some((l) => l.reply)).toBe(true)
    const n = out.length
    for (let i = 0; i < 200; i++) hype({ t: 'correct', w: 'abandon', combo: 1, mem })
    expect(out.slice(n).some((s) => s.lines.some((l) => /어제/.test(l.text)))).toBe(true)
    for (const ok of [true, false]) for (const won of [true, false]) hype({ t: 'boss', w: 'abandon', ok, won: ok && won })
    off()
    for (const s of out) for (const l of [...s.lines.map((x) => x.text), s.donate?.msg ?? '']) expect(l).not.toMatch(/\{\w+\}/)
    if (P.key === 'mbti') for (const s of out) for (const l of s.lines) expect(l.tag?.text, l.text).toMatch(/^[EI][NS][TF][JP]$/)
  })

  it('잇달아 많이 틀리는 중이면 기록 이야기를 꺼내지 않는다', () => {
    const out: HypeShow[] = []
    const off = onHype((s) => out.push(s))
    for (let i = 0; i < 100; i++) hype({ t: 'wrong', w: 'abandon', run: 3, mem: { misses: 9, missDays: 1, seenDays: 1, lastWrong: true } })
    off()
    expect(out.every((s) => s.lines.every((l) => !/어제|9번/.test(l.text)))).toBe(true)
  })
})
