/*
 * 「오늘의 역사」 후보 모으기 (12/21). 결과는 저장소 밖 work/duo-assets/today-history/ 에 둔다.
 *  - 영어 위키백과: 편집자가 고른 「On this day」와 날짜 문서의 Events (글 CC BY-SA 4.0)
 *  - 한국어 위키백과: 날짜 문서의 사건·문화 항목 (CC BY-SA 4.0)
 *  - 위키데이터(CC0): TV 프로그램·영화·게임·음반·웹사이트가 처음 나온 날
 * 위키미디어는 이름 모를 요청을 1분에 10번쯤만 받는다 → 문서 50개를 요청 하나로 묶고, 요청 사이를 7초 띄운다.
 * 쓰기: node scripts/today-collect.mjs [wiki|wd|kr]   (이미 받은 묶음은 건너뛴다)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const OUT = process.env.TODAY_DIR ?? path.resolve(import.meta.dirname, '../../duo-assets/today-history')
const RAW = path.join(OUT, 'pages')
mkdirSync(RAW, { recursive: true })
const HEADERS = { 'User-Agent': 'otd-builder/1.0 (personal study app)' }
const p2 = (n) => String(n).padStart(2, '0')
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DAYS = Array.from({ length: 366 }, (_, i) => new Date(Date.UTC(2024, 0, 1 + i))).map((d) => [d.getUTCMonth() + 1, d.getUTCDate()])
const rest = (ms) => new Promise((ok) => setTimeout(ok, ms))

async function get(url, q, tries = 5) {
  for (let i = 0; ; i++) {
    let wait = 2000 * (i + 1)
    try {
      const r = await fetch(url, { method: 'POST', headers: { ...HEADERS, Accept: 'application/sparql-results+json, application/json' }, body: new URLSearchParams(q), signal: AbortSignal.timeout(58_000) })
      if (r.ok) return await r.json()
      // 너무 잦다고 하면(429) 서버가 말한 만큼 쉰다
      if (r.status === 429) wait = (Number(r.headers.get('retry-after')) || 30) * 1000 + 1000
      if (i >= tries - 1) throw new Error(`${r.status}`)
    } catch (e) {
      if (i >= tries - 1) throw e
    }
    await rest(wait)
  }
}

async function wiki() {
  const sets = [
    ['en-sel', 'https://en.wikipedia.org/w/api.php', ([m, d]) => `Wikipedia:On this day/${MONTHS[m - 1]} ${d}`],
    ['en-day', 'https://en.wikipedia.org/w/api.php', ([m, d]) => `${MONTHS[m - 1]} ${d}`],
    ['ko-day', 'https://ko.wikipedia.org/w/api.php', ([m, d]) => `${m}월 ${d}일`],
  ]
  for (const [name, api, title] of sets) {
    const f = path.join(RAW, `${name}.json`)
    const got = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {}
    const todo = DAYS.filter(([m, d]) => !got[`${p2(m)}-${p2(d)}`])
    // 글이 길면 한 번에 다 못 담는다 → 20개씩
    for (let i = 0; i < todo.length; i += 20) {
      const part = todo.slice(i, i + 20)
      const key = new Map(part.map((x) => [title(x), `${p2(x[0])}-${p2(x[1])}`]))
      let cont = {}
      do {
        const j = await get(api, { action: 'query', prop: 'revisions', rvslots: 'main', rvprop: 'content', format: 'json', formatversion: '2', titles: [...key.keys()].join('|'), ...cont })
        const back = new Map((j.query.normalized ?? []).map((n) => [n.to, n.from]))
        for (const p of j.query.pages) {
          const k = key.get(p.title) ?? key.get(back.get(p.title))
          const c = p.revisions?.[0]?.slots?.main?.content
          if (k && c) got[k] = c
        }
        cont = j.continue ?? null
        await rest(7000)
      } while (cont)
      writeFileSync(f, JSON.stringify(got))
      console.log(name, Object.keys(got).length)
    }
  }
}

const sparql = async (query) => (await get('https://query.wikidata.org/sparql', { query, format: 'json' }, 3)).results.bindings
/** 종류별: 위키 언어판 수가 많은(=유명한) 항목 → 하루까지 정확한 첫 날짜 */
const KINDS = [
  ['tv', ['Q5398426', 'Q15416', 'Q1259759', 'Q63952888', 'Q581714'], 22, ['P580', 'P577']],
  ['film', ['Q11424', 'Q202866', 'Q29168811'], 55, ['P577']],
  ['game', ['Q7889', 'Q7058673'], 28, ['P577']],
  ['album', ['Q482994', 'Q134556', 'Q7366', 'Q105543609'], 45, ['P577']],
  ['site', ['Q35127', 'Q7397', 'Q3220391', 'Q63241860', 'Q620615', 'Q166142'], 45, ['P571', 'P577', 'P580']],
  ['channel', ['Q2001305', 'Q1616075', 'Q1126006', 'Q10689397', 'Q14350', 'Q41298', 'Q11032'], 20, ['P571', 'P580']],
]
async function wd() {
  const f = path.join(OUT, 'wikidata.json')
  const all = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : []
  for (const [kind, classes, min, props] of KINDS) {
    if (all.some((x) => x.kind === kind)) continue
    const items = new Map()
    for (const c of classes) {
      const b = await sparql(`SELECT ?i ?n WHERE { ?i wdt:P31 wd:${c}; wikibase:sitelinks ?n. FILTER(?n>=${min}) }`).catch((e) => (console.log(kind, c, '목록 실패', e.message), []))
      for (const x of b) items.set(x.i.value.split('/').pop(), +x.n.value)
      await rest(1500)
    }
    const ids = [...items.keys()]
    const first = new Map()
    for (let i = 0; i < ids.length; i += 300) {
      const c = ids.slice(i, i + 300)
      const b = await sparql(`SELECT ?i ?v ?en ?ko WHERE { VALUES ?i { ${c.map((x) => `wd:${x}`).join(' ')} } ${props.map((p) => `{ ?i p:${p}/psv:${p} ?n. }`).join(' UNION ')} ?n wikibase:timePrecision 11; wikibase:timeValue ?v. OPTIONAL{?i rdfs:label ?en FILTER(LANG(?en)="en")} OPTIONAL{?i rdfs:label ?ko FILTER(LANG(?ko)="ko")} }`).catch((e) => (console.log(kind, '날짜 실패', e.message), []))
      for (const x of b) {
        const id = x.i.value.split('/').pop()
        const v = x.v.value.slice(0, 10)
        const old = first.get(id)
        if (!old || v < old.date) first.set(id, { kind, id, n: items.get(id), date: v, en: x.en?.value, ko: x.ko?.value })
      }
      await rest(1500)
    }
    all.push(...first.values())
    writeFileSync(f, JSON.stringify(all))
    console.log(kind, '항목', ids.length, '날짜 있는 것', first.size)
  }
  console.log('위키데이터 날수', new Set(all.map((x) => x.date.slice(5))).size, '건수', all.length)
}

