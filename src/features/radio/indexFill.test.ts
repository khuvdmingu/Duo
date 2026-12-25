import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'

type Seg = { start: number; end: number; text: string }
type Entry = { term: string; ko?: string; times: number[] }
type Mod = { inflections: (term: string) => string[]; fillEntry: (e: Entry, segs: Seg[]) => Entry; fillIndex: (index: Entry[], segs: Seg[]) => Entry[] }

// 스크립트 폴더의 모듈이라 주소로 불러온다 (들여오기 스크립트와 같은 함수를 시험한다)
const load = async (): Promise<Mod> => (await import(/* @vite-ignore */ pathToFileURL(path.resolve('scripts/radio-index-fill.mjs')).href)) as Mod

const seg = (start: number, text: string): Seg => ({ start, end: start + 4, text })

describe('라디오 단어 자리 채우기', () => {
  it('규칙 변화형을 만든다', async () => {
    const { inflections } = await load()
    expect(inflections('convict')).toEqual(expect.arrayContaining(['convicts', 'convicted', 'convicting']))
    expect(inflections('embody')).toEqual(expect.arrayContaining(['embodies', 'embodied', 'embodying']))
    expect(inflections('inspire')).toEqual(expect.arrayContaining(['inspires', 'inspired', 'inspiring']))
    expect(inflections('establish')).toEqual(expect.arrayContaining(['establishes', 'established']))
  })

  it('짧은 말과 여러 낱말로 된 구절은 건드리지 않는다', async () => {
    const { inflections } = await load()
    expect(inflections('see')).toEqual([])
    expect(inflections('car')).toEqual([])
    expect(inflections('pick it up')).toEqual([])
    expect(inflections('non-profit')).toEqual([])
  })

  it('변화형으로만 나온 줄의 시각을 더하고, 8초 안에 이미 있으면 더하지 않는다', async () => {
    const { fillEntry } = await load()
    const segs = [seg(100, 'Be convicted of.'), seg(105, 'The jury convicted the man.'), seg(300, '정답은 Convict'), seg(304, 'He was convicted.'), seg(500, 'two convicts escaped')]
    const out = fillEntry({ term: 'convict', ko: '유죄를 선고하다', times: [300] }, segs)
    expect(out.times).toEqual([100, 300, 500])
    expect(out.ko).toBe('유죄를 선고하다')
  })

  it('다른 단어 속에 든 글자는 세지 않는다', async () => {
    const { fillEntry } = await load()
    const e = { term: 'rise', times: [10] }
    expect(fillEntry(e, [seg(200, 'a pleasant surprises me'), seg(400, 'sunrises are early')])).toBe(e)
  })

  it('앱에 든 스크립트는 이미 다 채워져 있고, 자리는 줄의 시작 시각이며 차례대로다', async () => {
    const { fillIndex } = await load()
    const dir = path.resolve('public/radio/scripts')
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'))
    expect(files.length).toBeGreaterThan(60)
    for (const f of files) {
      const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as { segments: Seg[]; index?: Entry[] }
      if (!j.index?.length) continue
      const starts = new Set(j.segments.map((s) => s.start))
      for (const e of j.index) {
        expect(e.times.length, `${f} ${e.term}`).toBeGreaterThan(0)
        expect([...e.times].sort((a, b) => a - b), `${f} ${e.term}`).toEqual(e.times)
        for (const t of e.times) expect(starts.has(t), `${f} ${e.term} ${t}`).toBe(true)
      }
      expect(fillIndex(j.index, j.segments), f).toEqual(j.index)
    }
  })
})
