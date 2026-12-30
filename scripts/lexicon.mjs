// 단어 원본 DB 명령 모음. 스키마와 쓰임은 data/lexicon/SCHEMA.md
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import {
  ROOT,
  withLock,
  HOOK_TYPES,
  blank,
  loadMotions,
  loadTags,
  parseCsv,
  parseSenses,
  readLexicon,
  sensesToText,
  slug,
  toCsv,
  today,
  validate,
  writeLexicon,
} from './lexicon-lib.mjs'

const [cmd, ...args] = process.argv.slice(2)
const opt = (name, dflt) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : dflt
}
const positional = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')))
const lines = (file) => fs.readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'))

const CSV_HEAD = ['id', 'lemma', 'pos', 'senses', 'example_en', 'example_ko', 'tags', 'motion', 'scene_text', 'scene_by', 'scene_weak', 'image_status', 'notes']

function goalInfo() {
  // 수준·학습 순서는 빌드 결과(oxford.generated.json)에서 읽는다 (Oxford 분류는 저장소에 없음)
  const f = path.join(ROOT, 'src', 'data', 'oxford.generated.json')
  if (!fs.existsSync(f)) throw new Error('먼저 node scripts/build-words.mjs 를 돌려 주세요')
  return new Map(JSON.parse(fs.readFileSync(f, 'utf8')).words.map((w) => [w.id, w]))
}

/*
 * 뜻 줄기 견주기 (12/24): 한글 뜻 끝말을 떼고 견줘 「품사만 바꾼 같은 뜻」(대답 / 대답하다)인지 어림한다.
 * 앱의 src/srs/pos.ts (koStem, sameStem) 와 같은 규칙이다. 한쪽을 고치면 다른 쪽도 같이 고친다
 */
const KO_SUFFIXES = ['하게하다', '시키다', '해지다', '스럽게', '스러운', '적으로', '하다', '되다', '지다', '적인', '로운', '롭게', '하게', '이다', '적', '한', '된', '히', '의', '인', '게']
const glossParts = (ko) =>
  ko
    .replace(/\([^)]*\)|\[[^\]]*\]/g, '')
    .split(/[,;·/]/)
    .map((p) => p.replace(/[~…\s]/g, ''))
    .filter(Boolean)
const koStem = (part) => {
  for (const s of KO_SUFFIXES) if (part.endsWith(s) && part.length - s.length >= 2) return part.slice(0, -s.length)
  return part
}
const sameStem = (a, b) => {
  const xs = glossParts(a).map(koStem)
  const ys = glossParts(b).map(koStem)
  return xs.some((x) => ys.some((y) => x === y || (Math.min(x.length, y.length) >= 2 && (x.startsWith(y) || y.startsWith(x)))))
}
/** 다른 품사 뜻 하나에 둘 수 있는 예문 수 (대표 뜻 예문의 상한 4개와 따로 센다) */
const POS_EXAMPLES_PER_SENSE = 2