/** 한국 작품: 만든 나라가 한국인 드라마·예능·영화·노래·게임 → wikidata-kr.json */
async function kr() {
  const T = { tv: ['Q5398426', 'Q15416', 'Q117467246', 'Q1259759', 'Q63952888', 'Q581714', 'Q526877'], film: ['Q11424', 'Q202866', 'Q29168811', 'Q24862'], game: ['Q7889', 'Q7058673'], album: ['Q482994', 'Q134556', 'Q7366', 'Q105543609', 'Q169930', 'Q208569'] }
  const b = await sparql('SELECT ?i ?n ?c WHERE { ?i wdt:P495 wd:Q884; wdt:P31 ?c; wikibase:sitelinks ?n. FILTER(?n>=9) }')
  const items = new Map()
  for (const x of b) {
    const kind = Object.keys(T).find((k) => T[k].includes(x.c.value.split('/').pop()))
    if (kind) items.set(x.i.value.split('/').pop(), { kind, n: +x.n.value })
  }
  const ids = [...items.keys()]
  const first = new Map()
  for (let i = 0; i < ids.length; i += 300) {
    const rows = await sparql(`SELECT ?i ?v ?en ?ko WHERE { VALUES ?i { ${ids.slice(i, i + 300).map((x) => `wd:${x}`).join(' ')} } { ?i p:P580/psv:P580 ?n. } UNION { ?i p:P577/psv:P577 ?n. } ?n wikibase:timePrecision 11; wikibase:timeValue ?v. OPTIONAL{?i rdfs:label ?en FILTER(LANG(?en)="en")} OPTIONAL{?i rdfs:label ?ko FILTER(LANG(?ko)="ko")} }`)
    for (const x of rows) {
      const id = x.i.value.split('/').pop()
      const v = x.v.value.slice(0, 10)
      const old = first.get(id)
      if (!old || v < old.date) first.set(id, { ...items.get(id), id, date: v, en: x.en?.value, ko: x.ko?.value, kr: true })
    }
    await rest(1500)
  }
  const all = [...first.values()].filter((x) => x.en)
  writeFileSync(path.join(OUT, 'wikidata-kr.json'), JSON.stringify(all))
  console.log('한국 작품', ids.length, '날짜 있는 것', all.length, '날수', new Set(all.map((x) => x.date.slice(5))).size)
}

const which = process.argv[2]
if (which === 'kr') await kr()
else
await Promise.all([which !== 'wd' && wiki(), which !== 'wiki' && wd()])
console.log('끝')
