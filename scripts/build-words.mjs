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
import { createHash } from 'node:crypto'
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

// 같은 수준 안에서 빈도가 같을 때의 차례: 알파벳 순이 아니라 고르게 섞인 순서로 (비슷한 철자가 몰리지 않게).
// 12/31 까지는 이것이 수준 안 차례 전부였다. 지금은 흔한 단어부터 내고(아래 「새 단어 차례」) 이것은 같은 자리일 때만 쓴다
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
/** 둘째 뜻 그림 (12/12): senseImages[s] 중 뜻이 그대로이고 그림이 앱에 들어간 것만 → { s: 'img/words/…-s1.webp' } */
function senseImgOf(x) {
  const out = {}
  for (const [s, im] of Object.entries(x.senseImages ?? {}))
    if (im.file && im.ko === x.senses?.[s]?.ko && fs.existsSync(path.join(ROOT, 'public', im.file))) out[s] = im.file
  return Object.keys(out).length ? out : undefined
}

function irregularOf(lemma, pos, id) {
  // 철자는 같아도 규칙대로 바뀌는 단어 (lie 「거짓말하다」는 lied. 12/28: 「눕다」의 lay, lain 이 붙어 있었다)
  if (IRR.regular?.includes(id)) return undefined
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

// 영국식·미국식 철자 짝 (12/10 Q3): 빈칸·듣기 정답으로 받아 줄 다른 철자 (사람이 확인한 표만)
const VARIANTS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'lexicon', 'spelling-variants.json'), 'utf8'))
const words = [...seen.values()].map((w) => {
  const x = lexicon.get(w.id)
  const alt = VARIANTS[w.lemma.toLowerCase()]
  if (!x) return alt ? { ...w, alt } : w
  return {
    ...w,
    pos: x.pos?.length ? x.pos : w.pos,
    senses: x.senses,
    examples: x.examples,
    tags: x.tags,
    motion: x.motion ?? undefined,
    // 어원은 확실한 것만 (틀린 어원은 학습을 망친다)
    etym: x.etymology?.sure ? { type: x.etymology.type, parts: x.etymology.parts, ko: x.etymology.ko, story: x.etymology.story } : undefined,
    irr: irregularOf(w.lemma, x.pos?.length ? x.pos : w.pos, x.id),
    syn: x.synonyms?.length ? x.synonyms : undefined,
    ant: x.antonyms?.length ? x.antonyms : undefined,
    family: x.etymology?.sure ? x.family : undefined,
    imageStatus: x.image?.status ?? 'none',
    // 앱에 들어간 그림만 (public/img/words/…)
    img: x.image?.file && fs.existsSync(path.join(ROOT, 'public', x.image.file)) ? x.image.file : undefined,
    // 둘째 뜻 그림 (12/12): { 뜻 번호(예문 s 와 같음): 그림 } — 그 뜻의 한글이 장면을 쓸 때와 같고 파일이 있을 때만
    senseImg: senseImgOf(x),
    // 밈 그림 (12/13): 그림이 앱에 들어간 것만
    memeImg: x.meme?.file && fs.existsSync(path.join(ROOT, 'public', x.meme.file)) ? x.meme.file : undefined,
    // 그림 단서 등급 (12/11 그림으로 묻기): 그림이 앱에 들어간 단어만
    cue: typeof x.image?.cue === 'number' && x.image?.file && fs.existsSync(path.join(ROOT, 'public', x.image.file)) ? x.image.cue : undefined,
    freq: typeof x.freq === 'number' ? x.freq : undefined,
    // 변화형까지 합친 빈도 (12/31): 새 단어 차례에만 쓰고 앱에는 안 넣는다
    lfreq: typeof x.lfreq === 'number' ? x.lfreq : undefined,
    // 한국어 외래어 (12/9): 실력 모델 묶음·뜻 카드 뒷면·뜻 확인 보기에 쓴다
    loan: x.loan ?? undefined,
    // 외우기 자료 (12/11): 기억 고리 · 자주 붙는 말(연어) · 영영 풀이 (data/inbox/STUDY-BRIEF.md)
    hook: x.hook ?? undefined,
    collocations: x.collocations?.length ? x.collocations : undefined,
    def: x.definition || undefined,
    // 두 컷 이야기 그림 (12/11): 두 장 다 앱에 들어갔을 때만
    story: x.story?.file?.length === 2 && x.story.file.every((f) => fs.existsSync(path.join(ROOT, 'public', f))) ? x.story.file : undefined,
    alt,
  }
})

