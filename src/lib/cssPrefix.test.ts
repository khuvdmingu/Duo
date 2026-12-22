import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const css = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(path.join(dir, f)).isDirectory() ? css(path.join(dir, f)) : f.endsWith('.css') ? [path.join(dir, f)] : []))

describe('CSS 접두사 차례', () => {
  it('backdrop-filter 는 -webkit- 다음에 쓴다 (먼저 쓰면 빌드가 지워 안드로이드에서 흐림이 빠진다)', () => {
    for (const f of css(path.resolve(__dirname, '..'))) {
      const s = readFileSync(f, 'utf8').replace(/\r\n/g, '\n')
      expect(s, f).not.toMatch(/\n\s*backdrop-filter:[^;]*;\s*-webkit-backdrop-filter:/)
      for (const m of s.matchAll(/-webkit-backdrop-filter:[^;]*;\s*([a-z-]+)/g)) expect(m[1], f).toBe('backdrop-filter')
    }
  })
})
