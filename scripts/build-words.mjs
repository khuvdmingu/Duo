// 단어 데이터 만들기: Oxford 목록(수준·품사) + 우리 단어 원본 DB(data/lexicon/words.jsonl)
//   → src/data/oxford.generated.json (저장소에 넣지 않음, 빌드할 때마다 만든다)
//
// Oxford 의 수준 분류는 저장소에 넣지 않는다. PDF 가 없으면 공식 사이트에서 받아
// pdf.js(scripts/pdf-to-text.mjs) 로 글자를 읽고 scripts/parse_oxford.py 로 뽑는다.
// pdftotext 는 Xpdf/Poppler 판마다 결과가 달라(빌드 서버에서 단어가 덜 뽑혔음) 쓰지 않는다.
//
// 실행: node scripts/build-words.mjs   앱용 파일 만들기
// 빈 칸(뜻·장면)을 채울 단어 뽑기는 scripts/lexicon.mjs todo 로 한다
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import wordListPath from 'word-list'
import { pdfToText } from './pdf-to-text.mjs'
import { readLexicon, validate as validateLexicon } from './lexicon-lib.mjs'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const RAW = path.join(ROOT, 'data', 'raw', 'oxford')
const OUT = path.join(ROOT, 'src', 'data', 'oxford.generated.json')
const PDF_BASE = 'https://www.oxfordlearnersdictionaries.com/external/pdf/wordlists/oxford-3000-5000/'
const PDFS = { 3000: 'The_Oxford_3000_by_CEFR_level.pdf', 5000: 'The_Oxford_5000_by_CEFR_level.pdf' }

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
// 우리 단어 원본 DB (뜻·예문·태그·장면·그림 상태). 형식 문제가 있으면 빌드를 멈춘다
const lexicon = readLexicon()
// 불규칙 변화 (data/lexicon/irregular.json): 품사가 맞는 단어에만
const IRR = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'lexicon', 'irregular.json'), 'utf8'))
function irregularOf(lemma, pos) {
  const has = (p) => (pos ?? []).includes(p)
  if (has('v') && IRR.verbs[lemma]) return { kind: 'verb', forms: IRR.verbs[lemma] }
  if (has('n') && IRR.plurals[lemma]) return { kind: 'plural', forms: [IRR.plurals[lemma]] }
  if ((has('adj') || has('adv') || has('det') || has('pron')) && IRR.compare[lemma]) return { kind: 'compare', forms: IRR.compare[lemma] }
  return undefined
}
const problems = validateLexicon(lexicon)
if (problems.length) {
  console.error(`[build-words] 단어 DB 문제 ${problems.length}건 (node scripts/lexicon.mjs validate):`)
  for (const p of problems.slice(0, 20)) console.error(' -', p)
  process.exit(1)
}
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
  const x = lexicon.get(w.id)
  if (!x) return w
  return {
    ...w,
    pos: x.pos?.length ? x.pos : w.pos,
    senses: x.senses,
    examples: x.examples,
    tags: x.tags,
    motion: x.motion ?? undefined,
    // 어원은 확실한 것만 (틀린 어원은 학습을 망친다)
    etym: x.etymology?.sure ? { type: x.etymology.type, parts: x.etymology.parts, ko: x.etymology.ko, story: x.etymology.story } : undefined,
    irr: irregularOf(w.lemma, x.pos?.length ? x.pos : w.pos),
    syn: x.synonyms?.length ? x.synonyms : undefined,
    ant: x.antonyms?.length ? x.antonyms : undefined,
    family: x.etymology?.sure ? x.family : undefined,
    imageStatus: x.image?.status ?? 'none',
    // 앱에 들어간 그림만 (public/img/words/…)
    img: x.image?.file && fs.existsSync(path.join(ROOT, 'public', x.image.file)) ? x.image.file : undefined,
  }
})

const version = `${words.length}-${lexicon.size}-${hashRank(JSON.stringify(words.map((w) => [w.id, w.senses, w.examples, w.tags, w.motion, w.img, w.etym, w.family, w.irr, w.syn, w.ant])))}`
fs.writeFileSync(OUT, JSON.stringify({ version, words }))
const withContent = words.filter((w) => w.senses?.length).length
console.log(`[build-words] 단어 ${words.length}개 (뜻 있음 ${withContent}개) → src/data/oxford.generated.json`)
