// 단어 원본 DB(data/lexicon/words.jsonl) 읽기·쓰기·점검. 스키마는 data/lexicon/SCHEMA.md
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
export const LEX_DIR = path.join(ROOT, 'data', 'lexicon')
export const LEX_FILE = path.join(LEX_DIR, 'words.jsonl')
export const POS = ['n', 'v', 'adj', 'adv', 'prep', 'conj', 'pron', 'det', 'exclam', 'num', 'phr']
export const SCENE_BY = ['sonnet-5.5', 'opus-5.5', 'fable-5.2', 'codex/gpt-6.2-sol', 'user']
export const IMAGE_STATUS = ['none', 'queued', 'done', 'redo', 'skip']
// 한 줄 안 키 순서 (git diff 가 흔들리지 않게 고정)
const KEYS = ['id', 'lemma', 'pos', 'senses', 'examples', 'tags', 'motion', 'scene', 'image', 'notes', 'by']

export const today = () => new Date().toISOString().slice(0, 10)

/** 파일 이름용: abandon#v → abandon-v, bank#n#money → bank-n-money (영문·숫자·-·_ 만) */
export const slug = (id) => id.replace(/#/g, '-').replace(/[^A-Za-z0-9_-]/g, '_')

export function loadTags() {
  const t = JSON.parse(fs.readFileSync(path.join(LEX_DIR, 'tags.json'), 'utf8'))
  return new Set([...t.topics, ...t.traits].map((x) => x.key))
}

export function loadMotions() {
  const m = JSON.parse(fs.readFileSync(path.join(LEX_DIR, 'motions.json'), 'utf8'))
  return new Set(m.presets.map((x) => x.key))
}

/** 빈 레코드 (모든 키를 늘 갖게 해서 가공할 때 칸이 흔들리지 않게) */
export function blank(id) {
  const [lemma, pos] = id.split('#')
  return {
    id,
    lemma,
    pos: [pos],
    senses: [],
    examples: [],
    tags: [],
    motion: null,
    scene: null,
    image: null,
    notes: '',
    by: { content: null, at: null, edited: false },
  }
}

export function normalize(r) {
  const out = {}
  const b = blank(r.id)
  for (const k of KEYS) out[k] = r[k] === undefined ? b[k] : r[k]
  // 정의되지 않은 키(확장 필드)는 뒤에 그대로 둔다
  for (const k of Object.keys(r)) if (!KEYS.includes(k)) out[k] = r[k]
  return out
}

export function readLexicon() {
  const map = new Map()
  if (!fs.existsSync(LEX_FILE)) return map
  const lines = fs.readFileSync(LEX_FILE, 'utf8').split('\n')
  lines.forEach((line, i) => {
    if (!line.trim()) return
    let r
    try {
      r = JSON.parse(line)
    } catch (e) {
      throw new Error(`words.jsonl ${i + 1}째 줄이 JSON 이 아님: ${e.message}`)
    }
    map.set(r.id, normalize(r))
  })
  return map
}

/**
 * 잠그고 고치기: 그림 실행기와 다른 명령이 동시에 단어 DB 를 고쳐도 서로 덮어쓰지 않게.
 * fn(map) 이 돌려준 값을 그대로 돌려준다.
 */
export function updateLexicon(fn) {
  return withLock(() => {
    const map = readLexicon()
    const out = fn(map)
    writeLexicon(map)
    return out
  })
}

/** 단어 DB 잠금을 잡은 채로 fn 을 돌린다 (고치는 명령 전체를 감쌀 때) */
export function withLock(fn) {
  const lock = LEX_FILE + '.lock'
  const until = Date.now() + 60_000
  for (;;) {
    try {
      fs.closeSync(fs.openSync(lock, 'wx'))
      break
    } catch {
      // 오래된 잠금(10분 넘음)은 비정상 종료로 보고 지운다
      try {
        if (Date.now() - fs.statSync(lock).mtimeMs > 600_000) fs.rmSync(lock)
      } catch {}
      if (Date.now() > until) throw new Error('단어 DB 가 잠겨 있습니다 (data/lexicon/words.jsonl.lock)')
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100)
    }
  }
  try {
    return fn()
  } finally {
    fs.rmSync(lock, { force: true })
  }
}

export function writeLexicon(map) {
  const rows = [...map.values()].map(normalize).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  fs.mkdirSync(LEX_DIR, { recursive: true })
  fs.writeFileSync(LEX_FILE, rows.map((r) => JSON.stringify(r)).join('\n') + '\n')
  return rows.length
}

