// 발음 음성 묶음 목록: <dist>/audio-pack/manifest.json (Pages 빌드에서 zip 을 만든 뒤 부른다, .github/workflows/pages.yml)
//   node scripts/audio-pack-manifest.mjs dist
// version = audio/index.json 의 해시 → 음성이 바뀌면 앱이 「새로 받기」를 권한다 (src/native/audioPack.ts)
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const dist = process.argv[2] ?? 'dist'
const idxFile = path.join(dist, 'audio', 'index.json')
const raw = fs.readFileSync(idxFile)
const index = JSON.parse(raw.toString('utf8'))
// 영어 묶음 version 은 예전과 같은 셈(w·s·wm·sm 만 그 차례로 JSON) → 한국어 묶음(k)을 더해도 받아 둔 영어 묶음을 다시 받지 않는다 (12/9)
const EN = ['w', 's', 'wm', 'sm']
const enIndex = Object.fromEntries(EN.filter((k) => index[k]).map((k) => [k, index[k]]))
const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12)
const version = Object.keys(index).every((k) => EN.includes(k)) ? hash(raw) : hash(JSON.stringify(enIndex))
// 같은 글을 새 목소리로 다시 만들면 파일 이름(글 해시)이 그대로라 목록만으론 판이 안 바뀐다 → 목소리 표식을 섞는다
// k: 12/9 Supertonic F3 → 12/12 F1 (사용자 「여자 목소리가 너무 낮다」). 목소리를 또 바꾸면 여기 표식만 바꾸면 폰이 그 묶음만 다시 받는다
const VOICE = { k: 'F1' }
const packs = []
// k·x·xm 은 묶음마다 따로 판을 센다 (x·xm = 연어·풀이·새 예문, 12/11)
for (const kind of [...EN, 'k', 'x', 'xm', 'y', 'ym']) {
  const zip = path.join(dist, 'audio-pack', `${kind}.zip`)
  if (!fs.existsSync(zip)) continue
  packs.push({ kind, bytes: fs.statSync(zip).size, files: (index[kind] ?? []).length, version: EN.includes(kind) ? version : hash(JSON.stringify(index[kind] ?? []) + (VOICE[kind] ? `|${VOICE[kind]}` : '')) })
}
fs.writeFileSync(path.join(dist, 'audio-pack', 'manifest.json'), JSON.stringify({ version, packs }))
console.log('audio-pack', version, packs.map((p) => `${p.kind} ${(p.bytes / 1e6).toFixed(1)}MB ${p.files}개`).join(' · '))
