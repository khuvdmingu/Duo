// 미리 만든 음성이 없는 영어 글 찾기: 단어, 예문, 연어, 영영 풀이, 지문 (2027-01-02)
//   node scripts/audio-missing.mjs             → 몇 개가 비었는지
//   node scripts/audio-missing.mjs 목록.json   → [{key, text, kind}] 도 적는다
// 목록으로 만들기: work/duo-assets/tts 에서 LIST=목록.json KIND=y node gen.mjs list (남자는 VOICE=am_michael SUF=m)
// 예문을 더하거나 고치면 글이 달라져 음성이 없어진다 (폰 기본 목소리로 읽는다). 내보내기 전에 한 번 돌려 본다
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const at = (...p) => path.join(ROOT, ...p)
// 이름 셈은 src/speech/audioKey.ts 하나만 쓴다 (타입은 node 가 떼고 읽는다)
const { audioKey } = await import('../src/speech/audioKey.ts')
const index = JSON.parse(fs.readFileSync(at('public/audio/index.json'), 'utf8'))
const files = (dir) => fs.readdirSync(at('public/voice-fix', dir)).map((f) => f.slice(0, -4))
const have = {
  여자: new Set([...['w', 's', 'x', 'y'].flatMap((k) => index[k] ?? []), ...files('f')]),
  남자: new Set([...['wm', 'sm', 'xm', 'ym'].flatMap((k) => index[k] ?? []), ...files('fm')]),
}
// 앱이 읽는 글과 같게: [단어|풀이] 와 [단어] → 단어 (readings.ts plainText, markTarget.ts plainExample)
const plain = (t) => t.replace(/\[([^\]|]+)(\|[^\]]+)?\]/g, '$1').trim()

const texts = new Map()
const add = (kind, t) => t && texts.set(audioKey(plain(t)), { text: plain(t), kind })
for (const line of fs.readFileSync(at('data/lexicon/words.jsonl'), 'utf8').split('\n')) {
  if (!line.trim()) continue
  const w = JSON.parse(line)
  if (w.senses?.length) add('단어', w.lemma)
  for (const e of w.examples ?? []) add('예문', e.en)
  for (const c of w.collocations ?? []) add('연어', c.en)
  add('풀이', w.definition)
}
for (const f of fs.readdirSync(at('src/data')).filter((f) => /^readings[^.]*\.ts$/.test(f)))
  for (const m of fs.readFileSync(at('src/data', f), 'utf8').matchAll(/\ben:\s*(['"`])((?:\\.|(?!\1).)*)\1/g)) add('지문', m[2].replace(/\\(.)/g, '$1'))

const missing = [...texts].filter(([k]) => !have.여자.has(k) || !have.남자.has(k)).map(([key, x]) => ({ key, ...x }))
const count = {}
for (const x of missing) count[x.kind] = (count[x.kind] ?? 0) + 1
console.log(`글 ${texts.size}개 가운데 음성 없는 글 ${missing.length}개`, count)
for (const x of missing.slice(0, 5)) console.log(' ', x.kind, x.text)
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(missing, null, 0))
