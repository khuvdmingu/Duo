// 미리 만든 발음 음성 목록 만들기: public/audio/{w,s}/*.ogg → public/audio/index.json
//   node scripts/audio-index.mjs [음성 폴더]   (음성 폴더를 주면 거기 out/w·out/s 에서 새 파일을 먼저 복사)
// 음성 만들기는 work/duo-assets/tts/gen.mjs (Kokoro-82M). 파일 이름 = src/speech/audioKey.ts 해시.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const AUDIO = path.join(ROOT, 'public', 'audio')
const src = process.argv[2]
const index = {}
// w·s = 여자(af_heart), wm·sm = 남자(am_michael, 12/7), k = 한국어 뜻 · 예문 해석(Supertonic 3, 12/9 F3 → 12/12 F1). 있는 폴더만
// x·xm = 영어 덧붙임(연어·영영 풀이·쉬운 단어 예문·새 지문, 12/11) — s·sm 묶음을 다시 받지 않게 따로
// y·ym = 그 뒤에 더한 문장과, 소리가 둘인 단어를 바로잡은 문장 (2027-01-02, 목록은 scripts/audio-missing.mjs)
for (const kind of ['w', 's', 'wm', 'sm', 'k', 'x', 'xm', 'y', 'ym']) {
  const dir = path.join(AUDIO, kind)
  fs.mkdirSync(dir, { recursive: true })
  if (src) {
    const from = path.join(src, 'out', kind)
    let n = 0
    if (fs.existsSync(from))
      for (const f of fs.readdirSync(from))
        if (f.endsWith('.ogg') && !fs.existsSync(path.join(dir, f))) {
          fs.copyFileSync(path.join(from, f), path.join(dir, f))
          n++
        }
    console.log(`${kind}: 새로 ${n}개 복사`)
  }
  index[kind] = fs.readdirSync(dir).filter((f) => f.endsWith('.ogg')).map((f) => f.slice(0, -4)).sort()
  if (!index[kind].length) {
    delete index[kind]
    fs.rmdirSync(dir)
  }
}
fs.writeFileSync(path.join(AUDIO, 'index.json'), JSON.stringify(index))
const size = (k) => fs.readdirSync(path.join(AUDIO, k)).reduce((s, f) => s + fs.statSync(path.join(AUDIO, k, f)).size, 0)
for (const k of Object.keys(index)) console.log(`${k}: ${index[k].length}개 (${(size(k) / 1e6).toFixed(1)}MB)`)