/** "뜻1; 뜻2; n:뜻3" → [{ko}, {ko}, {ko, pos:'n'}] (주품사와 같은 품사는 pos 를 적지 않는다) */
export function parseSenses(text, mainPos) {
  return text
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const m = s.match(/^([a-z]+):\s*(.+)$/)
      if (m && POS.includes(m[1])) return m[1] === mainPos ? { ko: m[2] } : { ko: m[2], pos: m[1] }
      return { ko: s }
    })
}

export function sensesToText(senses) {
  return senses.map((s) => (s.pos ? `${s.pos}:${s.ko}` : s.ko)).join('; ')
}

/** 점검: 문제 목록을 돌려준다 */
export function validate(map) {
  const tags = loadTags()
  const motions = loadMotions()
  const problems = []
  for (const r of map.values()) {
    const p = (msg) => problems.push(`${r.id}: ${msg}`)
    if (!/^[^#]+#[a-z]+(#.+)?$/.test(r.id)) p('id 형식이 표제어#품사[#구분] 이 아님')
    if (r.lemma !== r.id.split('#')[0]) p(`lemma(${r.lemma}) 가 id 와 다름`)
    if (!Array.isArray(r.pos) || !r.pos.length || r.pos.some((x) => !POS.includes(x))) p(`pos 가 이상함: ${JSON.stringify(r.pos)}`)
    if (!r.senses.length) p('뜻이 없음')
    for (const s of r.senses) {
      if (!s.ko?.trim()) p('빈 뜻')
      if (s.pos && !POS.includes(s.pos)) p(`뜻의 품사 ${s.pos} 를 모름`)
      // 12/28: 품사는 pos 에 적는다 (글 안에 「접합부(n)」처럼 남아 있었다)
      if (new RegExp(`\\((${POS.join('|')})\\)`).test(s.ko ?? '')) p(`뜻 글에 품사 표시가 남음: ${s.ko}`)
      if (/[A-Za-z]{3,}/.test((s.ko ?? '').replace(/\([^)]*\)/g, ''))) p(`뜻에 영어가 섞임: ${s.ko}`)
    }
    for (const e of r.examples) {
      const br = e.en?.match(/\[[^\]]+\]/g) ?? []
      if (br.length !== 1) p(`예문 괄호가 ${br.length}개: ${e.en}`)
      if (e.ko && /[[\]]/.test(e.ko)) p('해석에 괄호가 남음')
      // 12/9 D2: 몇 번째 뜻의 예문인가 (0 = 대표 뜻, 없으면 0)
      if (e.s !== undefined && !(Number.isInteger(e.s) && e.s >= 0 && e.s < r.senses.length)) p(`예문의 뜻 번호 s=${e.s} 가 뜻 수(${r.senses.length})와 안 맞음: ${e.en}`)
    }
    // 12/28: 풀이에 표제어를 그대로 쓰면 풀이가 답을 알려 준다
    if (r.definition && new RegExp(`(^|[^a-z-])${r.lemma.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z-]|$)`).test(r.definition.toLowerCase())) p(`풀이에 표제어가 그대로: ${r.definition}`)
    for (const t of r.tags) if (!tags.has(t)) p(`모르는 태그 ${t}`)
    if (r.motion && !motions.has(r.motion)) p(`모르는 움직임 ${r.motion}`)
    if (r.scene) {
      if (!r.scene.text?.trim()) p('장면 설명이 비었음')
      if (!SCENE_BY.includes(r.scene.by)) p(`장면 작성자 ${r.scene.by} 를 모름`)
    }
    if (r.image && !IMAGE_STATUS.includes(r.image.status)) p(`그림 상태 ${r.image.status} 를 모름`)
    // 12/12: 둘째 뜻 그림 { 뜻 번호: { ko, meaning, text, by, status, src?, file? } } — 뜻 번호는 1 이상, 그 뜻이 있어야 함
    for (const [s, im] of Object.entries(r.senseImages ?? {})) {
      if (!(Number(s) >= 1 && r.senses[s])) p(`둘째 뜻 그림의 뜻 번호 ${s} 에 해당하는 뜻이 없음`)
      if (!im.text?.trim() || !im.meaning?.trim()) p(`둘째 뜻 그림 ${s} 의 장면이 비었음`)
      if (!IMAGE_STATUS.includes(im.status)) p(`둘째 뜻 그림 ${s} 상태 ${im.status} 를 모름`)
      if (!SCENE_BY.includes(im.by)) p(`둘째 뜻 그림 ${s} 장면 작성자 ${im.by} 를 모름`)
      if (r.senses[s] && im.ko !== r.senses[s].ko) p(`둘째 뜻 그림 ${s} 를 쓴 뒤 뜻이 바뀜(${im.ko} → ${r.senses[s].ko}) — 앱에 안 들어감`)
    }
    // 12/13: 밈 그림 { meaning, text, by, status, src?, file? } — 그림 스타일 「밈」
    if (r.meme) {
      if (!r.meme.text?.trim() || !r.meme.meaning?.trim()) p('밈 그림 장면이 비었음')
      if (!IMAGE_STATUS.includes(r.meme.status)) p(`밈 그림 상태 ${r.meme.status} 를 모름`)
      if (!SCENE_BY.includes(r.meme.by)) p(`밈 그림 장면 작성자 ${r.meme.by} 를 모름`)
    }
    // 12/9 (스키마 v2): 확장 필드 형식
    for (const k of ['synonyms', 'antonyms', 'family'])
      if (r[k] !== undefined && (!Array.isArray(r[k]) || r[k].some((x) => typeof x !== 'string' || !x.trim() || x.includes('#'))))
        p(`${k} 는 낱말(표제어) 글자 목록이어야 함: ${JSON.stringify(r[k])}`)
    if (r.etymology) {
      if (!ETYM_TYPES.includes(r.etymology.type)) p(`어원 종류 ${r.etymology.type} 를 모름`)
      if (!r.etymology.ko?.trim()) p('어원 한 줄 이야기(ko)가 비었음')
    }
    // 12/9: 한국어 외래어 { ko: 한글 표기, same: 한국에서 쓰는 뜻이 대표 뜻과 같은가, note: 다르면 한국에서 쓰는 뜻 }
    if (r.loan !== undefined) {
      if (!r.loan || typeof r.loan.ko !== 'string' || !/[가-힣]/.test(r.loan.ko) || typeof r.loan.same !== 'boolean') p(`외래어 loan 꼴이 이상함: ${JSON.stringify(r.loan)}`)
      else if (!r.loan.same && !r.loan.note?.trim()) p('외래어 뜻이 다르면(same:false) 한국에서 쓰는 뜻(note)이 있어야 함')
      else if (r.loan.ff !== undefined && (r.loan.ff !== true || r.loan.same)) p('콩글리시 표시(ff)는 same:false 일 때 true 로만')
    }
    // 12/9 C6: 빈도 (Zipf 척도, 0~8)
    if (r.freq !== undefined && !(typeof r.freq === 'number' && r.freq >= 0 && r.freq <= 8)) p(`빈도 freq 가 Zipf(0~8) 숫자가 아님: ${r.freq}`)
    // 12/11 외우기 자료: 기억 고리 · 자주 붙는 말(연어) · 영영 풀이
    if (r.hook !== undefined && (!HOOK_TYPES.includes(r.hook?.type) || !/[가-힣]/.test(r.hook?.ko ?? ''))) p(`기억 고리 hook 꼴이 이상함: ${JSON.stringify(r.hook)}`)
    if (r.collocations !== undefined) {
      if (!Array.isArray(r.collocations)) p('collocations 는 목록이어야 함')
      else
        for (const c of r.collocations)
          if (!c?.en?.trim() || !c?.ko?.trim() || (c.en.match(/\[[^\]]+\]/g) ?? []).length !== 1) p(`연어 꼴이 이상함(영어에 [단어] 하나 · 해석): ${JSON.stringify(c)}`)
    }
    if (r.definition !== undefined && (typeof r.definition !== 'string' || !/^[A-Za-z(]/.test(r.definition.trim()) || /[가-힣]/.test(r.definition)))
      p(`영영 풀이 definition 이 영어 한 줄이 아님: ${r.definition}`)
  }
  problems.push(...validateSideFiles(map))
  return problems
}