// 빈도 (12/9 C6): 같은 수준 평균보다 얼마나 흔한가 → Word.fz (실력 모델 난이도 b 에서 뺀다). freq 자체는 앱에 안 넣는다
{
  // 12/12: 빈도는 글자 모양(표제어)의 빈도다. time#n(A1) · time#v(B2)처럼 한 표제어가 여러 수준에 있으면 그 빈도는 거의 다
  // 가장 쉬운 줄의 것이라, 더 어려운 줄에는 넣지 않는다 (안 그러면 B2 의 「가장 흔한 단어」가 but · time · make 가 된다)
  const LV = ['A1', 'A2', 'B1', 'B2', 'C1']
  const lowest = {}
  for (const w of words) {
    const i = LV.indexOf(w.level)
    if (i >= 0 && (lowest[w.lemma] === undefined || i < lowest[w.lemma])) lowest[w.lemma] = i
  }
  // 더 쉬운 줄이 따로 있는 줄 (account#v, address#v): 아래 「새 단어 차례」가 쓴다
  const upper = new Set(words.filter((w) => LV.indexOf(w.level) >= 0 && LV.indexOf(w.level) !== lowest[w.lemma]).map((w) => w.id))
  for (const w of words) if (upper.has(w.id)) delete w.freq
  /*
   * 새 단어 차례 (12/31): 같은 수준 안에서 흔한 단어부터 낸다. rank 가 작을수록 먼저 (srs/progress.ts basePriority).
   * 목표가 「수준의 80%」라서, 차례가 빈도와 무관하면 남는 20% 에 흔한 단어가 섞이고 드문 단어를 먼저 외운다.
   *  - 제 빈도가 있는 줄: 그 빈도 (Zipf). 변화형까지 합친 빈도(lfreq)가 있으면 그것을 쓴다: 원형 글자만 세면 변화형으로 많이 쓰이는
   *    동사(specialize 3.28, 변화형까지 4.30)가 수준의 맨 끝에 몰렸다
   *  - 더 쉬운 줄이 따로 있는 줄: 글자 모양의 빈도는 쉬운 줄의 것이라 못 쓴다. 대표 뜻의 쓰임 등급(senses[0].f, SCHEMA.md)으로
   *    수준 안 자리를 어림한다: 자주 = 위에서 35% 자리, 가끔(등급 없음도) = 65%, 드묾 = 92%
   *  - 빈도 자료가 없는 줄(long-term 같은 합성어), 글자 빈도를 믿을 수 없는 줄(아래 borrowed): 가운데
   * 자리가 같으면 예전처럼 고르게 섞인 순서(hashRank)
   */
  const SPOT = { 1: 0.35, 2: 0.65, 3: 0.92 }
  // 글자 빈도를 믿을 수 없는 표제어: 다른 동사의 불규칙 변화형과 글자가 같거나(found = find 의 과거, shot = shoot 의 과거),
  // 고유명사로 훨씬 많이 쓰이는 것(march = March). 빈도 대신 수준의 가운데 자리를 준다
  const borrowed = new Set(['march'])
  const verbLemmas = new Set(words.filter((w) => [w.pos].flat().includes('v')).map((w) => w.lemma))
  for (const [base, forms] of Object.entries(IRR.verbs ?? {})) {
    if (!verbLemmas.has(base)) continue
    for (const f of forms.flatMap((x) => String(x).split('/'))) if (f !== base) borrowed.add(f)
  }
  let ranked = 0
  for (const lv of LV) {
    const rows = words.filter((w) => w.level === lv)
    const fq = (w) => (upper.has(w.id) || borrowed.has(w.lemma) ? undefined : typeof w.lfreq === 'number' ? w.lfreq : w.freq)
    const own = rows.map(fq).filter((v) => typeof v === 'number').sort((a, b) => b - a)
    if (!own.length) continue
    const at = (p) => own[Math.min(own.length - 1, Math.floor(p * own.length))]
    const key = (w) => fq(w) ?? (upper.has(w.id) ? at(SPOT[w.senses?.[0]?.f] ?? SPOT[2]) : at(0.5))
    const order = rows.map((w) => ({ w, k: key(w), h: w.rank })).sort((a, b) => b.k - a.k || a.h - b.h || (a.w.id < b.w.id ? -1 : 1))
    order.forEach((x, i) => (x.w.rank = i))
    ranked += rows.length
  }
  console.log(`[build-words] 새 단어 차례: ${ranked}개를 수준 안 빈도순으로 (더 쉬운 줄이 따로 있는 줄 ${upper.size}개는 쓰임 등급으로 어림)`)
  const sum = {}
  for (const w of words) if (typeof w.freq === 'number') (sum[w.level] ??= []).push(w.freq)
  const mean = Object.fromEntries(Object.entries(sum).map(([lv, xs]) => [lv, xs.reduce((a, b) => a + b, 0) / xs.length]))
  let n = 0
  for (const w of words) {
    if (typeof w.freq === 'number' && mean[w.level] !== undefined) {
      w.fz = Math.round((w.freq - mean[w.level]) * 100) / 100
      n++
    }
    delete w.freq
    delete w.lfreq
  }
  if (n) console.log(`[build-words] 빈도 ${n}개 → fz (수준 평균과의 차)`)
}

