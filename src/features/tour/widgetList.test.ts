import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { WIDGETS } from './widgetList'

const root = path.resolve(__dirname, '../../..')
const app = path.join(root, 'android/app/src/main')
const pkg = path.join(app, 'java/io/github/khuvdmingu/duo')
const java = readFileSync(path.join(pkg, 'WidgetBridgePlugin.java'), 'utf8')
const manifest = readFileSync(path.join(app, 'AndroidManifest.xml'), 'utf8')

describe('위젯 놓기 목록', () => {
  const inJava = Object.fromEntries([...java.matchAll(/\{"(\w+)", (\w+)\.class\}/g)].map((m) => [m[1], m[2]]))

  it('앱 목록과 안드로이드 쪽 이름이 같고, 빠진 위젯이 없다', () => {
    expect(WIDGETS.map((w) => w.name).sort()).toEqual(Object.keys(inJava).sort())
    const receivers = [...manifest.matchAll(/<receiver\s+android:name="\.(DuoWidget\w+)"/g)].map((m) => m[1])
    expect(Object.values(inJava).sort()).toEqual(receivers.sort())
  })
  it('적어 둔 처음 크기가 위젯 정보와 같다', () => {
    for (const w of WIDGETS) {
      const block = manifest.slice(manifest.indexOf(`android:name=".${inJava[w.name]}"`))
      const xml = path.join(app, 'res/xml', `${/@xml\/(\w+)/.exec(block)![1]}.xml`)
      expect(existsSync(xml), w.name).toBe(true)
      const info = readFileSync(xml, 'utf8')
      const n = (k: string) => Number(new RegExp(`targetCell${k}="(\\d+)"`).exec(info)![1])
      expect([w.name, n('Width'), n('Height')]).toEqual([w.name, ...w.size])
    }
  })
  it('글 규칙: 가운뎃점이 없고 「요」로 끝난다', () => {
    for (const w of WIDGETS) {
      expect(w.title + w.text).not.toMatch(/·|당신/)
      expect(w.text).toMatch(/요\.$/)
    }
  })
})
