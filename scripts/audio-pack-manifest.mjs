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
const version = crypto.createHash('sha1').update(raw).digest('hex').slice(0, 12)
const packs = []
for (const kind of ['w', 's', 'wm', 'sm']) {
  const zip = path.join(dist, 'audio-pack', `${kind}.zip`)
  if (!fs.existsSync(zip)) continue
  packs.push({ kind, bytes: fs.statSync(zip).size, files: (index[kind] ?? []).length })
}
fs.writeFileSync(path.join(dist, 'audio-pack', 'manifest.json'), JSON.stringify({ version, packs }))
console.log('audio-pack', version, packs.map((p) => `${p.kind} ${(p.bytes / 1e6).toFixed(1)}MB ${p.files}개`).join(' · '))
