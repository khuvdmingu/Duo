// 의미 묶음 다시 맞추기 (12/9, 인계 문서 C4 의 4): 임베딩 글을 「단어 (품사): 대표 뜻 예문」으로 바꿔 다시 셈한다.
//
// 처음 묶음(work/duo-assets/clusters)은 글이 「boss (noun)」처럼 단어와 품사뿐이라 뜻이 여럿인 단어가 대표 뜻과 다른 묶음에
// 가거나 가까운 단어(nn)에 엉뚱한 짝이 섞였다. 예문마다 뜻 번호(s, D2)가 생겼으니 대표 뜻 예문으로 다시 임베딩한다.
// 묶음 이름(한글 159개)을 그대로 쓰려고 처음부터 다시 나누지 않고: 지금 묶음의 새 중심을 셈해 → 단어마다 가장 가까운 중심으로
// 한 번 옮기고(k-means 한 걸음) → 가까운 단어 3개를 새 임베딩으로 다시 고른다. 묶음 대표 단어(reps)도 새로.
//
// 필요한 것(이 PC): work/duo-assets/tts 의 @huggingface/transformers, work/duo-assets/clusters/models 의 MiniLM (내려받기 없음)
// 실행:  node scripts/clusters-refresh.mjs            (data/lexicon/clusters.json 을 고친다, 먼저 build-words 를 돌려 둘 것)
//        node scripts/clusters-refresh.mjs --dry      (바꾸지 않고 바뀌는 수와 표본만)
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { readLexicon } from './lexicon-lib.mjs'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const ASSETS = process.env.DUO_ASSETS ?? path.join(ROOT, '..', 'duo-assets')
const DRY = process.argv.includes('--dry')
const D = 384

const req = createRequire(path.join(ASSETS, 'tts', 'package.json'))
const tf = await import(pathToFileURL(req.resolve('@huggingface/transformers')).href)
const { pipeline, env } = tf.pipeline ? tf : tf.default
env.cacheDir = path.join(ASSETS, 'clusters', 'models')
env.allowRemoteModels = false // 이미 받아 둔 모델만

const CF = path.join(ROOT, 'data', 'lexicon', 'clusters.json')
const C = JSON.parse(fs.readFileSync(CF, 'utf8'))
const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'data', 'oxford.generated.json'), 'utf8')).words
const lex = readLexicon()
const ids = Object.keys(C.words)
const byId = new Map(app.map((w) => [w.id, w]))
const POS = { n: 'noun', v: 'verb', adj: 'adjective', adv: 'adverb', prep: 'preposition', conj: 'conjunction', pron: 'pronoun', det: 'determiner', num: 'number', exclam: 'exclamation' }

// 글: 단어 (품사): 대표 뜻 예문 — 예문이 없으면 영어 유의어 몇 개로 뜻을 붙잡는다
let withEx = 0
const texts = ids.map((id) => {
  const w = byId.get(id)
  const r = lex.get(id)
  const pos = (w?.pos ?? r?.pos ?? []).map((p) => POS[p] || p).join('/')
  const lemma = w?.lemma ?? id.split('#')[0]
  const ex = (r?.examples ?? []).find((e) => (e.s ?? 0) === 0)
  if (ex) {
    withEx++
    return `${lemma} (${pos}): ${ex.en.replace(/[[\]]/g, '')}`
  }
  const syn = (r?.synonyms ?? []).slice(0, 3)
  return syn.length ? `${lemma} (${pos}), like ${syn.join(', ')}` : `${lemma} (${pos})`
})
console.log(`글 ${texts.length}개 (대표 뜻 예문 ${withEx}개)`)

const fe = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', { dtype: 'fp32' })
const N = texts.length
const X = new Float32Array(N * D)
const t0 = Date.now()
for (let i = 0; i < N; i += 64) {
  const out = await fe(texts.slice(i, i + 64), { pooling: 'mean', normalize: true })
  X.set(out.data, i * D)
  if ((i / 64) % 20 === 0) console.log(`임베딩 ${i}/${N} ${((Date.now() - t0) / 1000).toFixed(0)}s`)
}
const dot = (a, b) => {
  let s = 0
  for (let d = 0; d < D; d++) s += X[a * D + d] * X[b * D + d]
  return s
}

