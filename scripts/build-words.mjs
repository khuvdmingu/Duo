// 단어 데이터 만들기: Oxford 목록(수준·품사) + 우리 한글 뜻·예문(data/content/*.tsv)
//   → src/data/oxford.generated.json (저장소에 넣지 않음, 빌드할 때마다 만든다)
//
// Oxford 의 수준 분류는 저장소에 넣지 않는다. PDF 가 없으면 공식 사이트에서 받아
// pdf.js(scripts/pdf-to-text.mjs) 로 글자를 읽고 scripts/parse_oxford.py 로 뽑는다.
// pdftotext 는 Xpdf/Poppler 판마다 결과가 달라(빌드 서버에서 단어가 덜 뽑혔음) 쓰지 않는다.
//
// 실행: node scripts/build-words.mjs            앱용 파일 만들기
//       node scripts/build-words.mjs --todo N   뜻이 없는 목표 단어를 N 개씩 나눠 data/todo/ 에 쓰기
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import wordListPath from 'word-list'
import { pdfToText } from './pdf-to-text.mjs'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const RAW = path.join(ROOT, 'data', 'raw', 'oxford')
const CONTENT = path.join(ROOT, 'data', 'content')
const OUT = path.join(ROOT, 'src', 'data', 'oxford.generated.json')
const PDF_BASE = 'https://www.oxfordlearnersdictionaries.com/external/pdf/wordlists/oxford-3000-5000/'
const PDFS = { 3000: 'The_Oxford_3000_by_CEFR_level.pdf', 5000: 'The_Oxford_5000_by_CEFR_level.pdf' }
const GOAL_LEVELS = ['B2', 'C1']

function which(cmds) {
  for (const c of cmds) {
    try {
      execFileSync(c, ['--version'], { stdio: 'ignore' })
      return c
    } catch {}
  }
  return null
}

async function ensureOxford() {
  const json = path.join(RAW, 'oxford.json')
  if (fs.existsSync(json)) return JSON.parse(fs.readFileSync(json, 'utf8'))
  const py = which(['python3', 'python'])
  if (!py) {
    console.warn('[build-words] python 이 없어 Oxford 목록 없이 만듭니다 (시작용 단어만).')
    return []
  }
  fs.mkdirSync(RAW, { recursive: true })
  const txt = {}
  for (const [k, f] of Object.entries(PDFS)) {
    const pdf = path.join(RAW, f)
    if (!fs.existsSync(pdf)) {
      const res = await fetch(PDF_BASE + f, { headers: { 'User-Agent': 'Mozilla/5.0' } })
      if (!res.ok) throw new Error(`Oxford PDF 받기 실패 ${res.status}: ${f}`)
      fs.writeFileSync(pdf, Buffer.from(await res.arrayBuffer()))
    }
    txt[k] = pdf.replace(/\.pdf$/, '.pdfjs.txt')
    fs.writeFileSync(txt[k], await pdfToText(pdf))
  }
  const out = execFileSync(py, ['-I', path.join(ROOT, 'scripts', 'parse_oxford.py'), txt[3000], txt[5000], wordListPath], {
    maxBuffer: 64 * 1024 * 1024,
  })
  fs.writeFileSync(json, out)
  return JSON.parse(out.toString('utf8'))
}

export function wordId(r) {
  return `${r.lemma}#${r.pos[0]}${r.note ? '#' + r.note : ''}`
}

/** data/content/*.tsv : id|뜻(;로 나눔, 다른 품사는 n: 등)|예문([목표])|예문 해석 */
function loadContent() {
  const map = new Map()
  if (!fs.existsSync(CONTENT)) return map
  for (const f of fs.readdirSync(CONTENT).filter((f) => f.endsWith('.tsv')).sort()) {
    for (const line of fs.readFileSync(path.join(CONTENT, f), 'utf8').split(/\r?\n/)) {
      if (!line.trim() || line.startsWith('#')) continue
      const [id, senses, example, exampleKo] = line.split('|').map((s) => s?.trim())
      if (id && senses) map.set(id, { senses, example: example || '', exampleKo: exampleKo || '' })
    }
  }
  return map
}

function seedIds() {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'data', 'seed.ts'), 'utf8')
  return new Set([...src.matchAll(/^([a-zA-Z' -]+)\|([a-z]+)\|/gm)].map((m) => `${m[1]}#${m[2]}`))
}

// 같은 수준 안에서는 알파벳 순이 아니라 고르게 섞인 순서로 (비슷한 철자가 몰리지 않게)
function hashRank(s) {
  let h = 2166136261
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return (h >>> 0) % 100000
}

const rows = await ensureOxford()
// 빌드 서버(CI)에서는 Oxford 단어가 제대로 뽑혔는지 확인하고, 아니면 멈춘다 (단어 없는 앱이 나가지 않게)
if (process.env.CI && rows.length < 5000) {
  console.error(`[build-words] Oxford 단어가 ${rows.length}개뿐입니다. PDF 받기나 뽑기에 문제가 있습니다.`)
  process.exit(1)
}
const content = loadContent()
const seen = new Map()
for (const r of rows) {
  const id = wordId(r)
  const prev = seen.get(id)
  if (prev) {
    prev.pos = [...new Set([...prev.pos, ...r.pos])]
    continue
  }
  seen.set(id, { id, lemma: r.lemma, pos: r.pos, level: r.level, list: r.list, note: r.note || undefined, rank: hashRank(id) })
}
// Oxford PDF 자체의 오타 바로잡기 (id 는 그대로 두고 보이는 품사만)
const POS_FIX = { 'diplomatic#n': ['adj'] }
for (const [id, pos] of Object.entries(POS_FIX)) if (seen.has(id)) seen.get(id).pos = pos

const words = [...seen.values()].map((w) => {
  const c = content.get(w.id)
  return c ? { ...w, senses: c.senses, example: c.example, exampleKo: c.exampleKo } : w
})

const todoArg = process.argv.indexOf('--todo')
if (todoArg > 0) {
  const per = Number(process.argv[todoArg + 1] || 400)
  const skip = seedIds()
  const todo = words.filter((w) => GOAL_LEVELS.includes(w.level) && !w.senses && !skip.has(w.id))
  const dir = path.join(ROOT, 'data', 'todo')
  fs.rmSync(dir, { recursive: true, force: true })
  fs.mkdirSync(dir, { recursive: true })
  for (let i = 0; i * per < todo.length; i++) {
    const part = todo.slice(i * per, (i + 1) * per)
    fs.writeFileSync(
      path.join(dir, `part-${String(i + 1).padStart(2, '0')}.txt`),
      part.map((w) => `${w.id}\t${w.pos.join(',')}\t${w.level}${w.note ? `\t(${w.note})` : ''}`).join('\n') + '\n',
    )
  }
  console.log(`[build-words] 뜻이 없는 목표 단어 ${todo.length}개를 ${Math.ceil(todo.length / per)}개 파일로 나눔 → data/todo/`)
  process.exit(0)
}

const version = `${words.length}-${content.size}-${hashRank(JSON.stringify(words.map((w) => w.id + (w.senses ?? '') + (w.example ?? ''))))}`
fs.writeFileSync(OUT, JSON.stringify({ version, words }))
const withContent = words.filter((w) => w.senses).length
console.log(`[build-words] 단어 ${words.length}개 (뜻 있음 ${withContent}개) → src/data/oxford.generated.json`)
