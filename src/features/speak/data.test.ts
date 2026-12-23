import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { audioKey } from '@/speech/audioKey'
import { FRAMES, ITEMS, VOICES, plain, split } from './data'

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
  it('안드로이드에 마이크 권한 둘이 있다 (없으면 WebView 가 녹음을 막는다)', () => {
    const m = readFileSync(path.resolve(pub, '../android/app/src/main/AndroidManifest.xml'), 'utf8')
    for (const p of ['RECORD_AUDIO', 'MODIFY_AUDIO_SETTINGS']) expect(m).toContain(`android.permission.${p}"`)
  })
})
