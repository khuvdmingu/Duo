/*
 * 「오늘의 역사」 만들기 (12/21). today-collect.mjs 가 받은 자료로 단계마다 돌린다 (중간 결과는 저장소 밖 work/duo-assets/today-history/).
 *   node scripts/today-make.mjs cand            날마다 후보 목록 → cand.json
 *   node scripts/today-make.mjs pick [MM ...]   코덱스가 후보 번호로 고르기 → pick/*.json
 *   node scripts/today-make.mjs kr              한국 작품 가운데 누구나 아는 것 고르기 → kr/*.json
 *   node scripts/today-make.mjs info            고른 문서의 첫머리와 자유 이용 사진 → info.json
 *   node scripts/today-make.mjs infoko          영어 문서에 날짜가 없는 한국 소식은 한국어 문서로 대조 → infoko.json
 *   node scripts/today-make.mjs write [MM ...]  코덱스가 원문만 보고 쓰기 → write/*.json
 *   node scripts/today-make.mjs check [MM ...]  다른 판에서 원문과 다시 대조 → check/*.json
 *   node scripts/today-make.mjs redo 12-31.media …  몇 항목만 다시 쓰고 검사 (force.json 으로 다른 순위를 고른 뒤)
 *   node scripts/today-make.mjs build           public/today/MM.json
 * 사실은 후보와 문서 첫머리에 있는 것만 쓴다. 몇 순위를 쓸지는 force.json({ "12-31.media": { rank: 0, ok: true } }, ok = 날짜를 사람이 확인함), 글을 고친 것은 fixes.json({ "12-21.media": { t: … } })에 적으면 build 가 덮어쓴다.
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

/** 첫 화면에 못 쓸 일(전쟁, 참사, 범죄, 정변)은 고르기 전에 뺀다 */
const GRIM = /\b(kill|massacre|murder|assassinat|execut(?!ive)|bomb|terror|hijack|crash|explo(?:de|sion)|shoot|shot (?:dead|down)|dies\b|died|dead|death|casualt|genocid|riot|coup|earthquake|hurricane|typhoon|tornado|flood|famine|plague|hostage|suicide|besieg|siege|battle|troops|invad|invasion|army|armies|military|forces|war\b(?! museum)|rebel|insurgen|overthr|captur(?!e[sd]? the first)|sink|sank|sunk|derail|collid|collapse|convict|sentenced|prison|arrest|slave|rape|deport|exile|impeach|abdicat|excommunicat|behead|torture|attack)/i
const GRIM_KO = /사망|숨지|숨졌|학살|살해|살인|암살|처형|사형|폭발|폭탄|테러|추락|침몰|지진|태풍|홍수|화재|참사|전사|전투|침공|침략|점령|함락|쿠데타|반란|체포|구속|징역|기소|탄핵|납치|자살|자결|유배|붕괴|충돌|전염병|공습|포격|선전포고|망명|시위|파업/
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
      if (c.t.length < 8 || y > 2025 || y < (src === 's' ? 1 : 1200) || (src === 'k' ? GRIM_KO : GRIM).test(c.t)) return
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
      // 「* [[1995년]]」만 있고 아래 줄에 항목이 달리는 꼴
      const only = line.match(/^\*\s*(?:\[\[)?(\d{1,4})년(?:\|[^\]]*)?(?:\]\])?\s*[-–—:]?\s*$/)
      if (only) y = +only[1]
      else if (m) { y = +m[1]; add('k', y, m[2]) }
      else if (/^\*[^*]/.test(line)) y = null
      else if (y && /^\*\*/.test(line)) add('k', y, line.replace(/^\*+/, ''))
    }
    for (const x of wd.filter((x) => x.date.slice(5) === k && !/^-/.test(x.date) && x.date < '2026').sort((a, b) => b.n + (b.kr ? 40 : 0) - a.n - (a.kr ? 40 : 0)).slice(0, 18))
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
function codex(prompt, out, again = 2) {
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
      } catch (e) {
        console.log('실패', path.basename(out), e.message, again ? '→ 다시' : err.slice(-160))
        ok(again ? codex(prompt, out, again - 1) : null)
      }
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
  await batches('pick', 5, months, (part) => PICK + part.map((k) => `## ${k}\n` + c[k].map((x) => `${x.id} | ${x.y} | ${x.text.slice(0, 150)} | ${x.links.slice(0, 3).join('; ')}`).join('\n')).join('\n\n'))
}

