import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { audioKey } from '@/speech/audioKey'
import { FRAMES, GROUPS, ITEMS, VOICES, plain, split } from './data'

const pub = path.resolve(__dirname, '../../../public')

describe('사진 보고 말하기 자료', () => {
  it('그림마다 답 틀 수만큼 문장이 있고, 문장마다 틀로 시작한다', () => {
    for (const it of ITEMS) {
      expect(it.lines.length, it.id).toBe(FRAMES.length)
      for (const l of it.lines) expect(split(l.en).frame, l.en).not.toBe('')
    }
  })
  it('그림과 음성 파일이 다 있다', () => {
    for (const it of ITEMS) {
      expect(existsSync(path.join(pub, it.img)), it.img).toBe(true)
      for (const v of VOICES) for (const l of it.lines) expect(existsSync(path.join(pub, 'speak', v, `${audioKey(plain(l.en))}.ogg`)), `${v} ${l.en}`).toBe(true)
    }
  })
  it('화면 글에 가운뎃점이 없다', () => {
    const src = readFileSync(path.join(__dirname, 'speakData.json'), 'utf8')
    expect(src).not.toContain('·')
  })
  // 12/26: 사진 32장을 더하며 목록을 갈래로 묶었다
  it('그림마다 갈래가 있고, 빈 갈래가 없다', () => {
    for (const it of ITEMS) expect(GROUPS, it.id).toContain(it.group)
    for (const g of GROUPS) expect(ITEMS.some((x) => x.group === g), g).toBe(true)
  })
  it('id 와 문장이 겹치지 않는다 (같은 문장은 같은 음성 파일을 쓴다)', () => {
    expect(new Set(ITEMS.map((x) => x.id)).size).toBe(ITEMS.length)
    const all = ITEMS.flatMap((x) => x.lines.map((l) => plain(l.en)))
    expect(new Set(all).size).toBe(all.length)
  })
  it('영어 문장은 마침표로, 풀이는 「요.」로 끝난다', () => {
    for (const it of ITEMS)
      for (const l of it.lines) {
        expect(l.en, it.id).toMatch(/[a-z]\.$/)
        expect(l.ko, it.id).toMatch(/요\.$/)
      }
  })
  it('public/img/speak 에 안 쓰는 그림이 없다', () => {
    const used = new Set(ITEMS.map((x) => x.img))
    for (const f of readdirSync(path.join(pub, 'img/speak'))) expect(used.has(`img/speak/${f}`), f).toBe(true)
  })
  // 문장을 고치면 파일 이름(글의 해시)이 바뀌어 옛 음성이 남는다. 남으면 APK 만 커진다
  it('public/speak 에 안 쓰는 음성이 없다', () => {
    const used = new Set(ITEMS.flatMap((x) => x.lines.map((l) => `${audioKey(plain(l.en))}.ogg`)))
    for (const v of VOICES) for (const f of readdirSync(path.join(pub, 'speak', v))) expect(used.has(f), `${v}/${f}`).toBe(true)
  })
  it('안드로이드에 마이크 권한 둘이 있다 (없으면 WebView 가 녹음을 막는다)', () => {
    const m = readFileSync(path.resolve(pub, '../android/app/src/main/AndroidManifest.xml'), 'utf8')
    for (const p of ['RECORD_AUDIO', 'MODIFY_AUDIO_SETTINGS']) expect(m).toContain(`android.permission.${p}"`)
  })
})