// 지금 묶음의 새 중심 → 가장 가까운 중심으로 한 번 옮기기
const K = C.k
const cent = new Float32Array(K * D)
ids.forEach((id, i) => {
  const k = C.words[id].c
  for (let d = 0; d < D; d++) cent[k * D + d] += X[i * D + d]
})
for (let k = 0; k < K; k++) {
  let n = 0
  for (let d = 0; d < D; d++) n += cent[k * D + d] ** 2
  n = Math.sqrt(n) || 1
  for (let d = 0; d < D; d++) cent[k * D + d] /= n
}
const sim = (i, k) => {
  let s = 0
  for (let d = 0; d < D; d++) s += X[i * D + d] * cent[k * D + d]
  return s
}
const newC = ids.map((_, i) => {
  let best = -2
  let bk = 0
  for (let k = 0; k < K; k++) {
    const s = sim(i, k)
    if (s > best) [best, bk] = [s, k]
  }
  return bk
})
// 묶음이 너무 작아지면(5개 밑) 그 묶음 단어는 원래 자리에 둔다 (이름이 붙은 묶음을 비우지 않게)
const size = new Array(K).fill(0)
newC.forEach((k) => size[k]++)
for (let k = 0; k < K; k++) if (size[k] < 5) ids.forEach((id, i) => C.words[id].c === k && (newC[i] = k))

// 가까운 단어 3개 (자기 자신·같은 표제어 빼고, 표제어가 겹치지 않게 — plant#n·plant#v 가 둘 다 들어가지 않게)
const lemmaOf = (id) => id.split('#')[0]
const nn = ids.map((id, i) => {
  const top = []
  for (let j = 0; j < N; j++) {
    if (j === i || lemmaOf(ids[j]) === lemmaOf(id)) continue
    const s = dot(i, j)
    if (top.length < 8 || s > top[7].s) {
      top.push({ j, s })
      top.sort((a, b) => b.s - a.s)
      if (top.length > 8) top.pop()
    }
  }
  const out = []
  for (const t of top) if (out.length < 3 && !out.some((x) => lemmaOf(x) === lemmaOf(ids[t.j]))) out.push(ids[t.j])
  return out
})
console.log(`이웃 셈 끝 ${((Date.now() - t0) / 1000).toFixed(0)}s`)

// 바뀐 정도와 표본
const moved = ids.filter((id, i) => newC[i] !== C.words[id].c).length
const nnChanged = ids.filter((id, i) => nn[i].join() !== (C.words[id].nn ?? []).join()).length
console.log(`묶음을 옮긴 단어 ${moved}개 · 가까운 단어가 바뀐 단어 ${nnChanged}개 (전체 ${N})`)
const ko = (id) => (byId.get(id)?.senses?.[0]?.ko ?? '').split(/[,;]/)[0].trim()
for (const id of ['bowl#n', 'bank#n', 'spring#n', 'fine#adj', 'match#n', 'scale#n', 'feed#n', 'boss#n', 'consolidate#v', 'interval#n'].filter((x) => C.words[x])) {
  const i = ids.indexOf(id)
  console.log(`${id}(${ko(id)}) 묶음 ${C.labels[C.words[id].c]} → ${C.labels[newC[i]]} | 이웃 ${(C.words[id].nn ?? []).map(lemmaOf).join(',')} → ${nn[i].map((x) => `${lemmaOf(x)}(${ko(x)})`).join(', ')}`)
}
if (process.argv.includes('--show'))
  ids.forEach((id, i) => {
    if (nn[i].join() !== (C.words[id].nn ?? []).join()) console.log(`  ${id}(${ko(id)}): ${(C.words[id].nn ?? []).map(lemmaOf).join(',')} → ${nn[i].map(lemmaOf).join(',')}  ⟨${texts[i].slice(0, 70)}⟩`)
  })
if (DRY) process.exit(0)

// 쓰기 (finalize.mjs 와 같은 모양: 한 줄에 단어 하나)
const reps = {}
for (let k = 0; k < K; k++) {
  const ranked = ids.map((id, i) => ({ id, i })).filter((x) => newC[x.i] === k).map((x) => ({ id: x.id, s: sim(x.i, k) })).sort((a, b) => b.s - a.s)
  const out = []
  for (const r of ranked) {
    const l = lemmaOf(r.id)
    if (!out.includes(l)) out.push(l)
    if (out.length === 3) break
  }
  reps[k] = out.length ? out : C.reps[k]
}
const head = JSON.stringify({ version: 2, model: `${C.model} · 글=단어 (품사): 대표 뜻 예문 (12/9)`, k: K, labels: C.labels, reps }).slice(0, -1)
const body = ids.map((id, i) => `${JSON.stringify(id)}:${JSON.stringify({ c: newC[i], nn: nn[i] })}`).join(',\n')
fs.writeFileSync(CF, `${head},"words":{\n${body}\n}}\n`)
JSON.parse(fs.readFileSync(CF, 'utf8'))
console.log(`→ ${path.relative(ROOT, CF)} (${fs.statSync(CF).size} bytes)`)