/** 한국 작품 가운데 누구나 아는 것 → kr/pick.json. 그날 방송 1순위 앞에 선다 */
async function pickKr() {
  const kr = read(at('wikidata-kr.json'), []).filter((x) => x.date < '2026').sort((a, b) => a.date.slice(5).localeCompare(b.date.slice(5)))
  const half = Math.ceil(kr.length / 4)
  await Promise.all([0, 1, 2, 3].map((i) => existsSync(at(`kr/${i}.json`)) ? null : codex(`한국 사람이 쓰는 영어 공부 앱 첫 화면의 「몇 년 전 오늘」에 넣을 한국 작품을 골라 주세요. 아래는 한국 드라마, 예능, 영화, 노래, 게임과 처음 나온 날이에요(번호 | 날짜 | 제목).
- 한국의 20~40대 대부분이 제목만 들어도 아는 작품만 고르세요(예: 대장금, 무한도전, 기생충, 강남스타일, 오징어 게임). 애매하면 빼세요. 많아도 전체의 4분의 1을 넘기지 마세요.
- 같은 날짜에는 하나만. 범죄나 큰 논란으로 알려진 사람이 주연이나 진행자, 감독이면 빼세요.
- page 는 그 작품의 영어 위키백과 문서 제목. pics 는 사진으로 보여 줄 영어 위키백과 문서 2~3개와 대상의 한국어 이름(포스터는 못 쓰니 주연 배우, 감독, 가수 문서).
셸 명령은 돌리지 말고 JSON 하나만 답하세요(다른 글 없이): {"MM-DD":{"id":"Q123","page":"...","pics":[["Lee Young-ae","배우 이영애"]]}}\n\n${kr.slice(i * half, (i + 1) * half).map((x) => `${x.id} | ${x.date} | ${x.en}${x.ko ? ` (${x.ko})` : ''} [${x.kind}]`).join('\n')}`, at(`kr/${i}.json`))))
  console.log('한국 작품 고른 것', [0, 1, 2, 3].reduce((n, i) => n + Object.keys(read(at(`kr/${i}.json`), {})).length, 0), '/', kr.length)
}