// 유의어·반의어 칩 옆에 붙일 짧은 한글 뜻 (12/7)
//   단어장에 있는 말: 그 단어 첫 뜻의 첫 토막 (품사가 같은 줄을 먼저)
//   없는 말(구·파생어): data/lexicon/syn-gloss.txt 「말|뜻」
const GLOSS = new Map()
const glossFile = path.join(ROOT, 'data', 'lexicon', 'syn-gloss.txt')
if (fs.existsSync(glossFile))
  for (const line of fs.readFileSync(glossFile, 'utf8').split(/\r?\n/)) {
    const [t, ko] = line.split('|').map((x) => x?.trim())
    if (t && ko) GLOSS.set(t, ko)
  }
const shortKo = (ko) => ko.split(/[,;]/)[0].replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim()
const byLemma = new Map()
for (const w of words) if (w.senses?.length) (byLemma.get(w.lemma) ?? byLemma.set(w.lemma, []).get(w.lemma)).push(w)
// 짝마다 정한 뜻: data/lexicon/syn-gloss-pair.txt 「말|표제어|뜻」 (반의어는 표제어 앞에 ↔)
//   단어장 뜻의 품사가 그 짝과 안 맞을 때 쓴다 (choose 옆 pick = 고르다). 뜻이 여럿인 말의 다른 뜻일 때도 (hire 의 반대말 dismiss = 해고하다, 12/28)
//   표제어가 품사마다 다른 줄이면 「말|표제어#품사|뜻」
const PAIR = new Map()
const pairFile = path.join(ROOT, 'data', 'lexicon', 'syn-gloss-pair.txt')
if (fs.existsSync(pairFile))
  for (const line of fs.readFileSync(pairFile, 'utf8').split(/\r?\n/)) {
    const [t, head, ko] = line.split('|').map((x) => x?.trim())
    if (t && head && ko) PAIR.set(`${head.replace(/^↔/, '')}>${t}`, ko)
  }
