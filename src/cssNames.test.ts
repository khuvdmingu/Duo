import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/*
 * 스타일 파일끼리 같은 클래스 이름이나 키프레임 이름을 쓰지 않게 지킨다 (12/25).
 * 화면 효과(components/momentFx.css)와 도파민 모드(fun/fine/fine.css)가 따로 만들어지며 둘 다 .fx-sheen 을 썼다.
 * 합치자 카드 윤기에 흰 빛줄기가 하나 더 붙고, 도파민 모드의 빛은 카드 밖으로 밀려났다. 시험도 타입 검사도 잡지 못했다.
 * 카드 윤기를 fx-gloss 로 바꿔 나눴다. 클래스와 키프레임 이름은 파일이 달라도 한 곳에 모이니, 새로 지을 때 여기서 걸린다.
 */
// 파일을 직접 읽는다: 시험에서는 css 를 불러오면(import.meta.glob 의 ?raw 도) 빈 글이 온다
function read(dir: string, out: Record<string, string> = {}) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) read(p, out)
    else if (e.name.endsWith('.css')) out['./' + path.relative(__dirname, p).replace(/\\/g, '/')] = readFileSync(p, 'utf8')
  }
  return out
}
const files = read(__dirname)

/** 다른 파일의 클래스를 일부러 다시 꾸밀 때만 여기에 적는다: 이름 → 까닭 */
const SHARED: Record<string, string> = {}

function names(css: string) {
  const code = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const cls = new Set<string>()
  const kf = new Set<string>()
  // 중괄호 앞의 글이 셀렉터다 (선언 안의 값은 중괄호 뒤라 걸리지 않는다)
  for (const m of code.matchAll(/([^{}]+)\{/g)) {
    const sel = m[1].trim()
    if (sel.startsWith('@')) {
      const k = /^@keyframes\s+([\w-]+)/.exec(sel)
      if (k) kf.add(k[1])
      continue
    }
    for (const c of sel.matchAll(/\.(-?[A-Za-z_][\w-]*)/g)) cls.add(c[1])
  }
  return { cls, kf }
}

function twice(pick: (n: ReturnType<typeof names>) => Set<string>) {
  const where = new Map<string, string[]>()
  for (const [f, css] of Object.entries(files)) for (const n of pick(names(css))) where.set(n, [...(where.get(n) ?? []), f])
  return [...where].filter(([n, fs]) => fs.length > 1 && !SHARED[n]).map(([n, fs]) => `${n}: ${fs.join(', ')}`)
}

describe('스타일 이름이 파일끼리 겹치지 않는다', () => {
  it('클래스 이름', () => {
    expect(twice((n) => n.cls), '이름을 바꾸거나, 일부러 다시 꾸민 것이면 SHARED 에 까닭과 함께 적는다').toEqual([])
  })
  it('키프레임 이름', () => {
    expect(twice((n) => n.kf), '키프레임은 이름이 같으면 뒤의 것이 앞의 것을 지운다').toEqual([])
  })
  it('검사할 파일을 정말 읽었다', () => {
    expect(Object.keys(files).length).toBeGreaterThanOrEqual(8)
    expect(names(files['./components/momentFx.css']).cls.has('fx-gloss')).toBe(true)
    expect(names(files['./fun/fine/fine.css']).cls.has('fx-sheen')).toBe(true)
    expect(names(files['./components/momentFx.css']).kf.has('fx-sweep')).toBe(true)
  })
})
