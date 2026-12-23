import { describe, expect, it } from 'vitest'
import { hype, onHype, type HypeEv, type HypeShow } from './hype'
import * as L from './hypeLines'
import { BOT_CORRECT, DONE, RARE_GOLD, TEASE } from './hypeLines'

/* 주접 채팅 규칙 시험 (12/13): 무작위라 여러 번 돌려 본다 */
function collect(ev: HypeEv, times = 300): HypeShow[] {
  const out: HypeShow[] = []
  const off = onHype((s) => out.push(s))
  for (let i = 0; i < times; i++) hype(ev)
  off()
  return out
}
const teaseTexts = new Set(TEASE.map((t) => t.replaceAll('{w}', 'abandon')))

describe('주접 채팅', () => {
  it('채팅이 안 떠 있으면(도파민 모드 꺼짐) 아무 일도 없다', () => {
    let n = 0
    const off = onHype(() => n++)
    off()
    hype({ t: 'correct', w: 'abandon', combo: 1 })
    expect(n).toBe(0)
  })

  it('놀림 뒤에는 늘 편들기 답글이 붙는다', () => {
    for (const s of collect({ t: 'wrong', w: 'abandon', run: 0 })) {
      s.lines.forEach((ln, i) => {
        if (!ln.wave && teaseTexts.has(ln.text)) expect(s.lines[i + 1]?.reply).toBe(true)
      })
    }
  })

  it('잇달아 3번 넘게 틀리면 놀림·도장·폭발 없이 응원만', () => {
    for (const s of collect({ t: 'wrong', w: 'abandon', run: 3 })) {
      expect(s.lines.some((ln) => teaseTexts.has(ln.text))).toBe(false)
      expect(s.stamp).toBeUndefined()
      expect(s.big).toBeFalsy()
    }
  })

  it('연속 정답 마디·확신 적중·복수는 늘 큰 폭발 (도장 글씨에 연속 수)', () => {
    for (const s of collect({ t: 'correct', w: 'abandon', combo: 10 }, 50)) {
      expect(s.big).toBe(true)
      expect(s.stamp?.text).toBeTruthy()
    }
    expect(collect({ t: 'correct', w: 'abandon', combo: 1, bet: true }, 30).every((s) => s.big)).toBe(true)
    expect(collect({ t: 'correct', w: 'abandon', combo: 1, comeback: true }, 30).every((s) => s.big)).toBe(true)
  })

  it('작은 반응은 대부분 작게 (큰 폭발은 가끔만)', () => {
    const big = collect({ t: 'correct', w: 'abandon', combo: 1 }, 1000).filter((s) => s.big).length
    expect(big).toBeGreaterThan(20)
    expect(big).toBeLessThan(160)
  })

  it('대사 틀이 다 채워진다 ({w}·{n} 이 남지 않음)', () => {
    const evs: HypeEv[] = [
      { t: 'correct', w: 'abandon', combo: 5, fast: true, level: 'C1' },
      { t: 'correct', w: 'abandon', combo: 2, hard: true, comeback: true },
      { t: 'wrong', w: 'abandon', run: 0, bet: true },
      { t: 'known', w: 'abandon' },
      { t: 'learn', w: 'abandon' },
      { t: 'reveal', w: 'abandon' },
      { t: 'rare', rarity: 'gold' },
      { t: 'rare', rarity: 'shine' },
      { t: 'done' },
    ]
    for (const ev of evs)
      for (const s of collect(ev, 80)) {
        const all = [...s.lines.map((l) => l.text), s.stamp?.text ?? '', s.donate?.msg ?? ''].join(' ')
        expect(all).not.toMatch(/\{w\}|\{n\}/)
      }
  })

  it('단어가 없는 순간(황금 카드·한 판 끝)엔 {w} 가 든 대사를 고르지 않는다 (빈칸 생김 막기)', () => {
    const plain = new Set([...RARE_GOLD, ...BOT_CORRECT, ...DONE].filter((t) => !t.includes('{w}') && !t.includes('{n}')))
    for (const s of [...collect({ t: 'rare', rarity: 'gold' }, 80), ...collect({ t: 'done' }, 80)])
      for (const ln of s.lines) if (!ln.wave) expect(plain.has(ln.text)).toBe(true)
  })

  it('대사 스타일 규칙 (docs/hype-chat-style.md): 길이 · {w} 뒤 조사 없음 · {n} 자리 · 도장 글자 · 겹침 없음', () => {
    const len = (t: string) => [...t.replaceAll('{w}', 'abandon').replaceAll('{n}', '10')].length
    const pools = Object.entries(L).filter((e): e is [string, string[]] => Array.isArray(e[1]) && typeof e[1][0] === 'string')
    for (const [name, xs] of pools) {
      const [lo, hi] = name.startsWith('BOT') ? [10, 70] : name === 'NICKS' ? [2, 9] : [2, 30]
      for (const t of xs) {
        expect(len(t), `${name}: ${t}`).toBeGreaterThanOrEqual(lo)
        expect(len(t), `${name}: ${t}`).toBeLessThanOrEqual(hi)
        expect(t, `${name}: {w} 뒤 조사`).not.toMatch(/\{w\}[을를이가은는의도와과에로랑]/)
        if (name !== 'COMBO') expect(t, `${name}: {n} 은 연속 정답에서만`).not.toContain('{n}')
      }
      expect(new Set(xs).size, `${name} 안에 같은 대사`).toBe(xs.length)
    }
    // 도장 글씨는 제목용 글꼴(네모반듯체)에 있는 글자만: 한글 완성형·숫자·공백·!?
    for (const xs of Object.values(L.STAMP)) for (const t of xs) expect(t).toMatch(/^([가-힣0-9 !?]|\{n\})+$/)
  })
})