const commands = {
  validate() {
    const map = readLexicon()
    const problems = validate(map)
    console.log(`단어 ${map.size}개, 문제 ${problems.length}건`)
    for (const p of problems.slice(0, 80)) console.log(' -', p)
    process.exitCode = problems.length ? 1 : 0
  },

  stats() {
    const map = readLexicon()
    const rows = [...map.values()]
    const count = (f) => rows.reduce((m, r) => (f(r) ?? []).concat([]).reduce((mm, k) => ((mm[k] = (mm[k] ?? 0) + 1), mm), m), {})
    console.log(`단어 ${rows.length}개`)
    console.log('주품사', count((r) => [r.pos[0]]))
    console.log('태그', count((r) => r.tags), `(태그 없음 ${rows.filter((r) => !r.tags.length).length})`)
    console.log('장면', count((r) => [r.scene ? `${r.scene.by}${r.scene.weak ? '(약함)' : ''}` : '없음']))
    console.log('그림', count((r) => [r.image?.status ?? 'none']))
    console.log('움직임', count((r) => [r.motion ?? '없음']))
    console.log('뜻 작성', count((r) => [`${r.by.content}${r.by.edited ? '+수정' : ''}`]))
  },

  'export-csv'() {
    const out = positional[0] ?? 'lexicon.csv'
    const rows = [CSV_HEAD]
    for (const r of readLexicon().values()) {
      rows.push([
        r.id,
        r.lemma,
        r.pos.join(','),
        sensesToText(r.senses),
        r.examples[0]?.en ?? '',
        r.examples[0]?.ko ?? '',
        r.tags.join(','),
        r.motion ?? '',
        r.scene?.text ?? '',
        r.scene?.by ?? '',
        r.scene?.weak ? '1' : '',
        r.image?.status ?? '',
        r.notes,
      ])
    }
    fs.writeFileSync(out, toCsv(rows))
    console.log(`${rows.length - 1}개 → ${out}`)
  },

  'import-csv'() {
    const file = positional[0]
    const map = readLexicon()
    const [head, ...rows] = parseCsv(fs.readFileSync(file, 'utf8'))
    const col = Object.fromEntries(head.map((h, i) => [h.trim(), i]))
    let changed = 0
    for (const row of rows) {
      const get = (k) => (col[k] === undefined ? undefined : (row[col[k]] ?? '').trim())
      const r = map.get(get('id'))
      if (!r) {
        console.warn(`없는 id 건너뜀: ${get('id')}`)
        continue
      }
      const before = JSON.stringify(r)
      if (get('pos') !== undefined) r.pos = get('pos').split(',').map((s) => s.trim()).filter(Boolean)
      if (get('senses') !== undefined && get('senses') !== sensesToText(r.senses)) {
        r.senses = parseSenses(get('senses'), r.pos[0])
        r.by.edited = true
      }
      if (get('example_en') !== undefined && get('example_en') !== (r.examples[0]?.en ?? '')) {
        r.examples[0] = { ...(r.examples[0] ?? {}), en: get('example_en') }
        r.by.edited = true
      }
      if (get('example_ko') !== undefined && get('example_ko') !== (r.examples[0]?.ko ?? '')) {
        r.examples[0] = { ...(r.examples[0] ?? { en: '' }), ko: get('example_ko') }
        r.by.edited = true
      }
      if (get('tags') !== undefined) r.tags = get('tags').split(',').map((s) => s.trim()).filter(Boolean)
      if (get('motion') !== undefined) r.motion = get('motion') || null
      if (get('scene_text') !== undefined && get('scene_text') !== (r.scene?.text ?? '')) {
        r.scene = get('scene_text') ? { ...(r.scene ?? {}), text: get('scene_text'), by: 'user', at: today() } : null
      }
      if (get('scene_weak') !== undefined && r.scene) r.scene.weak = get('scene_weak') === '1'
      if (get('image_status') !== undefined && get('image_status')) r.image = { ...(r.image ?? {}), status: get('image_status') }
      if (get('notes') !== undefined) r.notes = get('notes')
      if (JSON.stringify(r) !== before) {
        r.by.at = today()
        changed++
      }
    }
    writeLexicon(map)
    console.log(`${changed}개 바뀜`)
    commands.validate()
  },

  /** id|뜻|예문|해석 (에이전트 결과) */
  'import-content'() {
    const map = readLexicon()
    const by = opt('by', 'sonnet-5.5')
    const info = fs.existsSync(path.join(ROOT, 'src', 'data', 'oxford.generated.json')) ? goalInfo() : new Map()
    let n = 0
    for (const file of positional) {
      for (const line of lines(file)) {
        const [id, senses, en, ko] = line.split('|').map((s) => s?.trim())
        if (!id || !senses) continue
        const r = map.get(id) ?? blank(id)
        if (info.get(id)?.pos) r.pos = info.get(id).pos
        const before = JSON.stringify(r.senses ?? [])
        r.senses = parseSenses(senses, r.pos[0])
        r.examples = en ? [{ en, ...(ko ? { ko } : {}) }, ...r.examples.slice(1)] : r.examples
        // 12/10 K6: 뜻이 바뀌면 예문의 뜻 번호(s)는 옛 뜻 기준이라 지워서 다시 붙이게 한다 (todo example-senses 에 다시 나옴)
        if (JSON.stringify(r.senses) !== before) r.examples = r.examples.map(({ s: _s, ...e }) => e)
        // by 는 통째로 새로 쓰지 않고 펼쳐서 합친다 (예문·뜻 번호·외래어 확인 기록을 지우던 것)
        r.by = { ...r.by, content: by, at: today(), edited: false }
        map.set(id, r)
        n++
      }
    }
    writeLexicon(map)
    console.log(`뜻·예문 ${n}개 넣음 (${by})`)
  },

  /** id|짧은 뜻|장면[|태그,태그|weak|motion] */
  'import-scenes'() {
    const map = readLexicon()
    const by = opt('by', 'sonnet-5.5')
    const tags = loadTags()
    const motions = loadMotions()
    let n = 0
    for (const file of positional) {
      for (const line of lines(file)) {
        const [id, meaning, text, tagText, weak, motion] = line.split('|').map((s) => s?.trim())
        const r = map.get(id)
        if (!r) {
          console.warn(`단어 DB 에 없는 id 건너뜀: ${id}`)
          continue
        }
        r.scene = { meaning, text, by, weak: weak === '1' || weak === 'weak', at: today() }
        if (tagText) r.tags = [...new Set(tagText.split(',').map((s) => s.trim()).filter((t) => tags.has(t)))]
        if (motion !== undefined) r.motion = motions.has(motion) ? motion : null
        n++
      }
    }
    writeLexicon(map)
    console.log(`장면 ${n}개 넣음 (${by})`)
  },

  /**
   * id|새 예문(목표 단어 [괄호])|새 해석 — 예문이 대표 뜻이 아닌 단어의 예문 바꾸기.
   * 원래 예문은 버리지 않고 두 번째로 돌린다(다른 뜻의 예로 쓸모 있음). notes 의 「예문 고칠 것」 표시는 지운다.
   */
  'import-examples'() {
    const map = readLexicon()
    const by = opt('by', 'sonnet-5.5')
    let n = 0
    for (const file of positional) {
      for (const line of lines(file)) {
        const [id, en, ko] = line.split('|').map((s) => s?.trim())
        const r = map.get(id)
        if (!r || !en) continue
        const old = r.examples.filter((e) => e.en !== en)
        r.examples = [{ en, ...(ko ? { ko } : {}) }, ...old].slice(0, 3)
        r.notes = r.notes.replace(/( \/ )?예문이 대표 뜻과 다른 뜻 \(예문 고칠 것\)/g, '').replace(/^ \/ /, '')
        r.by = { ...r.by, examplesBy: by, at: today() }
        n++
      }
    }
    writeLexicon(map)
    console.log(`예문 ${n}개 바꿈 (${by})`)
  },

  /**
   * 외우기 자료 (12/11, data/inbox/STUDY-BRIEF.md) — 한 파일에 세 가지 줄:
   *   id|M|종류|기억 고리 한 줄      (종류: sound·part·scene·pair·ko, 「-」 면 고리 없음)
   *   id|C|make a [decision]|결정을 내리다   (자주 붙는 말, 단어당 2~3개)
   *   id|D|to leave someone or something for ever   (영영 풀이 한 줄, 대표 뜻)
   * 같은 단어의 C 줄은 파일에 나온 순서대로 모아 통째로 바꾼다. 사람이 고친 단어(by.edited)도 이 칸들은 바꾼다(원래 비어 있던 칸).
   */
  'import-study'() {
    const map = readLexicon()
    const by = opt('by', 'sonnet-5.5')
    const coll = new Map()
    const n = { M: 0, C: 0, D: 0, none: 0 }
    const bad = []
    const touched = new Set()
    for (const file of positional) {
      for (const line of lines(file)) {
        const cells = line.split('|').map((s) => s.trim())
        const [id, kind] = cells
        const r = map.get(id)
        if (!r) {
          bad.push(`없는 id: ${line}`)
          continue
        }
        if (kind === 'M') {
          const [type, ko] = [cells[2], cells.slice(3).join(' ')]
          // 「-」 = 고리 없음 (뒤 파일의 점검 줄이 앞 고리를 지울 수도 있다: data/inbox/study/zz-review-*.tsv)
          if (type === '-' || !ko || ko === '-') {
            delete r.hook
            n.none++
            touched.add(id)
            continue
          }
          if (!HOOK_TYPES.includes(type) || !/[가-힣]/.test(ko)) {
            bad.push(`고리 꼴: ${line}`)
            continue
          }
          r.hook = { type, ko }
          n.M++
        } else if (kind === 'C') {
          const [en, ko] = [cells[2], cells[3]]
          if (!en || !ko || (en.match(/\[[^\]]+\]/g) ?? []).length !== 1) {
            bad.push(`연어 꼴: ${line}`)
            continue
          }
          if (!coll.has(id)) coll.set(id, [])
          if (!coll.get(id).some((c) => c.en.toLowerCase() === en.toLowerCase())) coll.get(id).push({ en, ko })
        } else if (kind === 'D') {
          const def = cells.slice(2).join(' ').trim()
          if (!/^[A-Za-z(]/.test(def) || /[가-힣]/.test(def)) {
            bad.push(`풀이 꼴: ${line}`)
            continue
          }
          r.definition = def
          n.D++
        } else {
          bad.push(`모르는 줄: ${line}`)
          continue
        }
        touched.add(id)
      }
    }
    for (const [id, cs] of coll) {
      map.get(id).collocations = cs.slice(0, 3)
      n.C += Math.min(cs.length, 3)
    }
    for (const id of touched) map.get(id).by = { ...map.get(id).by, studyBy: by, studyAt: today() }
    writeLexicon(map)
    console.log(`기억 고리 ${n.M}개(고리 없음 ${n.none}) · 연어 ${n.C}개 · 영영 풀이 ${n.D}개 — 단어 ${touched.size}개 (${by})`)
    if (bad.length) console.log(`건너뜀 ${bad.length}줄:\n` + bad.slice(0, 30).join('\n'))
  },

  /**
   * id|예문 [단어]|해석 — 예문을 뒤에 덧붙이기 (복습마다 다른 예문을 쓰려고). 같은 문장은 건너뛰고 단어당 최대 4개.
   * 넷째 칸에 뜻 번호(1부터)를 준 「다른 뜻 예문」은 그 4개와 따로 세어 뜻마다 2개까지 (12/24: 예문이 이미 4개인 단어에도 다른 품사 예문을 넣게)
   */
  'add-examples'() {
    const map = readLexicon()
    const by = opt('by', 'sonnet-5.5')
    let n = 0
    let skipped = 0
    for (const file of positional) {
      for (const line of lines(file)) {
        // 넷째 칸(선택, 12/12): 몇 번째 뜻의 예문인지 — 함정 뜻 예문처럼 대표 뜻이 아닌 예문을 더할 때
        const [id, en, ko, si] = line.split('|').map((s) => s?.trim())
        const r = map.get(id)
        const s = si === undefined || si === '' ? undefined : Number(si)
        // 대표 뜻 예문은 4개까지, 다른 뜻 예문은 따로 세어 뜻마다 2개까지
        const full = r && (s ? r.examples.filter((e) => e.s === s).length >= POS_EXAMPLES_PER_SENSE : r.examples.filter((e) => !e.s).length >= 4)
        if (!r || !en || !/\[[^\]]+\]/.test(en) || r.examples.some((e) => e.en === en) || full || (s !== undefined && !(Number.isInteger(s) && s >= 0 && s < r.senses.length))) {
          skipped++
          continue
        }
        r.examples = [...r.examples, { en, ...(ko ? { ko } : {}), ...(s ? { s } : {}) }]
        r.by = { ...r.by, examplesBy: r.by?.examplesBy ?? by, moreExamplesBy: by, at: today() }
        n++
      }
    }
    writeLexicon(map)
    console.log(`예문 ${n}개 덧붙임, ${skipped}개 건너뜀 (${by})`)
  },

  /**
   * id|예문 번호|뜻 번호 — 예문이 몇 번째 뜻의 예문인지 (12/9 D2, data/inbox/EXAMPLE-SENSES-BRIEF.md).
   * 번호는 todo example-senses 가 보여 준 그대로(0부터). 예문 영어 첫 15글자를 넷째 칸에 주면 순서가 바뀌었어도 그 문장에 붙인다.
   */
  'import-example-senses'() {
    const map = readLexicon()
    const by = opt('by', 'sonnet-5.5')
    let n = 0
    const bad = []
    for (const file of positional) {
      for (const line of lines(file)) {
        const [id, ei, si, head] = line.split('|').map((s) => s?.trim())
        const r = map.get(id)
        const s = Number(si)
        let i = Number(ei)
        // 번호가 가리키는 문장이 첫 글자와 맞으면 그대로, 아니면 첫 글자로 찾는다 (첫 15글자가 같은 예문이 둘일 수 있어 번호가 먼저)
        if (r && head && !r.examples[i]?.en.startsWith(head)) {
          const at = r.examples.findIndex((e) => e.en.startsWith(head))
          if (at >= 0) i = at
        }
        if (!r || !r.examples[i] || !Number.isInteger(s) || s < 0 || s >= r.senses.length) {
          bad.push(line)
          continue
        }
        r.examples[i] = { ...r.examples[i], s }
        r.by = { ...r.by, exampleSensesBy: by }
        n++
      }
    }
    writeLexicon(map)
    console.log(`예문 뜻 번호 ${n}개 넣음 (${by})${bad.length ? `, 못 넣은 줄 ${bad.length}개: ${bad.slice(0, 5).join(' / ')}` : ''}`)
  },

  /**
   * 뜻의 쓰임 등급 (12/31, SCHEMA.md senses[].f): `id|뜻 번호|등급` 한 줄에 하나. 등급 1 = 자주, 2 = 가끔, 3 = 드묾.
   * 뜻 번호 0 은 대표 뜻(더 쉬운 줄이 따로 있는 줄의 새 단어 차례에 쓴다), 1 부터는 나머지 뜻(익힌 뒤 물어볼지에 쓴다).
   * 뜻 글이 바뀐 뒤에 옛 번호로 넣는 일을 막으려고 넷째 칸에 뜻 글 첫머리를 적으면 그것과 맞을 때만 넣는다
   */
  'import-sense-use'() {
    const map = readLexicon()
    const by = opt('by', '')
    let n = 0
    const bad = []
    for (const file of positional)
      for (const line of lines(file)) {
        const [id, si, fi, head] = line.split('|').map((s) => s?.trim())
        const r = map.get(id)
        const i = Number(si)
        const f = Number(fi)
        if (!r || !Number.isInteger(i) || !r.senses[i] || ![1, 2, 3].includes(f) || (head && !r.senses[i].ko.startsWith(head))) {
          bad.push(line)
          continue
        }
        r.senses[i] = { ...r.senses[i], f }
        if (by) r.by = { ...r.by, senseUseBy: by }
        n++
      }
    writeLexicon(map)
    console.log(`쓰임 등급 ${n}개 넣음${by ? ` (${by})` : ''}${bad.length ? `, 못 넣은 줄 ${bad.length}개: ${bad.slice(0, 5).join(' / ')}` : ''}`)
  },

  /**
   * 빈도 (12/9 C6): `id|zipf` 또는 `lemma|zipf` 한 줄에 하나 (lemma 면 그 표제어의 모든 품사 줄에). --source 로 출처를 남긴다.
   * Zipf = log10(10억 단어당 나온 수), 보통 1~7. 저장소가 공개라 원본 빈도 파일은 넣지 않고 값만 넣는다 (라이선스는 출처를 보고)
   */
  'import-cue'() {
    const map = readLexicon()
    const by = opt('by', '')
    let n = 0
    const count = [0, 0, 0]
    for (const file of positional)
      for (const line of lines(file)) {
        const [id, g] = line.split('|').map((s) => s?.trim())
        const v = Number(g)
        const r = map.get(id)
        if (!r?.image || ![0, 1, 2].includes(v)) continue
        r.image = { ...r.image, cue: v }
        if (by) r.by = { ...r.by, cueBy: by }
        count[v]++
        n++
      }
    writeLexicon(map)
    console.log(`그림 단서 등급 ${n}개 넣음 (2: ${count[2]} · 1: ${count[1]} · 0: ${count[0]})${by ? ` (${by})` : ''}`)
  },

  /**
   * 둘째 뜻 그림 장면 (12/12): `id|뜻 번호|짧은 영어 뜻|장면` 한 줄에 하나 → senseImages[뜻 번호]
   * 뜻 번호는 예문의 s 와 같다(1 = 둘째 뜻). 그때의 한글 뜻(ko)을 같이 적어 두고, 뜻이 바뀌면 빌드가 그림을 안 넣는다.
   */
  'import-sense-scenes'() {
    const map = readLexicon()
    const by = opt('by', 'opus-5.5')
    let n = 0
    const bad = []
    for (const file of positional)
      for (const line of lines(file)) {
        const [id, si, meaning, text] = line.split('|').map((s) => s?.trim())
        const s = Number(si)
        const r = map.get(id)
        if (!r || !Number.isInteger(s) || s < 1 || !r.senses[s] || !meaning || !text) {
          bad.push(line.slice(0, 60))
          continue
        }
        const old = r.senseImages?.[s]
        const keep = old && old.text === text && old.ko === r.senses[s].ko
        r.senseImages = { ...(r.senseImages ?? {}), [s]: keep ? old : { ko: r.senses[s].ko, meaning, text, by, at: today(), status: 'none' } }
        n++
      }
    writeLexicon(map)
    console.log(`둘째 뜻 장면 ${n}개 넣음${bad.length ? ` · 못 넣음 ${bad.length}: ${bad.join(' / ')}` : ''}`)
  },

  'import-freq'() {
    const map = readLexicon()
    const source = opt('source', '')
    // --as lfreq (12/31): 변화형까지 합친 빈도. 새 단어 차례에만 쓴다 (SCHEMA.md). 없으면 예전대로 freq
    const field = opt('as', 'freq') === 'lfreq' ? 'lfreq' : 'freq'
    const byLemma = new Map()
    for (const r of map.values()) (byLemma.get(r.lemma) ?? byLemma.set(r.lemma, []).get(r.lemma)).push(r)
    let n = 0
    for (const file of positional)
      for (const line of lines(file)) {
        const [key, z] = line.split('|').map((s) => s?.trim())
        const v = Math.round(Number(z) * 100) / 100
        if (!key || !Number.isFinite(v)) continue
        for (const r of key.includes('#') ? [map.get(key)].filter(Boolean) : byLemma.get(key) ?? []) {
          r[field] = v
          if (source) r.by = { ...r.by, [`${field}By`]: source }
          n++
        }
      }
    writeLexicon(map)
    console.log(`빈도(${field}) ${n}줄 넣음${source ? ` (${source})` : ''}`)
  },

  /**
   * 한국어 외래어 (12/9, data/inbox/LOANWORDS-BRIEF.md). 한 줄에 한 단어:
   *   id|-                       외래어 아님 (확인함)
   *   id|컨셉|same               한국에서 쓰는 뜻이 대표 뜻과 같음
   *   id|버그|diff|프로그램 오류     한국에서는 대표 뜻이 아닌 다른 (영어에도 있는) 뜻으로 씀 — 넷째 칸 = 한국에서 쓰는 뜻
   *   id|로열티|ff|저작권 사용료     콩글리시: 한국에서 쓰는 뜻이 이 영어 단어의 뜻이 아님 (뜻 확인 4지선다의 틀린 보기로 씀)
   * 확인한 단어는 by.loanBy 를 남긴다 (다시 돌릴 때 건너뛰려고)
   */
  /**
   * 검수 고침 넣기 (12/13): `id|칸|종류|문제|고칠 안` (코덱스 전수 검수 결과, data/inbox/qa/).
   * 칸 = senses.N(N 이 뜻 수 이상이면 새 뜻을 끝에 더함) · examples.N.en · examples.N.ko · examples.N.s · definition.
   * 뜻 글을 바꾸면 그 뜻의 둘째 뜻 그림(senseImages)의 ko 도 따라 바꿔 그림을 살린다. --log <파일> 로 바뀐 칸(옛 글 → 새 글)을 남긴다(음성 다시 만들 목록).
   */
  'apply-qa'() {
    const map = readLexicon()
    const by = opt('by', 'codex/gpt-6.2-sol')
    const logFile = opt('log', '')
    const rows = positional.flatMap((f) => lines(f)).map((l) => l.split('|').map((s) => s.trim()))
    // 뜻부터(새 뜻을 더한 뒤 예문 뜻 번호를 맞추게), 같은 단어 안에서는 번호 순
    const rank = (f) => (f.startsWith('senses.') ? 0 : f.startsWith('examples.') && !f.endsWith('.s') ? 1 : f === 'definition' ? 1 : 2)
    rows.sort((a, b) => rank(a[1]) - rank(b[1]) || a[0].localeCompare(b[0]) || a[1].localeCompare(b[1], undefined, { numeric: true }))
    const log = []
    const bad = []
    let n = 0
    for (const [id, field, , , fix] of rows) {
      const r = map.get(id)
      if (!r || !fix || fix === '-') {
        bad.push(`${id} ${field}`)
        continue
      }
      let m
      if ((m = field.match(/^senses\.(\d+)$/))) {
        const i = Number(m[1])
        if (i >= r.senses.length) {
          r.senses = [...r.senses, { ko: fix }]
          log.push([id, `senses.${r.senses.length - 1}`, '', fix])
        } else {
          const old = r.senses[i].ko
          r.senses[i] = { ...r.senses[i], ko: fix }
          if (r.senseImages?.[i]) r.senseImages[i] = { ...r.senseImages[i], ko: fix }
          log.push([id, field, old, fix])
        }
      } else if ((m = field.match(/^examples\.(\d+)\.(en|ko|s)$/))) {
        const e = r.examples[Number(m[1])]
        if (!e) {
          bad.push(`${id} ${field}`)
          continue
        }
        if (m[2] === 's') {
          const s = Number(fix)
          if (!Number.isInteger(s) || s < 0 || s >= r.senses.length) {
            bad.push(`${id} ${field}`)
            continue
          }
          const { s: _old, ...rest } = e
          r.examples[Number(m[1])] = s ? { ...rest, s } : rest
        } else {
          if (m[2] === 'en' && (fix.match(/\[/g) || []).length !== 1) {
            bad.push(`${id} ${field}`)
            continue
          }
          log.push([id, field, e[m[2]] ?? '', fix])
          r.examples[Number(m[1])] = { ...e, [m[2]]: fix }
        }
      } else if (field === 'definition') {
        log.push([id, field, r.definition ?? '', fix])
        r.definition = fix
      } else {
        bad.push(`${id} ${field}`)
        continue
      }
      r.by = { ...r.by, qaBy: by, qaAt: today() }
      n++
    }
    writeLexicon(map)
    if (logFile) fs.writeFileSync(logFile, log.map((x) => x.join('|')).join('\n') + '\n')
    console.log(`검수 고침 ${n}곳 넣음${bad.length ? ` · 못 넣음 ${bad.length}: ${bad.slice(0, 8).join(', ')}` : ''}`)
  },

  /**
   * 밈 그림 장면 (12/13): `id|짧은 영어 뜻|장면(MEME 이 주인공)` → 단어 칸 meme. 그림은 run.mjs --meme (캐릭터를 고른 뒤)
   */
  'import-meme-scenes'() {
    const map = readLexicon()
    const by = opt('by', 'codex/gpt-6.2-sol')
    let n = 0
    const bad = []
    for (const file of positional)
      for (const line of lines(file)) {
        const [id, meaning, text] = line.split('|').map((s) => s?.trim())
        const r = map.get(id)
        if (!r || !meaning || !text) {
          bad.push(line.slice(0, 60))
          continue
        }
        if (r.meme?.text === text) continue
        r.meme = { meaning, text, by, at: today(), status: 'none' }
        n++
      }
    writeLexicon(map)
    console.log(`밈 장면 ${n}개 넣음${bad.length ? ` · 못 넣음 ${bad.length}: ${bad.join(' / ')}` : ''}`)
  },

  'import-loans'() {
    const map = readLexicon()
    const by = opt('by', 'sonnet-5.5')
    let loan = 0
    let none = 0
    const bad = []
    for (const file of positional)
      for (const line of lines(file)) {
        const [id, ko, kind, note] = line.split('|').map((s) => s?.trim())
        const r = map.get(id)
        if (!r) {
          bad.push(line)
          continue
        }
        if (ko === '-') {
          delete r.loan
          none++
        } else if (ko && /[가-힣]/.test(ko) && (kind === 'same' || ((kind === 'diff' || kind === 'ff') && note))) {
          r.loan = { ko, same: kind === 'same', ...(kind !== 'same' ? { note } : {}), ...(kind === 'ff' ? { ff: true } : {}) }
          loan++
        } else {
          bad.push(line)
          continue
        }
        r.by = { ...r.by, loanBy: by }
      }
    writeLexicon(map)
    console.log(`외래어 ${loan}개 · 외래어 아님 ${none}개 (${by})${bad.length ? `, 못 넣은 줄 ${bad.length}개: ${bad.slice(0, 5).join(' / ')}` : ''}`)
  },

  /** id|type|parts|ko|family|sure — 어원 (data/inbox/ETYM-BRIEF.md). none 이면 지운다 */
  'import-etymology'() {
    const map = readLexicon()
    const by = opt('by', 'sonnet-5.5')
    let n = 0
    let skipped = 0
    for (const file of positional) {
      for (const line of lines(file)) {
        const [id, type, parts, ko, family, sure] = line.split('|').map((s) => s?.trim())
        const r = map.get(id)
        if (!r || !type) {
          skipped++
          continue
        }
        if (type === 'none' || !ko) {
          delete r.etymology
          delete r.family
          continue
        }
        r.etymology = {
          type,
          ...(parts ? { parts: parts.split(' + ').map((p) => { const i = p.indexOf('='); return i < 0 ? { text: p.trim(), ko: '' } : { text: p.slice(0, i).trim(), ko: p.slice(i + 1).trim() } }) } : {}),
          ko,
          sure: sure === '1',
          by,
        }
        const fam = (family ?? '').split(',').map((s) => s.trim()).filter(Boolean)
        if (fam.length) r.family = fam
        else delete r.family
        n++
      }
    }
    writeLexicon(map)
    console.log(`어원 ${n}개 넣음, ${skipped}개 건너뜀 (${by})`)
  },

  /** id|story — 어원 역사 이야기 (2~3문장). - 이면 건너뛴다. 어원이 있는 단어에만 */
  'import-etym-story'() {
    const map = readLexicon()
    let n = 0
    let skipped = 0
    for (const file of positional) {
      for (const line of lines(file)) {
        const i = line.indexOf('|')
        const id = line.slice(0, i).trim()
        const story = line.slice(i + 1).trim()
        const r = map.get(id)
        if (!r?.etymology || !story || story === '-') {
          skipped++
          continue
        }
        r.etymology.story = story
        n++
      }
    }
    writeLexicon(map)
    console.log(`어원 이야기 ${n}개 넣음, ${skipped}개 건너뜀`)
  },

  /** id|유의어,유의어|반의어,반의어 — 대표 뜻 기준 (빈칸이면 지움) */
  'import-synonyms'() {
    const map = readLexicon()
    let n = 0
    let skipped = 0
    for (const file of positional) {
      for (const line of lines(file)) {
        const [id, syn, ant] = line.split('|').map((s) => s?.trim() ?? '')
        const r = map.get(id)
        if (!r) {
          skipped++
          continue
        }
        const list = (s) => [...new Set(s.split(',').map((x) => x.trim()).filter((x) => x && x.toLowerCase() !== r.lemma.toLowerCase()))].slice(0, 3)
        const sy = list(syn)
        const an = list(ant).slice(0, 2)
        if (sy.length) r.synonyms = sy
        else delete r.synonyms
        if (an.length) r.antonyms = an
        else delete r.antonyms
        n++
      }
    }
    writeLexicon(map)
    console.log(`유의어·반의어 ${n}개 넣음, ${skipped}개 건너뜀`)
  },

  /** id|태그,태그|motion — 태그·움직임만 고치기 */
  'import-tags'() {
    const map = readLexicon()
    const tags = loadTags()
    const motions = loadMotions()
    let n = 0
    for (const file of positional) {
      for (const line of lines(file)) {
        const [id, tagText, motion] = line.split('|').map((s) => s?.trim())
        const r = map.get(id)
        if (!r) continue
        r.tags = [...new Set((tagText ?? '').split(',').map((s) => s.trim()).filter((t) => tags.has(t)))]
        if (motion !== undefined) r.motion = motions.has(motion) ? motion : null
        n++
      }
    }
    writeLexicon(map)
    console.log(`태그 ${n}개 넣음`)
  },

  /** 묶음 폴더(words.txt + cells/*.webp)의 그림을 "done" 으로 */
  'set-images'() {
    const map = readLexicon()
    const dir = path.resolve(positional[0])
    const by = opt('by', 'codex/gpt-6.2-sol')
    const status = opt('status', 'done')
    const rel = path.relative(path.join(ROOT, '..'), dir).replace(/\\/g, '/')
    let n = 0
    for (const id of lines(path.join(dir, 'words.txt')).map((s) => s.trim())) {
      const s = slug(id)
      const r = map.get(id)
      if (!r) continue
      const has = fs.existsSync(path.join(dir, 'cells', `${s}.webp`))
      r.image = { status: has ? status : 'none', src: has ? `${rel}/cells/${s}.webp` : null, by, at: today() }
      n++
    }
    writeLexicon(map)
    console.log(`그림 ${n}개 표시 (${status})`)
  },

  /** 다 그린 그림(image.status=done, src 있음)을 앱용 크기로 public/img/words/ 에 넣고 image.file 을 적는다 */
  'publish-images'() {
    const map = readLexicon()
    const WORK = path.join(ROOT, '..')
    const pairs = []
    const targets = []
    for (const r of map.values()) {
      if (r.image?.status !== 'done' || !r.image.src) continue
      const src = path.join(WORK, r.image.src)
      if (!fs.existsSync(src)) {
        console.warn(`원본 그림이 없음: ${r.id} (${r.image.src})`)
        continue
      }
      const file = `img/words/${slug(r.id)}.webp`
      const dst = path.join(ROOT, 'public', file)
      // 이미 넣었고 원본이 더 새롭지 않으면 건너뜀
      if (r.image.file === file && fs.existsSync(dst) && fs.statSync(dst).mtimeMs >= fs.statSync(src).mtimeMs) continue
      pairs.push([src, dst])
      targets.push([r.image, file])
    }
    // 밈 그림 (12/13): meme → img/meme/<slug>.webp
    for (const r of map.values()) {
      const im = r.meme
      if (!im || im.status !== 'done' || !im.src) continue
      const src = path.join(WORK, im.src)
      if (!fs.existsSync(src)) {
        console.warn(`원본 그림이 없음: ${r.id} 밈 (${im.src})`)
        continue
      }
      const file = `img/meme/${slug(r.id)}.webp`
      const dst = path.join(ROOT, 'public', file)
      if (im.file === file && fs.existsSync(dst) && fs.statSync(dst).mtimeMs >= fs.statSync(src).mtimeMs) continue
      pairs.push([src, dst])
      targets.push([im, file])
    }
    // 둘째 뜻 그림 (12/12): senseImages[s] → img/words/<slug>-s<s>.webp
    for (const r of map.values())
      for (const [s, im] of Object.entries(r.senseImages ?? {})) {
        if (im.status !== 'done' || !im.src) continue
        const src = path.join(WORK, im.src)
        if (!fs.existsSync(src)) {
          console.warn(`원본 그림이 없음: ${r.id} 뜻 ${s} (${im.src})`)
          continue
        }
        const file = `img/words/${slug(r.id)}-s${s}.webp`
        const dst = path.join(ROOT, 'public', file)
        if (im.file === file && fs.existsSync(dst) && fs.statSync(dst).mtimeMs >= fs.statSync(src).mtimeMs) continue
        pairs.push([src, dst])
        targets.push([im, file])
      }
    if (pairs.length) {
      const list = path.join(os.tmpdir(), `duo-publish-${Date.now()}.json`)
      fs.writeFileSync(list, JSON.stringify(pairs))
      const out = execFileSync('python', [path.join(ROOT, 'scripts', 'publish_images.py'), list]).toString()
      fs.rmSync(list)
      for (const [im, file] of targets) im.file = file
      writeLexicon(map)
      console.log(`그림 넣음: ${out.trim()}`)
    } else console.log('새로 넣을 그림 없음')
  },

  /** 장면이 필요한 목표 단어를 학습 순서대로 N 개씩: todo scene|opus|fable N 폴더 */
  todo() {
    const [kind, per = '450', outDir = 'data/todo/' + positional[0]] = positional
    const info = goalInfo()
    const goal = new Set(opt('levels', 'B2,C1').split(','))
    // example-senses (12/9 D2): 뜻이 둘 넘고 예문이 있는데 뜻 번호(s)가 아직 없는 단어. 목표 수준 먼저
    //   한 줄: id \t 뜻 목록(0: … ‖ 1: …) \t 예문 목록(0: … ‖ 1: …)
    if (kind === 'example-senses') {
      const lv = (id) => (goal.has(info.get(id)?.level) ? 0 : 1)
      const rows = [...readLexicon().values()]
        .filter((r) => r.senses.length > 1 && r.examples.some((e) => e.s === undefined))
        .sort((a, b) => lv(a.id) - lv(b.id) || (info.get(a.id)?.rank ?? 0) - (info.get(b.id)?.rank ?? 0))
      fs.rmSync(outDir, { recursive: true, force: true })
      fs.mkdirSync(outDir, { recursive: true })
      const n = Number(per)
      const num = (xs) => xs.map((x, i) => `${i}: ${x}`).join(' ‖ ')
      for (let i = 0; i * n < rows.length; i++)
        fs.writeFileSync(
          path.join(outDir, `part-${String(i + 1).padStart(2, '0')}.tsv`),
          rows
            .slice(i * n, (i + 1) * n)
            .map((r) => [r.id, num(r.senses.map((s) => (s.pos ? `(${s.pos}) ${s.ko}` : s.ko))), num(r.examples.map((e) => e.en))].join('\t'))
            .join('\n') + '\n',
        )
      console.log(`example-senses: ${rows.length}개(예문 ${rows.reduce((a, r) => a + r.examples.length, 0)}개)를 ${Math.ceil(rows.length / n)}개 파일로 → ${outDir}`)
      return
    }
    // sense-use (12/31, docs/handoff/core-first.md): 쓰임 등급(senses[].f)이 아직 없는 뜻. 번호를 붙여 한 파일에 per 개씩
    //   대상: 대표 뜻이 아닌 뜻 전부 + 더 쉬운 줄이 따로 있는 줄(account#v)의 대표 뜻(글자 모양의 빈도를 못 쓰는 줄)
    //   한 줄: 번호 \t id \t 뜻 번호 \t 수준 \t 대표 뜻 \t 물을 뜻   (대표 뜻을 묻는 줄은 물을 뜻 자리에 「= 쉬운 줄의 뜻」)
    if (kind === 'sense-use') {
      const LV = ['A1', 'A2', 'B1', 'B2', 'C1']
      const all = [...readLexicon().values()].filter((r) => info.has(r.id))
      const rowsOf = new Map()
      for (const r of all) (rowsOf.get(r.lemma) ?? rowsOf.set(r.lemma, []).get(r.lemma)).push(r)
      const li = (id) => LV.indexOf(info.get(id)?.level)
      const rows = []
      for (const r of [...all].sort((a, b) => (a.id < b.id ? -1 : 1))) {
        const easier = rowsOf.get(r.lemma).filter((x) => li(x.id) >= 0 && li(x.id) < li(r.id))
        const tag = (s) => (s.pos ? `(${s.pos}) ${s.ko}` : s.ko)
        if (easier.length && !r.senses[0]?.f && r.senses.length) rows.push([r.id, 0, info.get(r.id)?.level ?? '', `(${r.pos[0]}) ${r.senses[0].ko}`, `= 쉬운 줄: ${easier.map((x) => `${x.id} ${x.senses[0]?.ko ?? ''}`).join(' / ')}`])
        r.senses.forEach((s, i) => {
          if (i > 0 && !s.f) rows.push([r.id, i, info.get(r.id)?.level ?? '', `(${r.pos[0]}) ${r.senses[0].ko}`, tag(s)])
        })
      }
      fs.rmSync(outDir, { recursive: true, force: true })
      fs.mkdirSync(outDir, { recursive: true })
      const n = Number(per)
      for (let i = 0; i * n < rows.length; i++)
        fs.writeFileSync(path.join(outDir, `part-${String(i + 1).padStart(2, '0')}.tsv`), rows.slice(i * n, (i + 1) * n).map((x, k) => [i * n + k + 1, ...x].join('\t')).join('\n') + '\n')
      console.log(`sense-use: 등급 없는 뜻 ${rows.length}개(대표 뜻 ${rows.filter((x) => x[1] === 0).length}개)를 ${Math.ceil(rows.length / n)}개 파일로 → ${outDir}`)
      return
    }
    // pos-examples (12/24, docs/handoff/pos-senses.md): 예문이 없는 다른 품사 뜻. 목표 수준 먼저
    //   그 품사가 같은 표제어의 다른 줄로 따로 있으면 그 줄의 예문이 맡으므로 뺀다
    //   --only diff = 대표 뜻과 뜻이 다른 것만(「다른 뜻」 카드가 되는 것), same = 품사만 바꾼 같은 뜻만(빈칸 문장에 바로 나오는 것)
    //   한 줄: id \t 뜻 번호 \t (품사) 뜻 \t 대표 뜻 \t same|diff \t 수준
    if (kind === 'pos-examples') {
      const only = opt('only', 'all')
      const all = [...readLexicon().values()]
      const rowsOf = new Map()
      for (const r of all) (rowsOf.get(r.lemma) ?? rowsOf.set(r.lemma, []).get(r.lemma)).push(r)
      const lv = (id) => (goal.has(info.get(id)?.level) ? 0 : 1)
      const rows = []
      for (const r of all) {
        const main = r.pos[0]
        const siblings = new Set(rowsOf.get(r.lemma).filter((x) => x.id !== r.id).map((x) => x.pos[0]))
        const own = r.senses.filter((s) => (s.pos ?? main) === main).map((s) => s.ko)
        r.senses.forEach((s, i) => {
          if (i === 0 || !s.pos || s.pos === main || siblings.has(s.pos) || r.examples.some((e) => e.s === i)) return
          const kin = own.some((ko) => sameStem(ko, s.ko)) ? 'same' : 'diff'
          if (only !== 'all' && only !== kin) return
          rows.push([r.id, i, `(${s.pos}) ${s.ko}`, `(${main}) ${r.senses[0].ko}`, kin, info.get(r.id)?.level ?? ''])
        })
      }
      rows.sort((a, b) => lv(a[0]) - lv(b[0]) || (info.get(a[0])?.rank ?? 0) - (info.get(b[0])?.rank ?? 0) || a[1] - b[1])
      fs.rmSync(outDir, { recursive: true, force: true })
      fs.mkdirSync(outDir, { recursive: true })
      const n = Number(per)
      for (let i = 0; i * n < rows.length; i++)
        fs.writeFileSync(path.join(outDir, `part-${String(i + 1).padStart(2, '0')}.tsv`), rows.slice(i * n, (i + 1) * n).map((x) => x.join('\t')).join('\n') + '\n')
      const count = (k) => rows.filter((x) => x[4] === k).length
      console.log(`pos-examples: 다른 품사 뜻 ${rows.length}개(단어 ${new Set(rows.map((x) => x[0])).size}개, 뜻이 다른 것 ${count('diff')}, 품사만 바꾼 것 ${count('same')}, 목표 수준 ${rows.filter((x) => lv(x[0]) === 0).length})를 ${Math.ceil(rows.length / n)}개 파일로 → ${outDir}`)
      return
    }
    // loanwords (12/9): 목표 수준 단어 중 외래어를 아직 확인 안 한 것. 한 줄: id \t 품사 \t 뜻 목록(0: … ‖ 1: …)
    if (kind === 'loanwords') {
      const rows = [...readLexicon().values()]
        .filter((r) => goal.has(info.get(r.id)?.level) && !r.by?.loanBy && r.senses.length)
        .sort((a, b) => (info.get(a.id)?.rank ?? 0) - (info.get(b.id)?.rank ?? 0))
      fs.rmSync(outDir, { recursive: true, force: true })
      fs.mkdirSync(outDir, { recursive: true })
      const n = Number(per)
      for (let i = 0; i * n < rows.length; i++)
        fs.writeFileSync(
          path.join(outDir, `part-${String(i + 1).padStart(2, '0')}.tsv`),
          rows
            .slice(i * n, (i + 1) * n)
            .map((r) => [r.id, r.pos.join(','), r.senses.map((s, k) => `${k}: ${s.pos ? `(${s.pos}) ` : ''}${s.ko}`).join(' ‖ ')].join('\t'))
            .join('\n') + '\n',
        )
      console.log(`loanwords: ${rows.length}개를 ${Math.ceil(rows.length / n)}개 파일로 → ${outDir}`)
      return
    }
    // study (12/11): 외우기 자료(기억 고리·연어·영영 풀이)가 아직 없는 단어, 학습 순서(수준 → rank)
    //   한 줄: id \t 품사 \t 뜻 목록(0: … ‖ 1: …) \t 첫 예문 \t 확실한 어원 한 줄 \t 외래어
    // examples-new (12/11): 예문이 하나도 없는 단어 (A1·A2) — id \t 품사 \t 뜻 목록
    if (kind === 'study' || kind === 'examples-new') {
      const lv = [...goal]
      const rows = [...readLexicon().values()]
        .filter((r) => goal.has(info.get(r.id)?.level) && r.senses.length)
        .filter((r) => (kind === 'study' ? !r.by?.studyBy : !r.examples.length))
        .sort((a, b) => lv.indexOf(info.get(a.id)?.level) - lv.indexOf(info.get(b.id)?.level) || (info.get(a.id)?.rank ?? 0) - (info.get(b.id)?.rank ?? 0))
      fs.rmSync(outDir, { recursive: true, force: true })
      fs.mkdirSync(outDir, { recursive: true })
      const n = Number(per)
      const senses = (r) => r.senses.map((s, k) => `${k}: ${s.pos ? `(${s.pos}) ` : ''}${s.ko}`).join(' ‖ ')
      for (let i = 0; i * n < rows.length; i++)
        fs.writeFileSync(
          path.join(outDir, `part-${String(i + 1).padStart(2, '0')}.tsv`),
          rows
            .slice(i * n, (i + 1) * n)
            .map((r) =>
              kind === 'study'
                ? [r.id, r.pos.join(','), senses(r), r.examples[0]?.en ?? '', r.etymology?.sure ? r.etymology.ko : '', r.loan ? r.loan.ko : ''].join('\t')
                : [r.id, r.pos.join(','), senses(r)].join('\t'),
            )
            .join('\n') + '\n',
        )
      console.log(`${kind}: ${rows.length}개를 ${Math.ceil(rows.length / n)}개 파일로 → ${outDir}`)
      return
    }
    // content: 아직 뜻이 없는 Oxford 단어 (B1 등 새 수준을 채울 때) — id·품사만
    if (kind === 'content') {
      const lex = readLexicon()
      const rows = [...info.values()]
        .filter((w) => goal.has(w.level) && !(lex.get(w.id)?.senses.length))
        .sort((a, b) => a.rank - b.rank)
      fs.rmSync(outDir, { recursive: true, force: true })
      fs.mkdirSync(outDir, { recursive: true })
      const n = Number(per)
      for (let i = 0; i * n < rows.length; i++)
        fs.writeFileSync(
          path.join(outDir, `part-${String(i + 1).padStart(2, '0')}.tsv`),
          rows
            .slice(i * n, (i + 1) * n)
            .map((w) => [w.id, w.pos.join(','), w.level].join('\t'))
            .join('\n') + '\n',
        )
      console.log(`content: ${rows.length}개를 ${Math.ceil(rows.length / n)}개 파일로 → ${outDir}`)
      return
    }
    const rows = [...readLexicon().values()]
      .filter((r) => kind === 'examples' || goal.has(info.get(r.id)?.level))
      .filter((r) => kind === 'examples' || (r.image?.status !== 'done' && r.image?.status !== 'skip'))
      .filter((r) =>
        kind === 'examples' ? r.examples.length > 0 : kind === 'scene' ? !r.scene : kind === 'opus' ? r.scene?.weak && r.scene.by === 'sonnet-5.5' : kind === 'fable' ? r.scene?.weak && r.scene.by === 'opus-5.5' : false,
      )
      // 앱의 학습 순서와 같게: 목표 수준 순(B2 → C1), 같은 수준 안에서는 섞인 순서(rank)
      .sort((a, b) => {
        const lv = [...goal]
        const la = lv.indexOf(info.get(a.id)?.level)
        const lb = lv.indexOf(info.get(b.id)?.level)
        return (la < 0 ? 9 : la) - (lb < 0 ? 9 : lb) || (info.get(a.id)?.rank ?? 0) - (info.get(b.id)?.rank ?? 0)
      })
    fs.rmSync(outDir, { recursive: true, force: true })
    fs.mkdirSync(outDir, { recursive: true })
    const n = Number(per)
    for (let i = 0; i * n < rows.length; i++) {
      const part = rows.slice(i * n, (i + 1) * n)
      fs.writeFileSync(
        path.join(outDir, `part-${String(i + 1).padStart(2, '0')}.tsv`),
        part
          .map((r) =>
            [r.id, r.pos.join(','), sensesToText(r.senses), r.examples[0]?.en ?? '', kind === 'examples' ? r.examples[0]?.ko ?? '' : r.scene?.text ?? ''].join('\t'),
          )
          .join('\n') + '\n',
      )
    }
    console.log(`${kind}: ${rows.length}개를 ${Math.ceil(rows.length / n)}개 파일로 → ${outDir}`)
  },
}

if (!commands[cmd]) {
  console.log('명령: ' + Object.keys(commands).join(', ') + '  (자세한 쓰임은 data/lexicon/SCHEMA.md)')
  process.exitCode = 1
} else if (['import-csv', 'import-content', 'import-scenes', 'import-etymology', 'import-etym-story', 'import-synonyms', 'import-tags', 'import-examples', 'add-examples', 'import-example-senses', 'import-freq', 'import-sense-use', 'import-cue', 'import-sense-scenes', 'import-loans', 'import-study', 'set-images', 'publish-images', 'apply-qa', 'import-meme-scenes'].includes(cmd)) {
  // 고치는 명령은 잠금을 잡고 (그림 실행기와 동시에 돌아도 서로 덮어쓰지 않게)
  withLock(() => commands[cmd]())
} else {
  commands[cmd]()
}
