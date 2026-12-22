import { afterEach, describe, expect, it } from 'vitest'
import { hype, onHype, type HypeEv, type HypeShow } from './hype'
import { BOT_NICK } from './hypeLines'
import { setLab } from './lab'
import { TONES, toggleTone, tonesOf, type TonePack } from './tones'

/* 주접 채팅 말투 (12/22): 규칙은 docs/hype-chat-style.md */
function collect(ev: HypeEv, times = 60): HypeShow[] {
  const out: HypeShow[] = []
  const off = onHype((s) => out.push(s))
  for (let i = 0; i < times; i++) hype(ev)
  off()
  return out
}
const EVS: HypeEv[] = [
  { t: 'correct', w: 'abandon', combo: 5, fast: true, level: 'C1' },
  { t: 'correct', w: 'abandon', combo: 2, hard: true, comeback: true, bet: true },
  { t: 'wrong', w: 'abandon', run: 0, bet: true },
  { t: 'wrong', w: 'abandon', run: 3 },
  { t: 'known', w: 'abandon' },
  { t: 'learn', w: 'abandon' },
  { t: 'reveal', w: 'abandon' },
  { t: 'rare', rarity: 'gold' },
  { t: 'rare', rarity: 'shine' },
  { t: 'done' },
]
const pools = (P: TonePack) => Object.entries(P).filter((e): e is [string, string[]] => Array.isArray(e[1]) && e[0] !== 'sample')

afterEach(() => setLab({}))

describe('주접 채팅 말투', () => {
  it('고른 말투가 없거나 모르는 값이면 인방, 마지막 하나는 못 끈다', () => {
    expect(tonesOf(undefined).map((t) => t.key)).toEqual(['live'])
    expect(tonesOf(['없는말투' as never]).map((t) => t.key)).toEqual(['live'])
    expect(toggleTone(undefined, 'court')).toEqual(['live', 'court'])
    expect(toggleTone(['live', 'court'], 'live')).toEqual(['court'])
    expect(toggleTone(['court'], 'court')).toEqual(['court'])
  })

  it.each(TONES.map((t) => [t.title, t] as const))('%s: 고르면 닉네임과 딱지가 그 말투에서만 나오고 틀이 다 채워진다', (_, P) => {
    setLab({ hypeTones: [P.key] })
    for (const ev of EVS)
      for (const s of collect(ev)) {
        expect(s.badge).toBe(P.badge)
        for (const ln of s.lines) expect(ln.bot ? ln.nick === BOT_NICK : P.nicks.includes(ln.nick)).toBe(true)
        const all = [...s.lines.map((l) => l.text), s.stamp?.text ?? '', s.donate?.msg ?? ''].join(' ')
        expect(all).not.toMatch(/\{w\}|\{n\}/)
        expect(s.lines.every((l) => l.text.length > 0)).toBe(true)
      }
  })

  it('여러 말투를 고르면 다 섞여 나오되, 한 반응 안에서는 한 말투만', () => {
    setLab({ hypeTones: ['soccer', 'court'] })
    const shows = collect({ t: 'correct', w: 'abandon', combo: 10 }, 200)
    expect(new Set(shows.map((s) => s.badge)).size).toBe(2)
    for (const s of shows) {
      const P = TONES.find((t) => t.badge === s.badge)!
      expect(s.lines.every((l) => P.nicks.includes(l.nick))).toBe(true)
    }
  })

  it.each(TONES.map((t) => [t.title, t] as const))('%s: 대사 규칙 (길이, {w} 뒤 조사 없음, {n} 자리, 도장 글자, 겹침 없음)', (_, P) => {
    for (const [name, xs] of pools(P)) {
      const [lo, hi] = name.startsWith('bot') ? [10, 70] : name === 'nicks' ? [2, 9] : [2, 30]
      expect(new Set(xs).size, `${name} 안에 같은 대사`).toBe(xs.length)
      expect(xs.length, `${name} 이 너무 적음`).toBeGreaterThanOrEqual(4)
      for (const t of xs) {
        const n = [...t.replaceAll('{w}', 'abandon').replaceAll('{n}', '10')].length
        expect(n, `${name}: ${t}`).toBeGreaterThanOrEqual(lo)
        expect(n, `${name}: ${t}`).toBeLessThanOrEqual(hi)
        expect(t, `${name}: {w} 뒤 조사`).not.toMatch(/\{w\}[을를이가은는의도와과에로랑]/)
        expect(t, `${name}: 가운뎃점`).not.toContain('·')
        if (name !== 'combo') expect(t, `${name}: {n} 은 연속 정답에서만`).not.toContain('{n}')
      }
      // 단어가 없는 순간(황금 카드, 한 판 끝)에 쓸 대사가 있어야 한다
      if (['gold', 'shine', 'done', 'donate'].includes(name)) expect(xs.some((t) => !t.includes('{w}'))).toBe(true)
    }
    for (const [name, xs] of Object.entries(P.stamp))
      for (const t of xs) {
        expect(t, `도장 ${name}`).toMatch(/^([가-힣0-9 !?]|\{n\})+$/)
        expect([...t.replace('{n}', '10')].length, `도장 ${name}: ${t}`).toBeLessThanOrEqual(8)
      }
  })
})
