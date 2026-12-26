import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { SPRING, springCss } from '@/fun/fine/motion'
import { cues, HERO_HIT, HERO_MS, sparks, stagger } from './cue'

const css = readFileSync(path.join(__dirname, 'beat.css'), 'utf8')

describe('차례 도구', () => {
  it('차례표는 앞 단계에 이어 붙는다', () => {
    expect(cues([['a', 100], ['b', 200], ['c', 0]])).toEqual({ a: 100, b: 300, c: 300 })
  })
  it('여럿을 차례로 내도 전체가 너무 길어지지 않는다', () => {
    expect(stagger(100, 2, 80, 3)).toBe(260)
    expect(stagger(0, 11, 80, 12)).toBeLessThanOrEqual(480)
  })
  it('조각은 같은 씨앗이면 같고, 사방으로 고르게 간다', () => {
    const a = sparks(8, 80, 5)
    expect(sparks(8, 80, 5)).toEqual(a)
    expect(a.some((p) => p.x > 30) && a.some((p) => p.x < -30) && a.some((p) => p.y > 30) && a.some((p) => p.y < -30)).toBe(true)
    for (const p of a) expect(Math.hypot(p.x, p.y)).toBeLessThanOrEqual(80 * 1.2 * 1.2 + 1)
  })
  it('닿는 때는 css 의 bt-hero 키프레임과 같다', () => {
    expect(css).toContain(`bt-hero ${HERO_MS}ms`)
    const hit = /@keyframes bt-hero \{[\s\S]*?\n\}/.exec(css)![0]
    // 가장 납작한(세로 0.74) 장면이 닿는 순간
    expect(hit).toContain(`${Math.round((HERO_HIT / HERO_MS) * 100)}% { transform: translateY(3px) scale(1.24, 0.74)`)
  })
  it('용수철 값은 도파민 모드의 것과 같다', () => {
    expect(css).toContain(`--bt-pop: ${springCss(...SPRING.pop)}`)
    expect(css).toContain(`--bt-soft: ${springCss(...SPRING.soft)}`)
  })
  it('움직임 줄이기면 모두 끈다', () => {
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\s*\[class\*='bt-'\] \{ animation: none !important; \}/)
  })
})