// 품사가 맞는 뜻을 먼저 (choose 의 pick 은 명사 「선택」이 아니라 동사 「고르다」)
function glossOf(term, pos, head) {
  const pair = PAIR.get(`${head}#${pos}>${term}`) ?? PAIR.get(`${head}>${term}`)
  if (pair) return pair
  const senses = (byLemma.get(term) ?? []).flatMap((r) => r.senses.map((s, i) => ({ ko: s.ko, pos: s.pos ?? (i === 0 ? r.pos?.[0] : undefined) })))
  const same = senses.find((s) => s.pos === pos)
  if (same) return shortKo(same.ko)
  return GLOSS.get(term) ?? (senses[0] ? shortKo(senses[0].ko) : '')
}
// 퀴즈 전용 문장 (12/7): 빈칸 퀴즈에만 쓰고 단어 카드엔 안 보인다 — 본 예문을 외워서 맞히지 않게
//   data/lexicon/quiz-sentences.txt 「id|영어 [단어]|한글」
const QUIZ = new Map()
const quizFile = path.join(ROOT, 'data', 'lexicon', 'quiz-sentences.txt')
if (fs.existsSync(quizFile))
  for (const line of fs.readFileSync(quizFile, 'utf8').split(/\r?\n/)) {
    const [id, en, ko] = line.split('|').map((x) => x?.trim())
    if (!id || !en || !/\[[^\]]+\]/.test(en)) continue
    ;(QUIZ.get(id) ?? QUIZ.set(id, []).get(id)).push({ en, ...(ko ? { ko } : {}) })
  }
for (const w of words) if (QUIZ.has(w.id)) w.quiz = QUIZ.get(w.id)
if (QUIZ.size) console.log(`[build-words] 퀴즈 전용 문장 ${[...QUIZ.values()].flat().length}개 (단어 ${QUIZ.size}개)`)
let glossMiss = 0
for (const w of words) {
  // 유의어·반의어는 대표 뜻 기준이라 대표 뜻의 품사로 맞춘다
  const pos = w.senses?.[0]?.pos ?? w.pos?.[0]
  if (w.syn) w.synKo = w.syn.map((t) => glossOf(t, pos, w.lemma) || (glossMiss++, ''))
  if (w.ant) w.antKo = w.ant.map((t) => glossOf(t, pos, w.lemma) || (glossMiss++, ''))
}
if (glossMiss) console.log(`[build-words] 유의어·반의어 뜻 없음 ${glossMiss}개 (data/lexicon/syn-gloss.txt 에 채우기)`)

// 헷갈리는 철자 짝 (12/7): 「비슷한 철자 구분」 연습에 쓴다 → Word.conf (짝 단어 id, 3개까지)
//   규칙: 둘 다 5글자 이상 · 앞 두 글자가 같음 · 한쪽이 다른 쪽으로 시작하지 않음(use/user 같은 붙임 빼기)
//         둘 중 하나는 B1 이상 · 글자 차이 1 (7글자 이상이면 2)
//   + 유명한 혼동 짝은 규칙과 상관없이 (affect/effect 처럼 첫 글자가 달라도)
const CLASSIC_CONF = [
  ['affect', 'effect'], ['accept', 'except'], ['adapt', 'adopt'], ['advice', 'advise'], ['complement', 'compliment'],
  ['principal', 'principle'], ['stationary', 'stationery'], ['lose', 'loose'], ['quite', 'quiet'], ['desert', 'dessert'],
  ['weather', 'whether'], ['personal', 'personnel'], ['conscious', 'conscience'], ['emigrate', 'immigrate'], ['ensure', 'insure'],
  ['economic', 'economical'], ['historic', 'historical'], ['sensible', 'sensitive'], ['continual', 'continuous'], ['imply', 'infer'],
  ['raise', 'rise'], ['respectful', 'respective'], ['comprehensive', 'comprehensible'], ['eligible', 'legible'], ['elicit', 'illicit'],
  ['eminent', 'imminent'], ['access', 'excess'], ['addition', 'edition'], ['allusion', 'illusion'], ['council', 'counsel'],
  ['device', 'devise'], ['moral', 'morale'], ['precede', 'proceed'], ['prescribe', 'proscribe'], ['wander', 'wonder'],
  ['assure', 'ensure'], ['breath', 'breathe'], ['cloth', 'clothe'], ['later', 'latter'], ['thorough', 'through'],
]
{
  const LVN = { A1: 0, A2: 1, B1: 2, B2: 3, C1: 4 }
  const pool = words.filter((w) => w.senses?.length && /^[a-z]+$/.test(w.lemma))
  const byLemmaId = new Map()
  for (const w of pool) if (!byLemmaId.has(w.lemma)) byLemmaId.set(w.lemma, w.id)
  const ed = (a, b) => {
    const m = a.length
    const n = b.length
    let prev = Array.from({ length: n + 1 }, (_, j) => j)
    for (let i = 1; i <= m; i++) {
      const cur = [i]
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = cur
    }
    return prev[n]
  }
  const conf = new Map()
  const add = (a, b) => {
    const ia = byLemmaId.get(a)
    const ib = byLemmaId.get(b)
    if (!ia || !ib) return
    for (const [x, y] of [[ia, ib], [ib, ia]]) {
      const list = conf.get(x) ?? []
      if (!list.includes(y) && list.length < 3) list.push(y)
      conf.set(x, list)
    }
  }
  for (const [a, b] of CLASSIC_CONF) add(a, b)
  const long = pool.filter((w) => w.lemma.length >= 5)
  const byPrefix = new Map()
  for (const w of long) (byPrefix.get(w.lemma.slice(0, 2)) ?? byPrefix.set(w.lemma.slice(0, 2), []).get(w.lemma.slice(0, 2))).push(w)
  let pairs = 0
  for (const group of byPrefix.values())
    for (let i = 0; i < group.length; i++)
      for (let j = i + 1; j < group.length; j++) {
        const a = group[i].lemma
        const b = group[j].lemma
        if (a === b || Math.abs(a.length - b.length) > 1 || a.startsWith(b) || b.startsWith(a)) continue
        if (Math.max(LVN[group[i].level] ?? 0, LVN[group[j].level] ?? 0) < 2) continue
        if (ed(a, b) <= (Math.min(a.length, b.length) >= 7 ? 2 : 1)) {
          add(a, b)
          pairs++
        }
      }
  for (const w of words) if (conf.has(w.id)) w.conf = conf.get(w.id)
  console.log(`[build-words] 헷갈리는 철자 짝 ${pairs}쌍 + 유명한 짝 ${CLASSIC_CONF.length}쌍 → 단어 ${conf.size}개에 conf`)
}

