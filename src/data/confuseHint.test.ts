import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { BOTH_FIT } from './confuseHint'

const root = path.resolve(__dirname, '../..')

describe('헷갈리는 철자: 해석을 먼저 보여 줄 단어 목록', () => {
  it('목록의 단어는 모두 앱 단어 자료에 있고, 품사가 같은 헷갈리는 짝이 있다 (없으면 목록에서 뺄 때가 된 것)', () => {
    // 앱 단어 파일(src/data/oxford.generated.json)은 빌드가 만든다: pnpm test 가 먼저 만든다 (pairArt.test.ts 와 같다)
    type W = { id: string; pos: string[]; conf?: string[] }
    const { words } = JSON.parse(readFileSync(path.join(root, 'src/data/oxford.generated.json'), 'utf8')) as { words: W[] }
    const byId = new Map(words.map((w) => [w.id, w]))
    const bad = [...BOTH_FIT].filter((id) => {
      const w = byId.get(id)
      return !w || !(w.conf ?? []).some((c) => byId.get(c)?.pos[0] === w.pos[0])
    })
    expect(bad).toEqual([])
  })
})
