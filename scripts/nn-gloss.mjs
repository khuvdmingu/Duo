// 가까운 단어(nn) 다시 만들기 — 뜻풀이로 (12/10 R4, 사용자 결정 ⑫: B1~C1 먼저)
//
// 지금 nn 은 「단어 (품사): 대표 뜻 예문」으로 임베딩해서 예문 속 낱말이 끌려온다(abandon → snow, prefer → tea).
// B1~C1 은 lexicon 에 영어 한 줄 뜻풀이(scene.meaning)가 있어 「단어 (품사): 뜻풀이」로 다시 임베딩한다.
// - 이웃은 같은 품사만, 같은 표제어·같은 어원(family)은 빼고, 유사도 문턱(--min, 기본 0.45) 넘는 것 중 3개까지
//   (보기·「비슷한 뜻」 견주기에 쓰는 이웃이라 품사가 다르면 문법만으로 지워진다)
// - 이웃 후보도 뜻풀이가 있는 단어(B1~C1)끼리만 — 예문 글과 뜻풀이 글은 임베딩 공간이 달라 섞으면 안 된다
// - 뜻풀이가 없는 단어(A1·A2 1,760개 등)의 nn 과 묶음(c)은 그대로 둔다. A1·A2 뜻풀이는 나중 (결정 ⑫)
//
// 필요한 것(이 PC): clusters-refresh.mjs 와 같다 (work/duo-assets 의 transformers + MiniLM, 내려받기 없음)
// 실행:  node scripts/nn-gloss.mjs --dry     바뀌는 수·표본만
//        node scripts/nn-gloss.mjs           data/lexicon/clusters.json 의 nn 을 고친다 (그다음 build-words)
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { readLexicon } from './lexicon-lib.mjs'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const ASSETS = process.env.DUO_ASSETS ?? path.join(ROOT, '..', 'duo-assets')
const DRY = process.argv.includes('--dry')
const MIN = Number(process.argv[process.argv.indexOf('--min') + 1] || 0) || 0.45
const LEVELS = new Set(['B1', 'B2', 'C1'])
const D = 384

const req = createRequire(path.join(ASSETS, 'tts', 'package.json'))
const tf = await import(pathToFileURL(req.resolve('@huggingface/transformers')).href)
const { pipeline, env } = tf.pipeline ? tf : tf.default
env.cacheDir = path.join(ASSETS, 'clusters', 'models')
env.allowRemoteModels = false

const CF = path.join(ROOT, 'data', 'lexicon', 'clusters.json')
const C = JSON.parse(fs.readFileSync(CF, 'utf8'))
const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'data', 'oxford.generated.json'), 'utf8')).words
const lex = readLexicon()
const byId = new Map(app.map((w) => [w.id, w]))
const POS = { n: 'noun', v: 'verb', adj: 'adjective', adv: 'adverb', prep: 'preposition', conj: 'conjunction', pron: 'pronoun', det: 'determiner', num: 'number', exclam: 'exclamation' }
const lemmaOf = (id) => id.split('#')[0]

const ids = Object.keys(C.words).filter((id) => {
  const w = byId.get(id)
  return w && LEVELS.has(w.level) && typeof lex.get(id)?.scene?.meaning === 'string' && lex.get(id).scene.meaning.trim()
})
const posOf = (id) => (byId.get(id)?.pos ?? [])[0]
const texts = ids.map((id) => `${byId.get(id).lemma} (${POS[posOf(id)] || posOf(id)}): ${lex.get(id).scene.meaning.trim()}`)
console.log(`뜻풀이가 있는 B1~C1 ${ids.length}개 · 문턱 ${MIN}`)

const fe = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', { dtype: 'fp32' })
const N = ids.length
const X = new Float32Array(N * D)
const t0 = Date.now()
for (let i = 0; i < N; i += 64) {
  const out = await fe(texts.slice(i, i + 64), { pooling: 'mean', normalize: true })
  X.set(out.data, i * D)
}
console.log(`임베딩 ${((Date.now() - t0) / 1000).toFixed(0)}s`)
const dot = (a, b) => {
  let s = 0
  for (let d = 0; d < D; d++) s += X[a * D + d] * X[b * D + d]
  return s
}

const famOf = (id) => new Set(lex.get(id)?.family ?? [])
const nn = ids.map((id, i) => {
  const fam = famOf(id)
  const top = []
  for (let j = 0; j < N; j++) {
    const o = ids[j]
    if (j === i || lemmaOf(o) === lemmaOf(id) || posOf(o) !== posOf(id) || fam.has(lemmaOf(o)) || famOf(o).has(lemmaOf(id))) continue
    const s = dot(i, j)
    if (s < MIN) continue
    top.push({ o, s })
  }
  top.sort((a, b) => b.s - a.s)
  const out = []
  for (const t of top) if (out.length < 3 && !out.some((x) => lemmaOf(x) === lemmaOf(t.o))) out.push(t.o)
  return out
})

const changed = ids.filter((id, i) => nn[i].join() !== (C.words[id].nn ?? []).join()).length
const empty = nn.filter((x) => !x.length).length
console.log(`가까운 단어가 바뀐 단어 ${changed}개 · 문턱을 못 넘어 이웃이 없는 단어 ${empty}개 (이웃이 없으면 보기는 같은 묶음·같은 품사에서 고른다)`)
const ko = (id) => (byId.get(id)?.senses?.[0]?.ko ?? '').split(/[,;]/)[0].trim()
for (const id of ['abandon#v', 'prefer#v', 'appointment#n', 'expensive#adj', 'consolidate#v', 'interval#n', 'reluctant#adj', 'crucial#adj'].filter((x) => ids.includes(x))) {
  const i = ids.indexOf(id)
  console.log(`${id}(${ko(id)}): ${(C.words[id].nn ?? []).map(lemmaOf).join(',')} → ${nn[i].map((x) => `${lemmaOf(x)}(${ko(x)})`).join(', ')}`)
}
if (DRY) process.exit(0)

ids.forEach((id, i) => (C.words[id] = { ...C.words[id], nn: nn[i] }))
const model = String(C.model ?? '').replace(/ · 뜻풀이 nn \(12\/10\)$/, '') + ' · 뜻풀이 nn (12/10)'
const { words, ...rest } = C
const head = JSON.stringify({ ...rest, model }).slice(0, -1)
const body = Object.entries(words)
  .map(([id, v]) => `${JSON.stringify(id)}:${JSON.stringify(v)}`)
  .join(',\n')
fs.writeFileSync(CF, `${head},"words":{\n${body}\n}}\n`)
JSON.parse(fs.readFileSync(CF, 'utf8'))
console.log(`→ ${path.relative(ROOT, CF)} (${fs.statSync(CF).size} bytes)`)
