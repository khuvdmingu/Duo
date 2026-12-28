import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/*
 * 움직임 줄이기에서 사라지는 표시 (12/28). 끝이 투명한 애니메이션(뜨고 사라지는 것)을 1ms 로 줄이면 뜨자마자 없어진다.
 * 알림 띠와 「정답」 표시가 그랬다. 이런 것은 움직임 없이 같은 시간 보여 주는 toast-still 로 바꾼다.
 */
const css = readdirSync(__dirname, { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.css'))
  .map((f) => readFileSync(path.join(__dirname, f), 'utf8'))
  .join('\n')
  .replace(/\/\*[\s\S]*?\*\//g, '')
/** 떠나는 장면: 사라지는 것이 끝이라 바로 없어져도 된다 */
const LEAVING = ['lab-tear-off', 'lab-pack-drop']

/** @keyframes 이름 → 마지막 장면이 투명한가 */
const fades = new Map<string, boolean>()
for (const m of css.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)) {
  const last = [...m[2].matchAll(/([^{}]*)\{([^{}]*)\}/g)].find((x) => /100%|to\b/.test(x[1]))
  fades.set(m[1], !!last && /opacity:\s*0\s*(;|$)/.test(last[2].trim()))
}

describe('움직임 줄이기', () => {
  it('뜨고 사라지는 표시를 1ms 로 줄이지 않는다', () => {
    const shown = new Map([...css.matchAll(/\.([\w-]+)\s*\{\s*animation:\s*([\w-]+)/g)].map((m) => [m[1], m[2]]))
    const cut = [...css.matchAll(/([^{}]+)\{\s*animation-duration:\s*1ms/g)].flatMap((m) => [...m[1].matchAll(/\.([\w-]+)/g)].map((x) => x[1]))
    expect(cut.length).toBeGreaterThan(5)
    expect(fades.get('flash-pop')).toBe(true)
    expect(cut.filter((c) => !LEAVING.includes(c) && fades.get(shown.get(c) ?? c))).toEqual([])
  })
})

it('줄이기 규칙은 같은 무게의 원래 선언보다 뒤에 있다 (12/28: .sheet-in 은 앞에 있어서 먹지 않았다)', () => {
  const css = readFileSync(new URL('./index.css', import.meta.url), 'utf8')
  const blocks = [...css.matchAll(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/g)]
  let n = 0
  for (const b of blocks)
    for (const m of b[1].matchAll(/^\s*((?:\.[\w-]+(?:,\s*)?)+)\s*\{[^}]*animation(?!-play-state)[^}]*\}/gm)) {
      if (m[0].includes('!important')) continue
      for (const cls of m[1].split(',').map((x) => x.trim())) {
        const base = css.search(new RegExp(`^${cls.replace('.', '\\.')} \\{ animation:`, 'm'))
        if (base < 0) continue
        n++
        expect(base, `${cls} 의 줄이기 규칙이 원래 선언보다 앞에 있다`).toBeLessThan(b.index!)
      }
    }
  expect(n).toBeGreaterThan(2)
})
