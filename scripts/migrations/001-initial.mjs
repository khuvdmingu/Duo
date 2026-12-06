// 이전 001 (2026-12-06): 흩어져 있던 자료를 단어 원본 DB(data/lexicon/words.jsonl)로 모은다.
// - data/content/*.tsv (소넷이 만든 뜻·예문 2,652개)
// - src/data/seed.ts (Opus 가 쓴 시작용 단어 122개)
// - duo-assets 시험 묶음의 장면 설명·그림 상태
// 한 번만 돌리는 스크립트다. 다시 돌려도 같은 결과가 나오게(덮어쓰기) 짰다.
import fs from 'node:fs'
import path from 'node:path'
import { ROOT, blank, parseSenses, readLexicon, today, writeLexicon } from '../lexicon-lib.mjs'

const ASSETS = path.join(ROOT, '..', 'duo-assets')
const info = new Map(JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'data', 'oxford.generated.json'), 'utf8')).words.map((w) => [w.id, w]))
const map = readLexicon()
const AT = '2026-12-06'

// 1) 소넷 뜻·예문
let n1 = 0
const contentDir = path.join(ROOT, 'data', 'content')
for (const f of fs.readdirSync(contentDir).filter((f) => f.endsWith('.tsv')).sort()) {
  for (const line of fs.readFileSync(path.join(contentDir, f), 'utf8').split(/\r?\n/)) {
    const [id, senses, en, ko] = line.split('|').map((s) => s?.trim())
    if (!id || !senses) continue
    const r = map.get(id) ?? blank(id)
    r.pos = info.get(id)?.pos ?? r.pos
    r.senses = parseSenses(senses, r.pos[0])
    r.examples = [{ en, ...(ko ? { ko } : {}) }]
    r.by = { content: 'sonnet-5.5', at: AT, edited: false }
    map.set(id, r)
    n1++
  }
}

// 2) 시작용 단어 (Opus)
let n2 = 0
const seed = fs.readFileSync(path.join(ROOT, 'src', 'data', 'seed.ts'), 'utf8')
for (const m of seed.matchAll(/^([a-zA-Z' -]+)\|([a-z]+)\|[A-C][12]\|([^|]+)\|([^|]+)\|(.+)$/gm)) {
  const [, lemma, pos, senses, en, ko] = m
  const id = `${lemma}#${pos}`
  const r = map.get(id) ?? blank(id)
  r.pos = info.get(id)?.pos ?? [pos]
  r.senses = parseSenses(senses, r.pos[0])
  r.examples = [{ en: en.trim(), ko: ko.trim() }]
  r.by = { content: 'opus-5.5', at: AT, edited: false }
  map.set(id, r)
  n2++
}

// 3) 시험 묶음의 장면 설명 (지시문 파일에서 뽑기)
const lemmaToId = (lemma, prefer) => {
  if (prefer && map.has(prefer)) return prefer
  const hit = [...map.keys()].find((k) => k.split('#')[0] === lemma)
  return hit
}
function scenesFromPrompt(file, ids) {
  const out = []
  const re = /^(?:Top-left|Top-right|Bottom-left|Bottom-right|Row \d (?:left|right))(?: panel)?, (?:meaning )?"([^"]+?) \(([^)]*)\)": (.+)$/
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(re)
    if (m) out.push({ lemma: m[1].trim(), meaning: m[2].trim(), text: m[3].trim().replace(/\.$/, '') })
  }
  return out.map((s, i) => ({ ...s, id: lemmaToId(s.lemma, ids?.[i]) }))
}
function setScenes(list, by, extra = {}) {
  for (const s of list) {
    const r = map.get(s.id)
    if (!r) {
      console.warn('장면: DB 에 없는 단어', s.lemma)
      continue
    }
    r.scene = { meaning: s.meaning, text: s.text, by, weak: !!s.weak, at: AT }
    Object.assign(r, extra)
  }
}
function setImages(dir, ids, status = 'done') {
  const rel = path.relative(path.join(ROOT, '..'), dir).replace(/\\/g, '/')
  for (const id of ids) {
    const r = map.get(id)
    if (!r) continue
    const slug = id.replace(/#/g, '-')
    const has = status === 'done' && fs.existsSync(path.join(dir, 'cells', `${slug}.webp`))
    r.image = { status: has ? 'done' : status === 'done' ? 'none' : status, src: has ? `${rel}/cells/${slug}.webp` : null, by: 'codex/gpt-6.2-sol', at: AT }
  }
}
const readIds = (f) => fs.readFileSync(f, 'utf8').split(/\r?\n/).map((s) => s.trim()).filter(Boolean)

const S = path.join(ASSETS, 'style-2026-12-06')
// 2x2 시험 (Opus)
const g = scenesFromPrompt(path.join(S, 'grid-test', 'prompt.txt'), ['regulation#n', 'comprehensive#adj', 'league#n', 'infer#v'])
setScenes(g, 'opus-5.5')
setImages(path.join(S, 'grid-test'), g.map((s) => s.id))
// 8칸 판 시험 (Opus) — 칸이 작아 다시 그릴 것
const a8 = scenesFromPrompt(path.join(S, 'cmp8', 'A-8cell.txt'))
setScenes(a8, 'opus-5.5')
setImages(path.join(S, 'cmp8'), a8.map((s) => s.id), 'redo')
// 한 번에 두 장 시험 (Opus)
const b2 = scenesFromPrompt(path.join(S, 'cmp8', 'B-2sheets.txt'))
setScenes(b2, 'opus-5.5')
setImages(path.join(S, 'cmp8'), b2.map((s) => s.id))
// 첫 묶음 24 (Opus)
const B1 = path.join(ASSETS, 'batch-001')
const ids1 = readIds(path.join(B1, 'words.txt'))
setScenes(scenesFromPrompt(path.join(B1, 'prompt.txt'), ids1), 'opus-5.5')
setImages(B1, ids1)
// 둘째 묶음 24 (소넷) — 소넷이 약하다고 한 5개 표시
const B2 = path.join(ASSETS, 'batch-002')
const weak = new Set(['thus#adv', 'broadly#adv', 'associated#adj', 'metaphor#n', 'limitation#n'])
const s2 = fs.readFileSync(path.join(B2, 'scenes.tsv'), 'utf8').split(/\r?\n/).filter(Boolean).map((l) => {
  const [id, meaning, text] = l.split('|').map((x) => x.trim())
  return { id, meaning, text, weak: weak.has(id) }
})
setScenes(s2, 'sonnet-5.5')
setImages(B2, s2.map((s) => s.id))
// Opus 가 다시 쓴 4개 (thus, broadly, metaphor, associated)
const O = path.join(ASSETS, 'opus-test')
const s3 = fs.readFileSync(path.join(O, 'scenes.tsv'), 'utf8').split(/\r?\n/).filter(Boolean).map((l) => {
  const [id, meaning, text] = l.split('|').map((x) => x.trim())
  return { id, meaning, text }
})
setScenes(s3, 'opus-5.5')
setImages(O, s3.map((s) => s.id))

const total = writeLexicon(map)
console.log(`뜻 ${n1} + 시작용 ${n2} → 단어 DB ${total}개 (오늘 ${today()})`)
