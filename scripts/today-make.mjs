/*
 * 「오늘의 역사」 만들기 (12/21). today-collect.mjs 가 받은 자료로 단계마다 돌린다 (중간 결과는 저장소 밖 work/duo-assets/today-history/).
 *   node scripts/today-make.mjs cand            날마다 후보 목록 → cand.json
 *   node scripts/today-make.mjs pick [MM ...]   코덱스가 후보 번호로 고르기 → pick/*.json
 *   node scripts/today-make.mjs info            고른 문서의 첫머리와 자유 이용 사진 → info.json
 *   node scripts/today-make.mjs write [MM ...]  코덱스가 원문만 보고 쓰기 → write/*.json
 *   node scripts/today-make.mjs check [MM ...]  다른 판에서 원문과 다시 대조 → check/*.json
 *   node scripts/today-make.mjs build           public/today/MM.json
 * 사실은 후보와 문서 첫머리에 있는 것만 쓴다. 고친 것은 fixes.json({ "12-21.media": { t: … } })에 적으면 build 가 덮어쓴다.
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const OUT = process.env.TODAY_DIR ?? path.resolve(ROOT, '../duo-assets/today-history')
const at = (...x) => path.join(OUT, ...x)
const read = (f, d) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : d)
const save = (f, x) => (mkdirSync(path.dirname(f), { recursive: true }), writeFileSync(f, JSON.stringify(x, null, 1)))
const rest = (ms) => new Promise((ok) => setTimeout(ok, ms))
const p2 = (n) => String(n).padStart(2, '0')
const DAYS = Array.from({ length: 366 }, (_, i) => new Date(Date.UTC(2024, 0, 1 + i))).map((d) => `${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`)
const KINDS = ['media', 'history']

// ── 후보 ─────────────────────────────────────────────
/** 위키 글 → 보통 글과 가리키는 문서들 (굵은 글씨 = 그 사건의 주인공 문서를 먼저) */
function clean(s) {
  const links = []
  const bold = [...s.matchAll(/'''[^']*?\[\[([^\]|#]+)/g)].map((m) => m[1].trim())
  let t = s.replace(/<!--.*?-->/gs, '').replace(/<ref[^>]*\/>/g, '').replace(/<ref.*?<\/ref>/gs, '')
  t = t.replace(/\{\{(?:nowrap|lang\|\w+|ill|llang\|\w+|언어링크\|\w+|USS|HMS)\|([^{}|]*)[^{}]*\}\}/gi, '$1').replace(/\{\{[^{}]*\}\}/g, '').replace(/\{\{[^{}]*\}\}/g, '')
  t = t.replace(/\[\[(?:파일|File|Image|그림):[^\]]*\]\]/gi, '')
  t = t.replace(/\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g, (_, a, b) => (links.push(a.split('#')[0].trim()), b ?? a))
  t = t.replace(/\[https?:\S+\s*([^\]]*)\]/g, '$1').replace(/'{2,}/g, '').replace(/&nbsp;|&#160;/g, ' ').replace(/&ndash;/g, '–').replace(/<[^>]+>/g, '').replace(/''/g, '').replace(/\s+/g, ' ').trim()
  return { t, links: [...new Set([...bold, ...links])].filter((x) => !/^\d+년?$|^\d+월|:/.test(x)).slice(0, 7) }
}
const YEAR = /^[|*:\s]*(?:\[\[)?(\d{1,4})(?:년)?(?:\|[^\]]*)?(?:\]\])?(?:년)?\s*(?:–|—|-|:|&ndash;)\s*(.+)$/

function cand() {
  const sel = read(at('pages/en-sel.json'), {})
  const day = read(at('pages/en-day.json'), {})
  const ko = read(at('pages/ko-day.json'), {})
  const kr = read(at('wikidata-kr.json'), [])
  const krId = new Set(kr.map((x) => x.id))
  const wd = [...kr, ...read(at('wikidata.json'), []).filter((x) => x.en && !krId.has(x.id))]
  const all = {}
  for (const k of DAYS) {
    const out = []
    const seen = new Set()
    const add = (src, y, raw) => {
      const c = clean(raw)
      if (c.t.length < 8) return
      const key = `${y}|${(c.links[0] ?? c.t.slice(0, 24)).toLowerCase()}`
      if (seen.has(key)) return
      seen.add(key)
      out.push({ id: `${src}${out.length + 1}`, y, text: c.t.replace(/\(pictured\)|\(illustrated\)/g, '').slice(0, 300), links: c.links, src })
    }
    for (const chunk of (sel[k] ?? '').split('\n')) {
      const m = chunk.match(YEAR)
      if (m) add('s', +m[1], m[2])
    }
    const ev = (day[k] ?? '').match(/==\s*Events\s*==([\s\S]*?)\n==\s*Births\s*==/)?.[1] ?? ''
    for (const line of ev.split('\n')) {
      const m = line.match(YEAR)
      if (m) add('e', +m[1], m[2])
    }
    let sec = ''
    let y = null
    for (const line of (ko[k] ?? '').split('\n')) {
      const h = line.match(/^=+\s*(.+?)\s*=+/)
      if (h) { sec = h[1]; y = null; continue }
      if (!/사건|문화|방송/.test(sec)) continue
      const m = line.match(YEAR)
      if (m) { y = +m[1]; add('k', y, m[2]) }
      else if (y && /^\*\*/.test(line)) add('k', y, line.replace(/^\*+/, ''))
    }
    for (const x of wd.filter((x) => x.date.slice(5) === k && !/^-/.test(x.date)).sort((a, b) => b.n + (b.kr ? 40 : 0) - a.n - (a.kr ? 40 : 0)).slice(0, 18))
      out.push({ id: `w${out.length + 1}`, y: +x.date.slice(0, 4), text: `${x.kr ? 'Korean: ' : ''}${x.en}${x.ko ? ` (${x.ko})` : ''} [${{ tv: 'TV show, first aired', film: 'film, first released', game: 'video game, first released', album: 'music, first released', site: 'website or app, launched', channel: 'broadcaster, founded' }[x.kind]}]`, links: [x.en], src: 'w', qid: x.id })
    all[k] = out
  }
  save(at('cand.json'), all)
  const n = DAYS.map((k) => all[k].length)
  console.log('날마다 후보', Math.min(...n), '~', Math.max(...n), '모두', n.reduce((a, b) => a + b, 0))
}

// ── 코덱스 ───────────────────────────────────────────
function codexExe() {
  const base = path.join(process.env.LOCALAPPDATA, 'OpenAI', 'Codex', 'bin')
  return readdirSync(base).map((d) => path.join(base, d, 'codex.exe')).filter(existsSync).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0]
}
const EXE = process.argv[2] === 'cand' ? '' : codexExe()
function codex(prompt, out) {
  return new Promise((ok) => {
    mkdirSync(path.dirname(out), { recursive: true })
    const p = spawn(EXE, ['exec', '-m', 'gpt-6.2-sol', '-c', 'model_reasoning_effort="low"', '--skip-git-repo-check', '--sandbox', 'read-only', '--output-last-message', out + '.txt', '-'], { stdio: ['pipe', 'ignore', 'pipe'], cwd: OUT })
    let err = ''
    p.stderr.on('data', (d) => (err = (err + d).slice(-600)))
    p.on('close', () => {
      try {
        const t = readFileSync(out + '.txt', 'utf8')
        const j = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1))
        save(out, j)
        ok(j)
      } catch (e) { console.log('실패', path.basename(out), e.message, err.slice(-200)); ok(null) }
    })
    p.stdin.end(prompt)
  })
}
/** 날짜를 n 일씩 묶어 6줄로 돌린다. 이미 있는 묶음은 건너뛴다 */
async function batches(dir, n, months, make) {
  const q = []
  for (let i = 0; i < DAYS.length; i += n) {
    const part = DAYS.slice(i, i + n)
    if (months.length && !part.some((k) => months.some((m) => k.startsWith(m)))) continue
    if (!existsSync(at(dir, `${part[0]}.json`))) q.push(part)
  }
  const total = q.length
  let done = 0
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (q.length) {
      const part = q.shift()
      const prompt = make(part)
      if (prompt) await codex(prompt, at(dir, `${part[0]}.json`))
      console.log(dir, ++done, '/', total)
    }
  }))
}
const merged = (dir) => Object.assign({}, ...(existsSync(at(dir)) ? readdirSync(at(dir)) : []).filter((f) => /^\d\d-\d\d\.json$/.test(f)).sort().map((f) => read(at(dir, f), {})))

const PICK = `한국 사람이 쓰는 영어 공부 앱의 첫 화면에 「몇 년 전 오늘」을 하루에 두 가지 보여 줘요. 오늘 하루가 특별하게 느껴지게 하는 게 목적이에요.
날마다 후보 목록(번호 | 연도 | 글 | 관련 영어 문서)이 있어요. 갈래마다 1순위와 2순위를 후보에서만 골라 주세요.
- media (방송과 미디어): 첫 방송, 텔레비전과 라디오, 영화 개봉, 음악, 만화, 게임, 책과 신문, 사진, 전화와 인터넷, 앱처럼 사람들이 보고 듣고 즐기는 것. 한국 방송과 대중문화 일이면 더 좋아요.
- history (역사적 사건): 탐험, 우주, 과학과 의학, 발명, 디자인과 건축, 독립과 인권, 평화 조약, 스포츠 기록, 세상에 처음 생긴 것. 한국 역사도 좋아요.
고르는 기준:
1. 한국의 20~40대가 「아, 그게 오늘이었어?」 하고 반가워할 만큼 널리 알려졌거나 이야기가 재미있는 것.
2. 참사, 학살, 전투, 암살, 테러, 범죄, 사고, 사형, 쿠데타, 지금도 다투는 정치 일은 고르지 마세요. 밝거나 놀랍거나 뜻깊은 일로.
3. 날짜가 확실한 것. 「전설에 따르면」이나 날짜가 다투어지는 것은 빼세요.
4. media 와 history 는 서로 다른 사건이어야 해요. 알맞은 것이 정말 없으면 null.
5. 가수나 음반, 드라마는 한국 사람 대부분이 아는 것만(잘 모르는 팀의 데뷔나 음반 발매는 빼기). 스포츠는 처음이거나 기록이 된 경기만. 범죄나 논란으로 알려진 사람이 주인공이면 빼기. 해마다 있는 시상식이나 개막식보다 「처음」이 좋아요.
6. page 는 그 사건을 가장 잘 설명하는 영어 위키백과 문서 제목이에요. 후보에 적힌 관련 문서에서 고르고, 한국어 후보(k)처럼 영어 문서가 없으면 확실히 있는 영어 문서 제목을 적으세요. 그 문서 본문에 이 날짜가 적혀 있을 만한 문서여야 해요.
7. pics 는 사진으로 보여 줄 만한 영어 위키백과 문서 2~3개와 그 대상의 한국어 이름이에요. 영화 포스터나 음반 표지는 저작권 때문에 못 쓰니, 작품이면 감독, 주연 배우, 실제 장소, 원작자, 관련 물건 문서를 고르세요(예: E.T. → ["Steven Spielberg","스티븐 스필버그 감독"]). 사건 문서에 자유롭게 쓸 사진이 있을 것 같으면(건물, 우주선, 옛 사진, 사람) 그 문서를 맨 앞에.
셸 명령은 돌리지 말고 아래 꼴의 JSON 하나만 답하세요(다른 글 없이):
{"MM-DD":{"media":{"id":"e3","page":"...","pics":[["English title","한국어 이름"],["...","..."]]},"media2":{...},"history":{...},"history2":{...}}}

`
async function pick(months) {
  const c = read(at('cand.json'), {})
  await batches('pick', 5, months, (part) => PICK + part.map((k) => `## ${k}\n` + c[k].map((x) => `${x.id} | ${x.y} | ${x.text.slice(0, 200)} | ${x.links.slice(0, 5).join('; ')}`).join('\n')).join('\n\n'))
}

/** 고른 것 → 갈래마다 쓸 후보. 다른 날과 겹치거나 사진이 없으면 2순위를 본다 */
function chosen() {
  const c = read(at('cand.json'), {})
  const p = merged('pick')
  const out = {}
  for (const k of DAYS)
    for (const kind of KINDS)
      for (const [i, slot] of [kind, `${kind}2`].entries()) {
        const x = p[k]?.[slot]
        const from = x && c[k].find((y) => y.id === x.id)
        if (from) (out[`${k}.${kind}`] ??= []).push({ ...from, page: x.page, pics: (x.pics ?? []).filter((q) => q?.[0] && q?.[1]), rank: i })
      }
  return out
}

// ── 문서 첫머리와 사진 ───────────────────────────────
async function api(host, q, tries = 6) {
  for (let i = 0; ; i++) {
    let wait = 3000 * (i + 1)
    try {
      const r = await fetch(`https://${host}/w/api.php`, { method: 'POST', headers: { 'User-Agent': 'otd-builder/1.0 (personal study app)' }, body: new URLSearchParams({ format: 'json', formatversion: '2', ...q }), signal: AbortSignal.timeout(50_000) })
      if (r.ok) return await r.json()
      if (r.status === 429) wait = (Number(r.headers.get('retry-after')) || 30) * 1000 + 1000
      if (i >= tries - 1) throw new Error(String(r.status))
    } catch (e) { if (i >= tries - 1) throw e }
    await rest(wait)
  }
}
const FREE = /^(public domain|pd|cc0|cc[ -]by(-sa)?[ -]?[\d.]*|no restrictions|kogl type 1)/i
const strip = (h) => (h ?? '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim()
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
/** 문서 본문에 그 날짜가 있나: 2 = 연도까지, 1 = 달과 날만, 0 = 없음 */
function dated(text, key, y) {
  const [m, d] = key.split('-').map(Number)
  const mon = `(?:${MON[m - 1]}|${MON[m - 1].slice(0, 3)}\\.?)`
  const t = text.replace(/&nbsp;|\u00a0/g, ' ').replace(/[[\]]/g, '')
  const full = new RegExp(`${mon} 0?${d}(?:st|nd|rd|th)?,? ${y}|\\b0?${d}(?:st|nd|rd|th)? ${mon},? ${y}|\\b${y}\\s*\\|\\s*0?${m}\\s*\\|\\s*0?${d}\\b|${y}-${p2(m)}-${p2(d)}`, 'i')
  if (full.test(t)) return 2
  return new RegExp(`${mon} 0?${d}\\b|\\b0?${d} ${mon}`, 'i').test(t) ? 1 : 0
}
const resolver = (q) => {
  const hop = new Map([...(q.normalized ?? []), ...(q.redirects ?? [])].map((x) => [x.from, x.to]))
  return (t) => { for (let h = 0; h < 4 && hop.has(t); h++) t = hop.get(t); return t }
}
async function info() {
  const db = read(at('info.json'), { pages: {}, files: {}, pics: {} })
  const need = {}
  for (const [key, xs] of Object.entries(chosen())) for (const x of xs) if (x.page) (need[x.page] ??= []).push([key.split('.')[0], x.y])
  const want = Object.keys(need).filter((t) => !db.pages[t] || need[t].some(([k, y]) => db.pages[t].d?.[`${k}|${y}`] === undefined && !db.pages[t].missing))
  console.log('문서', want.length)
  for (let i = 0; i < want.length; i += 20) {
    const part = want.slice(i, i + 20)
    const by = new Map()
    let real
    let cont = {}
    do {
      const j = await api('en.wikipedia.org', { action: 'query', prop: 'extracts|pageimages|revisions', exintro: '1', explaintext: '1', exlimit: '20', piprop: 'name', pilimit: '20', rvprop: 'content', rvslots: 'main', redirects: '1', titles: part.join('|'), ...cont })
      real ??= resolver(j.query)
      for (const p of j.query.pages) {
        const o = by.get(p.title) ?? {}
        by.set(p.title, { ...o, ...p, extract: p.extract ?? o.extract, pageimage: p.pageimage ?? o.pageimage, text: p.revisions?.[0]?.slots?.main?.content ?? o.text })
      }
      cont = j.continue ?? null
      await rest(6500)
    } while (cont)
    for (const t of part) {
      const p = by.get(real(t))
      db.pages[t] = p && !p.missing ? { title: p.title, x: (p.extract ?? '').slice(0, 1100), img: p.pageimage ?? null, d: Object.fromEntries(need[t].map(([k, y]) => [`${k}|${y}`, dated(p.text ?? '', k, y)])) } : { missing: true }
    }
    save(at('info.json'), db)
    console.log('문서', Math.min(i + 20, want.length), '/', want.length)
  }
  // 사진으로 쓸 다른 문서들의 대표 사진
  const pics = [...new Set(Object.values(chosen()).flat().flatMap((x) => x.pics.map((q) => q[0])))].filter((t) => db.pics[t] === undefined)
  for (let i = 0; i < pics.length; i += 50) {
    const part = pics.slice(i, i + 50)
    const j = await api('en.wikipedia.org', { action: 'query', prop: 'pageimages', piprop: 'name', pilimit: '50', redirects: '1', titles: part.join('|') })
    const real = resolver(j.query)
    const by = new Map(j.query.pages.map((p) => [p.title, p]))
    for (const t of part) db.pics[t] = by.get(real(t))?.pageimage ?? null
    save(at('info.json'), db)
    await rest(6500)
  }
  const files = [...new Set([...Object.values(db.pages).map((p) => p.img), ...Object.values(db.pics)].filter(Boolean))].filter((f) => !db.files[f])
  console.log('사진', files.length)
  for (let i = 0; i < files.length; i += 50) {
    const part = files.slice(i, i + 50)
    const j = await api('commons.wikimedia.org', { action: 'query', prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '500', iiextmetadatafilter: 'LicenseShortName|Artist|Credit|Restrictions', titles: part.map((f) => `File:${f}`).join('|') })
    const names = new Map((j.query.normalized ?? []).map((x) => [x.to, x.from]))
    for (const p of j.query.pages) {
      const f = (names.get(p.title) ?? p.title).replace(/^File:/, '')
      const ii = p.imageinfo?.[0]
      const lic = strip(ii?.extmetadata?.LicenseShortName?.value)
      db.files[f] = ii && FREE.test(lic) ? { u: ii.thumburl, w: ii.width, h: ii.height, by: strip(ii.extmetadata?.Artist?.value) || strip(ii.extmetadata?.Credit?.value) || '지은이 모름', lic, page: ii.descriptionurl, mime: ii.mime } : { bad: lic || 'none' }
    }
    for (const f of part) db.files[f] ??= { bad: 'missing' }
    save(at('info.json'), db)
    await rest(6500)
  }
  const ok = Object.values(db.files).filter((f) => f.u).length
  console.log('자유 이용 사진', ok, '/', Object.keys(db.files).length)
}

/** 로고, 지도, 국기 같은 그림은 사진으로 안 쓴다 */
const photo = (f, name) => !!f?.u && !/\.svg$|logo|flag|\bmap\b|locator|coat of arms|icon/i.test(name)
/**
 * 갈래마다 하나로. 문서가 있어야 하고 같은 문서를 다른 날에 또 쓰지 않는다.
 * 한국어 위키와 위키데이터 후보는 영어 문서 본문에 그 날짜가 있어야만 쓴다. 날짜가 맞고 사진이 있는 쪽을 먼저.
 */
function finalPick() {
  const db = read(at('info.json'), { pages: {}, files: {}, pics: {} })
  const force = read(at('force.json'), {})
  const used = new Set()
  const usedImg = new Set()
  const out = {}
  const ch = chosen()
  for (const k of DAYS)
    for (const kind of KINDS) {
      const key = `${k}.${kind}`
      if (force[key] === null) continue
      let xs = (ch[key] ?? []).map((x) => {
        const doc = db.pages[x.page]
        const cand = [...x.pics.map(([t, cap]) => [db.pics[t] ?? null, cap]), [doc?.img, null]].filter(([f]) => f && photo(db.files[f], f) && !usedImg.has(f))
        return { ...x, doc, sure: doc?.d?.[`${k}|${x.y}`] ?? 0, file: cand[0]?.[0], cap: cand[0]?.[1] }
      }).filter((x) => x.doc && !x.doc.missing && !used.has(x.doc.title) && (x.sure || /^[se]/.test(x.id)))
      if (force[key]) xs = xs.filter((x) => x.rank === force[key].rank)
      const x = xs.sort((a, b) => (a.rank + (a.sure ? 0 : 1.5) + (a.file ? 0 : 1.2)) - (b.rank + (b.sure ? 0 : 1.5) + (b.file ? 0 : 1.2)))[0]
      if (!x) continue
      used.add(x.doc.title)
      if (x.file) usedImg.add(x.file)
      out[key] = { ...x, img: db.files[x.file] }
    }
  return out
}

const RULES = `쓰는 규칙:
- 사실은 「원문」(후보 글과 문서 첫머리)에 있는 것만 쓰세요. 숫자, 이름, 「최초」 같은 말을 새로 보태지 마세요. 원문에 없으면 빼세요.
- t: 한글 제목 12~24자. 무슨 일이 있었는지 바로 알게, 쉬운 말로. 예: 「백설공주가 처음 극장에 걸린 날」, 「세계 첫 크로스워드가 신문에 실린 날」. 「~한 날」로 끝맺되 모두 똑같지 않게 섞어도 돼요. 연도는 넣지 마세요(따로 보여 줘요).
- ko: 한글 이야기 2~3문장, 90~160자, 해요체. 첫 문장에 무슨 일인지, 다음에 재미있는 점이나 뜻. 번역투와 과장(「전설적인」, 「역사를 바꾼」)은 피하고 친구에게 들려주듯 담백하게. 작품 이름은 한국에서 쓰는 이름으로 「」에 넣으세요.
- en: 영어 한 문장, 10~17낱말, 과거형, CEFR B1~B2. 그 사건을 담고, 연도를 넣지 마세요. 자연스러운 문장.
- enKo: en 을 자연스러운 한국어로 옮긴 한 문장, 해요체.
- w: en 에 실제로 나온 B2~C1 수준의 쓸모 있는 단어 1~2개. {"w":"기본형","ko":"문장 속 뜻 짧게"}. 이름이나 전문어는 빼세요.
- e: 어울리는 이모지 하나. yt: 유튜브에서 실제 영상이나 기록을 찾을 검색어(영어나 한국어, 3~7낱말).
- 한글 글에 가운뎃점(·)을 쓰지 말고 쉼표나 「와」로 이으세요. 시험 이름은 쓰지 마세요.
`
const srcText = (key, x) => `## ${key}\n연도: ${x.y}\n후보 글: ${x.text}\n문서 「${x.doc.title}」 첫머리: ${x.doc.x.slice(0, 900)}`
async function write(months) {
  const f = finalPick()
  await batches('write', 4, months, (part) => {
    const keys = part.flatMap((k) => KINDS.map((q) => `${k}.${q}`)).filter((k) => f[k])
    return keys.length && `한국 사람이 쓰는 영어 공부 앱 첫 화면의 「몇 년 전 오늘」 글을 써 주세요.\n${RULES}
셸 명령은 돌리지 말고 아래 꼴의 JSON 하나만 답하세요(다른 글 없이):
{"MM-DD.media":{"t":"","ko":"","en":"","enKo":"","w":[{"w":"","ko":""}],"e":"","yt":""}, ...}\n\n원문:\n${keys.map((k) => srcText(k, f[k])).join('\n\n')}`
  })
}
async function check(months) {
  const f = finalPick()
  const w = merged('write')
  await batches('check', 6, months, (part) => {
    const keys = part.flatMap((k) => KINDS.map((q) => `${k}.${q}`)).filter((k) => f[k] && w[k])
    return keys.length && `다른 사람이 쓴 「몇 년 전 오늘」 글을 원문과 대조하는 꼼꼼한 검사자예요. 항목마다 아래를 보고, 문제가 있는 칸만 고쳐 주세요.
1. 원문에 없는 사실(숫자, 이름, 최초, 원인, 결과)이 들어갔나요? 원문과 어긋나나요? → 빼거나 바로잡기
2. 후보 글이 말하는 그날의 사건이 맞나요? 문서 첫머리의 다른 날 일을 그날 일로 쓰지 않았나요?
3. 영어 문장 문법, w 의 단어가 en 에 정말 나오는지(변화형 포함), 뜻이 문장 속 뜻과 맞는지
4. 한글이 번역투이거나 어색한지, 한국에서 쓰는 작품 이름과 사람 이름이 맞는지
5. 참사, 전쟁의 폭력, 범죄처럼 첫 화면에 어울리지 않는 이야기면 "drop":true
고칠 게 없으면 그 항목은 빼세요. 셸 명령은 돌리지 말고 JSON 하나만 답하세요(다른 글 없이):
{"MM-DD.media":{"why":"무엇이 문제였는지 짧게","fix":{"ko":"고친 글"},"drop":false}}  (문제가 하나도 없으면 {})
${RULES}\n${keys.map((k) => `${srcText(k, f[k])}\n쓴 글: ${JSON.stringify(w[k])}`).join('\n\n')}`
  })
}

// ── 묶기 ─────────────────────────────────────────────
function build() {
  const f = finalPick()
  const w = merged('write')
  const ck = merged('check')
  const fixes = read(at('fixes.json'), {})
  const months = {}
  const drop = []
  for (const [key, x] of Object.entries(f)) {
    const [day, kind] = key.split('.')
    if (!w[key] || fixes[key] === null || (ck[key]?.drop && !fixes[key])) { drop.push(key); continue }
    const v = { ...w[key], ...ck[key]?.fix, ...fixes[key] }
    const nodot = (s) => String(s ?? '').replace(/\s*·\s*/g, ', ').trim()
    const img = fixes[key]?.img === null ? undefined : x.img?.u ? x.img : undefined
    ;(months[day.slice(0, 2)] ??= {})[day] ??= {}
    months[day.slice(0, 2)][day][kind] = {
      y: x.y, t: nodot(v.t).replace(/\.$/, ''), ko: nodot(v.ko), en: v.en.trim(), enKo: nodot(v.enKo), w: v.w.map((q) => ({ w: q.w, ko: nodot(q.ko) })), e: v.e,
      ...(img ? { img: { u: img.u.split('?')[0], w: img.w, h: img.h, by: img.by.slice(0, 80), lic: img.lic, page: img.page, ...(x.cap && !fixes[key]?.nocap ? { cap: nodot(x.cap) } : {}) } } : {}),
      src: `https://en.wikipedia.org/wiki/${encodeURIComponent(x.doc.title.replace(/ /g, '_'))}`, yt: v.yt,
    }
  }
  const dir = path.join(ROOT, 'public', 'today')
  mkdirSync(dir, { recursive: true })
  for (const m of Object.keys(months)) writeFileSync(path.join(dir, `${m}.json`), JSON.stringify(Object.fromEntries(Object.entries(months[m]).sort(([a], [b]) => (a < b ? -1 : 1)))))
  const days = Object.assign({}, ...Object.values(months))
  const n = (k) => Object.values(days).filter((d) => d[k]).length
  const pics = (k) => Object.values(days).filter((d) => d[k]?.img).length
  console.log(`날 ${Object.keys(days).length}, 방송 ${n('media')}(사진 ${pics('media')}), 역사 ${n('history')}(사진 ${pics('history')}), 뺀 것 ${drop.length}: ${drop.slice(0, 20).join(' ')}`)
}

const [, , cmd, ...args] = process.argv
await { cand, pick: () => pick(args), info, write: () => write(args), check: () => check(args), build }[cmd]()