// 의미 묶음 (12/7): data/lexicon/clusters.json (MiniLM 임베딩 + k-means 159개, duo-assets/clusters 에서 만듦)
//   → Word.sem (묶음 번호), Word.nn (뜻이 가까운 단어 3개). 묶음 이름은 src/data/semLabels.generated.json
{
  const cf = path.join(ROOT, 'data', 'lexicon', 'clusters.json')
  const C = fs.existsSync(cf) ? JSON.parse(fs.readFileSync(cf, 'utf8')) : null
  let n = 0
  if (C)
    for (const w of words) {
      const x = C.words[w.id]
      if (!x) continue
      w.sem = x.c
      if (x.nn?.length) w.nn = x.nn
      n++
    }
  fs.writeFileSync(path.join(ROOT, 'src', 'data', 'semLabels.generated.json'), JSON.stringify(C?.labels ?? {}))
  if (C) console.log(`[build-words] 의미 묶음 ${Object.keys(C.labels).length}개 → 단어 ${n}개`)
}

// 가리키는 id 가 앱 단어 목록에 다 있는지 (12/9 스키마 v2): 원본에만 있고 Oxford 목록에 없는 단어(10개쯤)를 가리키면 앱에서 끊긴다
{
  const appIds = new Set(words.map((w) => w.id))
  const dangling = words.flatMap((w) => [...(w.nn ?? []), ...(w.conf ?? [])].filter((id) => !appIds.has(id)).map((id) => `${w.id}→${id}`))
  if (dangling.length) console.warn(`[build-words] 앱 목록에 없는 단어를 가리키는 nn·conf ${dangling.length}개: ${dangling.slice(0, 5).join(', ')}`)
}

// 폰이 새 자료를 읽을지 가르는 판 이름: 단어 전체(수준·품사 포함)로 셈한다 (12/9 D5: 예전엔 일부 필드만 섞은 10만 가지 해시라
// 수준·품사만 바뀌면 폰이 새 자료를 안 읽었다)
const version = `${words.length}-${lexicon.size}-${createHash('sha1').update(JSON.stringify(words)).digest('hex').slice(0, 16)}`
fs.writeFileSync(OUT, JSON.stringify({ version, words }))
const withContent = words.filter((w) => w.senses?.length).length
console.log(`[build-words] 단어 ${words.length}개 (뜻 있음 ${withContent}개) → src/data/oxford.generated.json`)