export const ETYM_TYPES = ['morpheme', 'compound', 'history', 'shift']
/** 기억 고리 종류 (12/11): sound = 소리 연상(키워드법) · part = 아는 조각으로 쪼개기 · scene = 장면 하나 · pair = 아는 말과 짝 · ko = 한국어 외래어·말과 잇기 */
export const HOOK_TYPES = ['sound', 'part', 'scene', 'pair', 'ko']

/**
 * 곁 파일 점검 (12/9, 스키마 v2): 단어에 붙는 자료 중 words.jsonl 밖에 있는 것.
 * 가리키는 id·표제어가 원본에 있는지, 줄 형식이 맞는지 본다. 파일이 없으면 건너뛴다.
 */
export function validateSideFiles(map) {
  const problems = []
  const ids = new Set(map.keys())
  const lemmas = new Set([...map.values()].map((r) => r.lemma))
  const heads = new Set([...map.values()].flatMap((r) => r.pos.map((x) => `${r.lemma}#${x}`)))
  const lines = (name) => {
    const f = path.join(LEX_DIR, name)
    return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split(/\r?\n/).map((l, i) => [l, i + 1]).filter(([l]) => l.trim()) : []
  }
  // quiz-sentences.txt: id|영어 [단어]|한글
  for (const [l, n] of lines('quiz-sentences.txt')) {
    const [id, en, ko] = l.split('|')
    const p = (msg) => problems.push(`quiz-sentences.txt ${n}째 줄 (${id}): ${msg}`)
    if (!ids.has(id)) p('원본에 없는 id')
    if ((en?.match(/\[[^\]]+\]/g) ?? []).length !== 1) p('영어 문장의 [단어] 괄호가 하나가 아님')
    if (!ko?.trim()) p('해석이 없음')
  }
  // syn-gloss.txt: 말|뜻
  for (const [l, n] of lines('syn-gloss.txt')) if (l.split('|').length !== 2 || l.split('|').some((x) => !x.trim())) problems.push(`syn-gloss.txt ${n}째 줄: 「말|뜻」 꼴이 아님`)
  // syn-gloss-pair.txt: 말|표제어(반의어면 ↔표제어, 품사마다 다르면 표제어#품사)|뜻
  const pairSeen = new Set()
  for (const [l, n] of lines('syn-gloss-pair.txt')) {
    const [t, head, ko] = l.split('|')
    const k = `${t}|${head?.replace(/^↔/, '')}`
    if (pairSeen.has(k)) problems.push(`syn-gloss-pair.txt ${n}째 줄: ${t}|${head} 가 두 번`)
    pairSeen.add(k)
    if (!t?.trim() || !head?.trim() || !ko?.trim()) problems.push(`syn-gloss-pair.txt ${n}째 줄: 「말|표제어|뜻」 꼴이 아님`)
    else if (!lemmas.has(head.replace(/^↔/, '').replace(/#\w+$/, '').trim())) problems.push(`syn-gloss-pair.txt ${n}째 줄: 표제어 ${head} 가 원본에 없음`)
    // 품사를 잘못 적으면 빌드가 그 줄을 말없이 건너뛴다 (12/28)
    else if (/#/.test(head) && !heads.has(head.replace(/^↔/, '').trim())) problems.push(`syn-gloss-pair.txt ${n}째 줄: ${head} 의 품사가 원본에 없음`)
  }
  // clusters.json: words[id] = { c: 묶음 번호, nn: [가까운 단어 id 3개] }
  const cf = path.join(LEX_DIR, 'clusters.json')
  if (fs.existsSync(cf)) {
    const C = JSON.parse(fs.readFileSync(cf, 'utf8'))
    const labels = new Set(Object.keys(C.labels ?? {}).map(Number))
    for (const [id, x] of Object.entries(C.words ?? {})) {
      if (!ids.has(id)) problems.push(`clusters.json: 원본에 없는 id ${id}`)
      if (!labels.has(x.c)) problems.push(`clusters.json ${id}: 이름 없는 묶음 ${x.c}`)
      for (const nn of x.nn ?? []) if (!ids.has(nn)) problems.push(`clusters.json ${id}: 가까운 단어 ${nn} 가 원본에 없음`)
    }
  }
  // irregular.json: verbs 원형 → [과거, 과거분사] · plurals 단수 → 복수 · compare 원급 → [비교급, 최상급]
  const irf = path.join(LEX_DIR, 'irregular.json')
  if (fs.existsSync(irf)) {
    const I = JSON.parse(fs.readFileSync(irf, 'utf8'))
    for (const [k, v] of Object.entries(I.verbs ?? {})) if (!Array.isArray(v) || v.length !== 2) problems.push(`irregular.json verbs.${k}: [과거, 과거분사] 가 아님`)
    for (const [k, v] of Object.entries(I.plurals ?? {})) if (typeof v !== 'string' || !v) problems.push(`irregular.json plurals.${k}: 복수형 글자가 아님`)
    for (const [k, v] of Object.entries(I.compare ?? {})) if (!Array.isArray(v) || v.length !== 2) problems.push(`irregular.json compare.${k}: [비교급, 최상급] 이 아님`)
  }
  return problems
}

/* ---------- 작은 CSV (Excel 호환: BOM, 큰따옴표) ---------- */

export function toCsv(rows) {
  const esc = (v) => {
    const s = v == null ? '' : String(v)
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return '﻿' + rows.map((r) => r.map(esc).join(',')).join('\r\n') + '\r\n'
}

export function parseCsv(text) {
  text = text.replace(/^﻿/, '')
  const rows = []
  let row = []
  let cell = ''
  let q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') q = false
      else cell += c
    } else if (c === '"') q = true
    else if (c === ',') {
      row.push(cell)
      cell = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += c
  }
  if (cell || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((r) => r.some((c) => c !== ''))
}
