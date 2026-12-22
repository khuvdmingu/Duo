import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { APP_ICONS } from './widget'

/* 앱 아이콘은 네 군데(설정 목록, AndroidManifest 별칭, WidgetBridgePlugin 목록, 그림 자원)가 맞아야 한다. 하나라도 빠지면 고르는 순간 아이콘이 사라진다 */
const root = path.resolve(__dirname, '../..')
const main = path.join(root, 'android/app/src/main')
const manifest = readFileSync(path.join(main, 'AndroidManifest.xml'), 'utf8')
const java = readFileSync(path.join(main, 'java/io/github/khuvdmingu/duo/WidgetBridgePlugin.java'), 'utf8')
const ids: string[] = APP_ICONS.map((x) => x.id)
const cls = (id: string) => `Icon${id[0].toUpperCase()}${id.slice(1)}`

describe('앱 아이콘', () => {
  it('설정 목록, 별칭, 네이티브 목록이 같다', () => {
    const all = /String\[\] all = \{([^}]*)\}/.exec(java)![1]
    expect([...all.matchAll(/"(\w+)"/g)].map((m) => m[1]).sort()).toEqual([...ids].sort())
    expect([...manifest.matchAll(/android:name="\.(Icon\w+)"/g)].map((m) => m[1]).sort()).toEqual(ids.map(cls).sort())
  })
  it('처음에 켜진 별칭은 하나뿐이다', () => {
    const on = [...manifest.matchAll(/<activity-alias[\s\S]*?<\/activity-alias>/g)].filter((m) => m[0].includes('android:enabled="true"'))
    expect(on).toHaveLength(1)
    expect(on[0][0]).toContain('.IconKiwi1')
  })
  it('그림과 바탕색이 다 있다', () => {
    const colors = ['ic_launcher_background.xml', 'ic_launcher_colors.xml'].map((f) => readFileSync(path.join(main, 'res/values', f), 'utf8')).join('\n')
    for (const id of ids) {
      expect(existsSync(path.join(root, `public/icons/${id}.webp`)), id).toBe(true)
      for (const d of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'])
        for (const s of ['', '_round', '_foreground']) expect(existsSync(path.join(main, `res/mipmap-${d}/ic_launcher_${id}${s}.png`)), `${id} ${d}${s}`).toBe(true)
      for (const s of ['', '_round']) {
        const xml = readFileSync(path.join(main, `res/mipmap-anydpi-v26/ic_launcher_${id}${s}.xml`), 'utf8')
        expect(colors).toContain(`name="${/@color\/(\w+)/.exec(xml)![1]}"`)
        expect(xml).toContain(`@mipmap/ic_launcher_${id}_foreground`)
      }
      // 알림 안 큰 그림은 클라드 아이콘만 (reminder.ts notifyIcons)
      if (id.startsWith('clawd')) expect(existsSync(path.join(main, `res/drawable-nodpi/notif_${id}.png`)), id).toBe(true)
    }
  })
})