/** 고른 것 → 갈래마다 쓸 후보. 다른 날과 겹치거나 사진이 없으면 2순위를 본다 */
function chosen() {
  const c = read(at('cand.json'), {})
  const p = merged('pick')
  const out = {}
  const kr = new Map(read(at('wikidata-kr.json'), []).map((x) => [x.id, x]))
  // 덜 알려졌거나 무거운 작품은 다른 1순위에 자리를 내준다
  const weak = /공조|검사외전|넝쿨째|사내맞선|낭만닥터 김사부 2|너의 목소리|함부로|괜찮아, 사랑|밀수|덕혜옹주|연인|굿 닥터|내 딸|천원짜리|안시성|럭키|밀양|클래식|닥터 차정숙|동이|82년생|펜트하우스|D\.P\.|엑시트|밀정|8월의 크리스마스|파묘|슬기로운|쌈|선덕여왕|장화|구미호|재벌집|국제시장|변호인|범죄도시[234]|모가디슈|택시운전사|최종병기|예뻤다|푸른 바다|태조 왕건/
  const what = { tv: 'Korean TV show, first aired', film: 'Korean film, first released', game: 'Korean video game, first released', album: 'Korean music, first released' }
  for (const i of [0, 1, 2, 3])
    for (const [k, x] of Object.entries(read(at(`kr/${i}.json`), {}))) {
      const w = kr.get(x?.id)
      if (w && w.date.slice(5) === k && !/도가니/.test(w.ko)) out[`${k}.media`] = [{ id: `r${x.id}`, y: +w.date.slice(0, 4), text: `${w.en}${w.ko ? ` (${w.ko})` : ''} [${what[w.kind]}]`, links: [w.en], src: 'r', page: x.page, pics: (x.pics ?? []).filter((q) => q?.[0] && q?.[1]), rank: weak.test(w.ko ?? '') ? 0.5 : -0.5 }]
    }
  for (const k of DAYS)
    for (const kind of KINDS)
      for (const [i, slot] of [kind, `${kind}2`].entries()) {
        const x = p[k]?.[slot]
        const from = x && c[k].find((y) => y.id === x.id)
        if (from) (out[`${k}.${kind}`] ??= []).push({ ...from, page: x.page, pics: (x.pics ?? []).filter((q) => q?.[0] && q?.[1]), rank: i })
      }
  // 손으로 채운 것: extra.json { add: { "02-06.media": [{ id, page, pics }] }, pics: { "04-21.media": [[문서, 이름]] } }
  const extra = read(at('extra.json'), {})
  for (const [key, xs] of Object.entries(extra.add ?? {}))
    for (const x of xs) {
      const from = c[key.split('.')[0]].find((y) => y.id === x.id)
      if (from) (out[key] ??= []).push({ ...from, page: x.page, pics: x.pics, rank: 3 })
    }
  for (const [key, ps] of Object.entries(extra.pics ?? {})) for (const x of out[key] ?? []) x.pics = [...x.pics, ...ps]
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
  const line = (t, i) => clean(t.slice(Math.max(0, t.lastIndexOf('\n', i) + 1, i - 260), i + 260).split('\n')[0]).t.slice(0, 420)
  const [m, d] = key.split('-').map(Number)
  const mon = `(?:${MON[m - 1]}|${MON[m - 1].slice(0, 3)}\\.?)`
  const t = text.replace(/&nbsp;|\u00a0/g, ' ').replace(/[[\]]/g, '')
  const full = new RegExp(`${mon} 0?${d}(?:st|nd|rd|th)?,? ${y}|\\b0?${d}(?:st|nd|rd|th)? ${mon},? ${y}|\\b${y}\\s*\\|\\s*0?${m}\\s*\\|\\s*0?${d}\\b|${y}-${p2(m)}-${p2(d)}`, 'i')
  const f = t.search(full)
  // 본문 문장을 표(인포박스)보다 먼저 근거로 쓴다
  const body = t.search(new RegExp(`(?<=[a-z,] )(?:${mon} 0?${d},? ${y}|0?${d} ${mon},? ${y})`, 'i'))
  if (f >= 0) return [2, line(t, body >= 0 ? body : f)]
  const w = t.search(new RegExp(`${mon} 0?${d}\\b|\\b0?${d} ${mon}`, 'i'))
  return w >= 0 ? [1, line(t, w)] : [0, '']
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

/** 영어 문서에서 날짜를 못 찾은 한국어 후보는, 그 항목이 가리키는 한국어 문서 본문에서 찾는다 → infoko.json */
async function infoKo() {
  const db = read(at('info.json'), { pages: {} })
  const ko = read(at('infoko.json'), {})
  const need = []
  for (const [key, xs] of Object.entries(chosen()))
    for (const x of xs) {
      const k = key.split('.')[0]
      const id = `${k}|${x.y}|${x.links[0]}`
      if (x.src === 'k' && x.links.length && db.pages[x.page]?.d?.[`${k}|${x.y}`]?.[0] !== 2 && !ko[id]) need.push({ id, k, y: x.y, links: x.links.slice(0, 3) })
    }
  const titles = [...new Set(need.flatMap((n) => n.links))]
  console.log('한국어 대조', need.length, '건, 문서', titles.length)
  const text = new Map()
  for (let i = 0; i < titles.length; i += 20) {
    const part = titles.slice(i, i + 20)
    let cont = {}
    do {
      const j = await api('ko.wikipedia.org', { action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: '1', titles: part.join('|'), ...cont })
      const real = resolver(j.query)
      const by = new Map(j.query.pages.map((p) => [p.title, p.revisions?.[0]?.slots?.main?.content]))
      for (const t of part) if (by.get(real(t))) text.set(t, [real(t), by.get(real(t))])
      cont = j.continue ?? null
      await rest(6500)
    } while (cont)
  }
  for (const n of need) {
    const [m, d] = n.k.split('-').map(Number)
    const re = new RegExp(`${n.y}년 ?${m}월 ?${d}일|\\b${n.y}\\s*\\|\\s*0?${m}\\s*\\|\\s*0?${d}\\b|${n.y}[-.] ?${p2(m)}[-.] ?${p2(d)}`)
    ko[n.id] = [0, '', '']
    for (const l of n.links) {
      const [title, raw] = text.get(l) ?? []
      const t = (raw ?? '').replace(/&nbsp;/g, ' ').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
      const i = t.search(re)
      if (i >= 0) { ko[n.id] = [2, clean(t.slice(Math.max(0, t.lastIndexOf('\n', i) + 1, i - 160), i + 260).split('\n')[0]).t.slice(0, 320), title, clean(t.split('\n').find((q) => /^'''/.test(q.trim())) ?? '').t.slice(0, 600)]; break }
    }
  }
  save(at('infoko.json'), ko)
  const v = Object.values(ko)
  console.log('날짜 맞음', v.filter((x) => x[0] === 2).length, '/', v.length)
}

/** 첫 화면에 얼굴을 띄우기 어려운 사람. 작품은 쓰되 사진은 다른 것으로 */
const AVOID = /Kim Soo-hyun|Yoo Ah-in|Seungri|Jung Joon-young|Park Yoo-?chun|Lee Sun-kyun|T\.O\.P|Kang Ji-hwan|Kim Sae-ron|Kim Ki-duk|Oh Dal-su|Polanski|Woody Allen|Weinstein|Kevin Spacey|Cosby|R\. Kelly|Sean Combs|Kanye|Ye \(|Savile|Ezra Miller|Jonathan Majors|Armie Hammer|Masterson|Marilyn Manson|Bryan Singer|Kricfalusi|Neil Gaiman|Dan Schneider|Chris Brown|Hitler|Stalin|Mussolini|^Big ?Bang/i
/** 로고, 지도, 국기 같은 그림은 사진으로 안 쓴다 */
const photo = (f, name) => !!f?.u && !/\.svg$|logo|flag|\bmap\b|locator|coat of arms|icon/i.test(name)
/**
 * 갈래마다 하나로. 문서가 있어야 하고 같은 문서를 다른 날에 또 쓰지 않는다.
 * 한국어 위키와 위키데이터 후보는 문서 본문(영어, 없으면 한국어)에 그 날짜가 연도까지 있어야만 쓴다. 날짜가 맞고 사진이 있는 쪽을 먼저.
 */
function finalPick() {
  const db = read(at('info.json'), { pages: {}, files: {}, pics: {} })
  const ko = read(at('infoko.json'), {})
  const force = read(at('force.json'), {})
  // 글을 쓴 뒤에는 후보와 사진을 못 박는다. 안 그러면 한 날을 바꿀 때 다른 날의 후보가 밀려 글과 연도가 어긋난다
  const pin = read(at('pin.json'), {})
  const used = new Set()
  const usedImg = new Set()
  const out = {}
  const ch = chosen()
  for (const k of DAYS)
    for (const kind of KINDS) {
      const key = `${k}.${kind}`
      if (force[key] === null) continue
      const pinned = force[key] ? null : pin[key]
      let xs = (ch[key] ?? []).map((x) => {
        const doc = db.pages[x.page]
        const kd = x.src === 'k' ? ko[`${k}|${x.y}|${x.links[0]}`] : null
        const cand = [...x.pics.filter(([t]) => !AVOID.test(t)).map(([t, cap]) => [db.pics[t] ?? null, cap]), [doc?.img, null]].filter(([f]) => f && photo(db.files[f], f) && (force[key]?.dup || pinned || !usedImg.has(f)))
        if (pinned?.file) cand.sort((a, b) => (b[0] === pinned.file) - (a[0] === pinned.file))
        return { ...x, doc, sure: doc?.d?.[`${k}|${x.y}`]?.[0] === 2 ? 2 : (kd?.[0] || doc?.d?.[`${k}|${x.y}`]?.[0]) ?? 0, ev: doc?.d?.[`${k}|${x.y}`]?.[1] || kd?.[1] || '', koDoc: kd?.[0] === 2 ? kd[2] : null, koX: kd?.[3] ?? '', file: cand[0]?.[0], cap: cand[0]?.[1] }
      }).filter((x) => x.doc && !x.doc.missing && !AVOID.test(x.doc.title) && (!used.has(x.doc.title) || force[key] || pinned) && (x.sure === 2 || /^[se]/.test(x.id) || force[key]?.ok))
      if (force[key]) xs = xs.filter((x) => x.rank === force[key].rank)
      else if (pinned) xs = xs.filter((x) => x.id === pinned.id && x.doc.title === pinned.doc)
      const x = xs.sort((a, b) => (a.rank + (a.sure === 2 ? 0 : a.sure ? 0.7 : 1.5) + (a.file ? 0 : 1.2)) - (b.rank + (b.sure === 2 ? 0 : b.sure ? 0.7 : 1.5) + (b.file ? 0 : 1.2)))[0]
      if (!x) continue
      used.add(x.doc.title)
      if (x.file) usedImg.add(x.file)
      out[key] = { ...x, img: db.files[x.file] }
    }
  return out
}

/** 지금 뽑힌 후보와 사진을 pin.json 에 못 박기. 이미 있는 것은 두고 새것만 더한다 */
function pinAll() {
  const pin = read(at('pin.json'), {})
  let n = 0
  for (const [key, x] of Object.entries(finalPick())) if (!pin[key]) { pin[key] = { id: x.id, doc: x.doc.title, y: x.y, file: x.file ?? null }; n++ }
  writeFileSync(at('pin.json'), JSON.stringify(pin, null, 1))
  console.log(`새로 ${n}, 모두 ${Object.keys(pin).length}`)
}

/** 쓰기 전에 훑어보기: 날마다 무엇이 뽑혔나, 날짜가 어디까지 맞나 */
function plan() {
  const f = finalPick()
  const none = DAYS.flatMap((k) => KINDS.map((q) => `${k}.${q}`)).filter((k) => !f[k])
  for (const [k, x] of Object.entries(f)) console.log(k, x.sure, x.id, x.y, x.text.slice(0, 60), '|', x.doc.title, '|', x.cap ?? '', x.file ? '' : '(사진 없음)')
  const v = Object.values(f)
  console.log(`모두 ${v.length}, 날짜 확인 ${v.filter((x) => x.sure === 2).length}, 사진 ${v.filter((x) => x.file).length}, 빈 자리 ${none.length}: ${none.join(' ')}`)
}

const RULES = `쓰는 규칙:
- 사실은 「원문」(후보 글, 그 날짜가 나온 본문, 문서 첫머리)에 있는 것만 쓰세요. 숫자, 이름, 「최초」 같은 말을 새로 보태지 마세요. 영화는 그날이 영화제 첫 상영인지 극장 개봉인지 원문대로 쓰세요. 원문에 없으면 빼세요.
- t: 한글 제목 12~24자. 무슨 일이 있었는지 바로 알게, 쉬운 말로. 예: 「백설공주가 처음 극장에 걸린 날」, 「세계 첫 크로스워드가 신문에 실린 날」. 「~한 날」로 끝맺되 모두 똑같지 않게 섞어도 돼요. 연도는 넣지 마세요(따로 보여 줘요).
- ko: 한글 이야기 2~3문장, 90~160자, 해요체. 첫 문장에 무슨 일인지, 다음에 재미있는 점이나 뜻. 번역투와 과장(「전설적인」, 「역사를 바꾼」)은 피하고 친구에게 들려주듯 담백하게. 작품 이름은 한국에서 쓰는 이름으로 「」에 넣으세요.
- en: 영어 한 문장, 10~17낱말, 과거형, CEFR B1~B2. 그 사건을 담고, 연도를 넣지 마세요. 자연스러운 문장.
- enKo: en 을 자연스러운 한국어로 옮긴 한 문장, 해요체.
- w: en 에 실제로 나온 B2~C1 수준의 쓸모 있는 단어 1~2개. {"w":"기본형","ko":"문장 속 뜻 짧게"}. 이름이나 전문어는 빼세요.
- e: 어울리는 이모지 하나. yt: 유튜브에서 실제 영상이나 기록을 찾을 검색어(영어나 한국어, 3~7낱말).
- 한글 글에 가운뎃점(·)을 쓰지 말고 쉼표나 「와」로 이으세요. 시험 이름은 쓰지 마세요.
`
const srcText = (key, x) => `## ${key}\n연도: ${x.y}\n후보 글: ${x.text}\n${x.ev ? `그 날짜가 나온 본문: ${x.ev}\n` : ''}문서 「${x.doc.title}」 첫머리: ${x.doc.x.slice(0, 900)}${x.koX ? `\n한국어 문서 「${x.koDoc}」 첫머리: ${x.koX}` : ''}`
const writeAsk = (keys, f) => `한국 사람이 쓰는 영어 공부 앱 첫 화면의 「몇 년 전 오늘」 글을 써 주세요.\n${RULES}
셸 명령은 돌리지 말고 아래 꼴의 JSON 하나만 답하세요(다른 글 없이):
{"MM-DD.media":{"t":"","ko":"","en":"","enKo":"","w":[{"w":"","ko":""}],"e":"","yt":""}, ...}\n\n원문:\n${keys.map((k) => srcText(k, f[k])).join('\n\n')}`
async function write(months) {
  const f = finalPick()
  await batches('write', 4, months, (part) => {
    const keys = part.flatMap((k) => KINDS.map((q) => `${k}.${q}`)).filter((k) => f[k])
    return keys.length && writeAsk(keys, f)
  })
}
const checkAsk = (keys, f, w) => `다른 사람이 쓴 「몇 년 전 오늘」 글을 원문과 대조하는 꼼꼼한 검사자예요. 항목마다 아래를 보고, 문제가 있는 칸만 고쳐 주세요.
1. 원문에 없는 사실(숫자, 이름, 최초, 원인, 결과)이 들어갔나요? 원문과 어긋나나요? → 빼거나 바로잡기
2. 후보 글이 말하는 그날의 사건이 맞나요? 문서 첫머리의 다른 날 일을 그날 일로 쓰지 않았나요?
3. 영어 문장 문법, w 의 단어가 en 에 정말 나오는지(변화형 포함), 뜻이 문장 속 뜻과 맞는지
4. 한글이 번역투이거나 어색한지, 한국에서 쓰는 작품 이름과 사람 이름이 맞는지
5. 참사, 전쟁의 폭력, 범죄처럼 첫 화면에 어울리지 않는 이야기면 "drop":true
고칠 게 없으면 그 항목은 빼세요. 셸 명령은 돌리지 말고 JSON 하나만 답하세요(다른 글 없이):
{"MM-DD.media":{"why":"무엇이 문제였는지 짧게","fix":{"ko":"고친 글"},"drop":false}}  (문제가 하나도 없으면 {})
${RULES}\n${keys.map((k) => `${srcText(k, f[k])}\n쓴 글: ${JSON.stringify(w[k])}`).join('\n\n')}`
async function check(months) {
  const f = finalPick()
  const w = merged('write')
  await batches('check', 6, months, (part) => {
    const keys = part.flatMap((k) => KINDS.map((q) => `${k}.${q}`)).filter((k) => f[k] && w[k])
    return keys.length && checkAsk(keys, f, w)
  })
}
/** 몇 항목만 다시: redo 12-31.media 10-09.media … → write/99-NN.json, check/99-NN.json (나중 파일이 앞의 것을 덮는다) */
async function redo(keys) {
  const f = finalPick()
  const n = p2(99 - readdirSync(at('write')).filter((x) => /^99-\d\d\.json$/.test(x)).length)
  const name = `99-${p2(100 - +n)}.json`
  const w = await codex(writeAsk(keys, f), at('write', name))
  if (!w) return
  const c = (await codex(checkAsk(keys, f, w), at('check', name))) ?? {}
  save(at('check', name), Object.fromEntries(keys.map((k) => [k, c[k] ?? {}])))
}

/** 기계로 잡는 검사: 원문에 없는 숫자와 이름, 문장에 없는 단어, 첫 화면에 안 어울리는 말 */
function lint() {
  const f = finalPick()
  const w = merged('write')
  const ck = merged('check')
  const fixes = read(at('fixes.json'), {})
  const months = Object.fromEntries(MON.map((m, i) => [m.toLowerCase(), i + 1]))
  let n = 0
  for (const [key, x] of Object.entries(f)) {
    if (!w[key] || fixes[key] === null) continue
    const v = { ...w[key], ...ck[key]?.fix, ...fixes[key] }
    const src = `${x.y} ${key.replace(/\D/g, ' ')} ${x.text} ${x.ev} ${x.doc.x} ${x.koX}`
    const low = src.toLowerCase()
    const why = []
    const srcNum = new Set([...src.matchAll(/\d[\d,.]*/g)].map((q) => q[0].replace(/[,.]+$/g, '').replace(/,/g, '')))
    const lost = [...`${v.t} ${v.ko} ${v.en}`.matchAll(/\d[\d,.]*/g)].map((q) => q[0].replace(/[,.]+$/g, '').replace(/,/g, '')).filter((q) => q.length > 1 && !srcNum.has(q) && !low.includes(q))
    if (lost.length) why.push('숫자 ' + lost.join(','))
    const names = [...v.en.matchAll(/(?<=[a-z,] )[A-Z][a-zA-Z'’.-]{2,}/g)].map((q) => q[0].replace(/['’]s$|[.,]$/g, '')).filter((q) => !low.includes(q.toLowerCase().slice(0, 5)) && !months[q.toLowerCase()] && !/^(South|North|Korea|Korean|American|British|English|French|Soviet|Russian|Japanese|Chinese|German|Italian|Moon|Earth|Internet|Netflix|United|States|Seoul)/.test(q))
    if (names.length) why.push('이름 ' + names.join(','))
    if (!v.w?.length || v.w.some((q) => !v.en.toLowerCase().includes(q.w.toLowerCase().split(' ')[0].slice(0, Math.max(3, q.w.split(' ')[0].length - 3))))) why.push('단어 ' + JSON.stringify(v.w))
    const all = `${v.t} ${v.ko} ${v.enKo}`
    const heavy = all.match(/학대|자살|살인|살해|성폭|마약|사망|숨진|숨졌|폭력|학살|총격|시신|범죄|불륜|김수현|유아인|승리(?=[가는와의])|이선균|박유천|정준영|당신|DET|듀오링고/g)
    if (heavy) why.push('말 ' + [...new Set(heavy)].join(','))
    if (v.t.length > 30 || v.ko.length > 210 || v.en.split(' ').length > 22) why.push(`길이 ${v.t.length}/${v.ko.length}/${v.en.split(' ').length}`)
    if (why.length) console.log(++n, key, x.y, v.t, '::', why.join(' / '))
  }
}

// ── 묶기 ─────────────────────────────────────────────
/** 지은이 칸에 섞인 주소, 파일 이름, 안내문을 걷어 낸다(이름은 남긴다). 그래도 이상하면 fixes.json 의 by 로 */
function author(s) {
  if (/NASA|National Aeronautics|Johnson Space Center/i.test(s)) return /Johns Hopkins/.test(s) ? 'NASA, Johns Hopkins APL, SwRI' : 'NASA'
  const v = s
    .replace(/^No machine-readable author provided\.\s*(.+?) assumed.*$/i, '$1')
    .replace(/^\S+\.(jpe?g|png|tiff?):\s*/i, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s*\((?:per|see|please)\b.*$/i, '')
    .replace(/^(?:The original uploader was|First file version uploader was|Original:|Photographer:|Photo by|User:)\s*(?:User:)?/i, '')
    .replace(/\s+(?:at [A-Z]\w+ Wiki\w+\.?|from [A-Z].*|derivative work:.*|\(attribution required\))$/, '')
    .replace(/\s+at\s*$/i, '')
    .trim()
  if (!v || /unknown|anonymous/i.test(v)) return '지은이 모름'
  return v.length > 60 ? v.slice(0, 60).replace(/[\s,;/]+\S*$/, '') : v
}
function build() {
  const f = finalPick()
  const w = merged('write')
  const ck = merged('check')
  const fixes = read(at('fixes.json'), {})
  const months = {}
  // 못 박은 후보가 사라졌으면 조용히 다른 사건으로 바꾸지 않고 여기서 알린다
  const drop = Object.keys(read(at('pin.json'), {})).filter((key) => !f[key])
  for (const [key, x] of Object.entries(f)) {
    const [day, kind] = key.split('.')
    if (!w[key] || fixes[key] === null || (ck[key]?.drop && !fixes[key])) { drop.push(key); continue }
    const v = { ...w[key], ...ck[key]?.fix, ...fixes[key] }
    const nodot = (s) => String(s ?? '').replace(/(\d)[·ㆍ・](\d)/g, '$1.$2').replace(/\s*[·ㆍ・]\s*/g, ', ').trim()
    // 제목에 나온 작품 이름은 이야기에서처럼 「」로 묶는다(이름이 문장처럼 길면 조사와 헷갈린다). 손으로 고친 제목은 그대로
    if (kind === 'media' && !fixes[key]?.t && !v.t.includes('「'))
      for (const [, name] of v.ko.matchAll(/「([^」]{2,})」/g)) v.t = v.t.replace(name, `「${name}」`)
    const img = fixes[key]?.img === null ? undefined : x.img?.u ? x.img : undefined
    ;(months[day.slice(0, 2)] ??= {})[day] ??= {}
    months[day.slice(0, 2)][day][kind] = {
      y: x.y, t: nodot(v.t).replace(/\.$/, ''), ko: nodot(v.ko), en: v.en.trim(), enKo: nodot(v.enKo), w: v.w.map((q) => ({ w: q.w, ko: nodot(q.ko) })), e: v.e,
      ...(img ? { img: { u: img.u.split('?')[0], w: img.w, h: img.h, by: fixes[key]?.by ?? author(img.by), lic: img.lic, page: img.page, ...((fixes[key]?.cap ?? x.cap) && !fixes[key]?.nocap ? { cap: nodot(fixes[key]?.cap ?? x.cap) } : {}) } } : {}),
      src: x.koDoc ? `https://ko.wikipedia.org/wiki/${encodeURIComponent(x.koDoc.replace(/ /g, '_'))}` : `https://en.wikipedia.org/wiki/${encodeURIComponent(x.doc.title.replace(/ /g, '_'))}`, yt: v.yt,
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
await { cand, kr: pickKr, pick: () => pick(args), info, infoko: infoKo, plan, pin: pinAll, lint, write: () => write(args), check: () => check(args), redo: () => redo(args), build }[cmd]()
