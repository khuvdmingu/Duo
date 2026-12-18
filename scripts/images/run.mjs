// 그림 대량 생산 실행기
// 단어 DB 에서 장면이 준비된 단어를 학습 순서대로 24개씩(2x2 판 6장) 묶어 코덱스로 그리고,
// 자르기 → 확인판 → 단어 DB 표시 → 앱에 넣기까지 한다. 한도에 걸리면 멈춘다.
//
//   CODEX=<codex.exe> node scripts/images/run.mjs [--calls 10] [--par 3] [--levels B2,C1,B1] [--assets ../duo-assets] [--dry]
//
// - 장면이 "약함"인 단어는 Opus·Fable 이 다시 쓸 때까지 건너뛴다 (fable 까지 약하면 그림 없이 skip).
// - 결과 폴더: <assets>/batch-NNN/ (scenes.tsv, prompt.txt, words.txt, sheet-*.png, cells/, _확인판.jpg, codex.log)
// - 실행이 끝나면 node scripts/lexicon.mjs publish-images 와 build-words 를 돌린다.
import fs from 'node:fs'
import path from 'node:path'
import { spawn, execFileSync } from 'node:child_process'
import { ROOT, readLexicon, slug, today, updateLexicon } from '../lexicon-lib.mjs'

const args = process.argv.slice(2)
const opt = (k, d) => (args.includes(`--${k}`) ? args[args.indexOf(`--${k}`) + 1] : d)
const CALLS = Number(opt('calls', 10))
const PAR = Number(opt('par', 3))
const PER_SHEET = 4
const SHEETS = 6
const PER_CALL = PER_SHEET * SHEETS
const ASSETS = path.resolve(ROOT, opt('assets', '../duo-assets'))
const DRY = args.includes('--dry')
// --senses (12/12): 단어 대표 그림 대신 둘째 뜻 그림(senseImages)을 그린다. 결과 폴더는 sense-NNN
const SENSES = args.includes('--senses')
// --meme (12/13): 그림 스타일 「밈」용 밈 캐릭터 그림(단어 칸 meme)을 그린다. 결과 폴더는 meme-NNN.
// 그림체·캐릭터는 data/inbox/meme/style.txt · character.txt(첫 줄 = 캐릭터 이름, 장면의 MEME 자리에 들어감), 참고 그림은 --ref 또는 data/inbox/meme/ref.png
const MEME = args.includes('--meme')
const PREFIX = SENSES ? 'sense' : MEME ? 'meme' : 'batch'
const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
const MEME_DIR = path.join(ROOT, 'data', 'inbox', 'meme')
const MEME_REF = MEME ? path.resolve(ROOT, opt('ref', path.join(MEME_DIR, 'ref.png'))) : null
function memeText(name) {
  const f = path.join(MEME_DIR, name)
  if (!fs.existsSync(f)) {
    console.error(`--meme 에는 ${path.relative(ROOT, f)} 가 필요하다 (캐릭터를 고른 뒤 만든다)`)
    process.exit(1)
  }
  return fs.readFileSync(f, 'utf8').trim()
}
const MEME_CHAR = MEME ? memeText('character.txt') : ''
const MEME_NAME = MEME ? MEME_CHAR.split(/\r?\n/)[0].trim() : ''

const STYLE =
  'SHARED STYLE (applies to every panel of every sheet): flat vector illustration in a calm editorial style, simple geometric shapes, no outlines, soft subtle grain texture. Keep each whole scene inside a night palette: deep navy panel backgrounds (#181C2C), soft periwinkle indigo (#8C9EFF), warm amber (#F0B25A) as the main accent, and only small touches of off-white for highlights. No large white or bright areas. One clear focal subject per panel, centered, with generous empty margins so it reads at phone size. People are simple and friendly with minimal facial features. Absolutely no text, letters, numbers, labels, borders or frames anywhere — screens, papers, signs and calendars show only simple shapes or lines.'
const LAYOUT =
  'SHARED LAYOUT (repeat exactly for every sheet): a 2x2 grid of four separate illustrations on one canvas. Four equal 4:3 panels separated by thick plain gutters of solid near-black navy (#0F1115) about 4% of the canvas width, with the same gutter around the outer edge. Each panel is fully self-contained; nothing crosses between panels.'
const POS = ['Top-left', 'Top-right', 'Bottom-left', 'Bottom-right']
const SHEET_STYLE = MEME ? `${memeText('style.txt')}

THE CHARACTER (the star of every panel; keep it identical everywhere):
${MEME_CHAR}` : STYLE

function queue() {
  if (SENSES) return senseQueue()
  if (MEME) return memeQueue()
  const info = new Map(JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'data', 'oxford.generated.json'), 'utf8')).words.map((w) => [w.id, w]))
  // --levels C1 처럼 고를 수 있다 (12/7: 이미 알 것 같은 쉬운 수준은 빼고 모를 법한 단어부터)
  const levels = String(opt('levels', 'B2,C1,B1')).split(',').map((x) => x.trim()).filter(Boolean)
  return [...readLexicon().values()]
    .filter((r) => r.scene && !r.scene.weak && levels.includes(info.get(r.id)?.level))
    .filter((r) => !r.image || r.image.status === 'none' || r.image.status === 'queued' || r.image.status === 'redo')
    .sort((a, b) => levels.indexOf(info.get(a.id).level) - levels.indexOf(info.get(b.id).level) || info.get(a.id).rank - info.get(b.id).rank)
}

/** 둘째 뜻 대기열: 한 줄 = 단어 하나의 뜻 하나. id 는 「단어 id~s뜻번호」, name 은 그림 파일 이름 */
function senseQueue() {
  const info = new Map(JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'data', 'oxford.generated.json'), 'utf8')).words.map((w) => [w.id, w]))
  const levels = String(opt('levels', 'B2,C1,B1')).split(',').map((x) => x.trim()).filter(Boolean)
  const rows = []
  for (const r of readLexicon().values()) {
    const w = info.get(r.id)
    if (!w || !levels.includes(w.level)) continue
    for (const [s, im] of Object.entries(r.senseImages ?? {})) {
      if (!['none', 'queued', 'redo'].includes(im.status) || im.ko !== r.senses[s]?.ko) continue
      rows.push({ id: `${r.id}~s${s}`, wid: r.id, s, lemma: r.lemma, name: `${slug(r.id)}-s${s}`, scene: { meaning: im.meaning, text: im.text, by: im.by }, level: w.level, rank: w.rank })
    }
  }
  return rows.sort((a, b) => levels.indexOf(a.level) - levels.indexOf(b.level) || a.rank - b.rank)
}

/** 밈 그림 대기열 (12/13): 단어 칸 meme { meaning, text, status } — 감정·태도 형용사. 장면의 MEME 은 고른 캐릭터 이름으로 */
function memeQueue() {
  const info = new Map(JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'data', 'oxford.generated.json'), 'utf8')).words.map((w) => [w.id, w]))
  const levels = String(opt('levels', 'B2,C1,B1,A2,A1')).split(',').map((x) => x.trim()).filter(Boolean)
  const rows = []
  for (const r of readLexicon().values()) {
    const w = info.get(r.id)
    const m = r.meme
    if (!w || !m || !levels.includes(w.level) || !['none', 'queued', 'redo'].includes(m.status)) continue
    rows.push({ id: r.id, meme: true, lemma: r.lemma, name: slug(r.id), scene: { meaning: m.meaning, text: m.text.replace(/\bMEME\b/g, MEME_NAME), by: m.by }, level: w.level, rank: w.rank })
  }
  return rows.sort((a, b) => levels.indexOf(a.level) - levels.indexOf(b.level) || a.rank - b.rank)
}

function nextBatchDir() {
  fs.mkdirSync(ASSETS, { recursive: true })
  const nums = fs.readdirSync(ASSETS).map((d) => d.match(new RegExp(`^${PREFIX}-(\\d+)$`))?.[1]).filter(Boolean).map(Number)
  let n = Math.max(0, ...nums) + 1
  return () => path.join(ASSETS, `${PREFIX}-${String(n++).padStart(3, '0')}`)
}

function writeBatch(dir, rows) {
  fs.mkdirSync(dir, { recursive: true })
  const parts = [SHEET_STYLE, '', LAYOUT, '']
  for (let s = 0; s < rows.length / PER_SHEET; s++) {
    parts.push(`SHEET ${s + 1} (${s ? 'a separate image, ' : ''}2x2 grid, shared layout and style):`)
    rows.slice(s * PER_SHEET, s * PER_SHEET + PER_SHEET).forEach((r, k) => parts.push(`${POS[k]}, "${r.lemma} (${r.scene.meaning})": ${r.scene.text}`))
    parts.push('')
  }
  fs.writeFileSync(path.join(dir, 'prompt.txt'), parts.join('\n'))
  fs.writeFileSync(path.join(dir, 'words.txt'), rows.map((r) => r.id).join('\n') + '\n')
  fs.writeFileSync(path.join(dir, 'scenes.tsv'), rows.map((r) => [r.id, r.scene.meaning, r.scene.text, r.scene.by].join('|')).join('\n') + '\n')
}

function runCodex(dir, sheets) {
  return new Promise((resolve) => {
    const refs = MEME && fs.existsSync(MEME_REF) ? [MEME_REF] : []
    const p = spawn('bash', [path.join(HERE, refs.length ? 'codex-sheets-ref.sh' : 'codex-sheets.sh'), String(sheets), path.join(dir, 'sheet'), path.join(dir, 'prompt.txt'), ...refs], {
      env: { ...process.env, ASPECT: '4:3 landscape' },
    })
    let out = ''
    p.stdout.on('data', (d) => (out += d))
    p.stderr.on('data', (d) => (out += d))
    p.on('close', (code) => resolve({ code, out: out.trim() }))
  })
}

function cutAndMark(dir, rows) {
  const done = []
  const marks = []
  for (let s = 0; s < rows.length / PER_SHEET; s++) {
    const sheet = path.join(dir, `sheet-${s + 1}.png`)
    const group = rows.slice(s * PER_SHEET, s * PER_SHEET + PER_SHEET)
    if (!fs.existsSync(sheet)) continue
    execFileSync('python', [path.join(HERE, 'cut_grid.py'), sheet, path.join(dir, 'cells'), ...group.map((r) => r.name ?? slug(r.id))])
    for (const r of group) {
      const cell = path.join(dir, 'cells', `${r.name ?? slug(r.id)}.webp`)
      if (!fs.existsSync(cell)) continue
      marks.push([r, { status: 'done', src: path.relative(path.join(ROOT, '..'), cell).replace(/\\/g, '/'), by: 'codex/gpt-6.2-sol', at: today() }])
      done.push(r.id)
    }
  }
  // 그리지 못한 단어는 다음 실행에서 다시
  for (const r of rows) if (!done.includes(r.id)) marks.push([r, { status: 'queued', src: null, by: null, at: today() }])
  updateLexicon((map) => {
    for (const [r, image] of marks) {
      const w = map.get(r.wid ?? r.id)
      if (!w) continue
      // 둘째 뜻이면 장면(ko·meaning·text)은 그대로 두고 그림 칸만
      if (r.wid) w.senseImages[r.s] = { ...w.senseImages[r.s], status: image.status, src: image.src, at: image.at, drawnBy: image.by ?? undefined }
      // 밈 대기열 줄만 meme: true. 보통 대기열 줄은 단어 원본이라 r.meme 에 밈 장면 객체가 있을 수 있다 (12/18 unable 사고)
      else if (r.meme === true) w.meme = { ...w.meme, status: image.status, src: image.src, at: image.at, drawnBy: image.by ?? undefined }
      else w.image = image
    }
  })
  try {
    execFileSync('python', [path.join(HERE, 'contact.py'), dir])
  } catch {}
  return done.length
}

async function main() {
  if (!process.env.CODEX && !DRY) throw new Error('CODEX=<codex.exe 경로> 가 필요합니다')
  const q = queue()
  const calls = Math.min(CALLS, Math.floor(q.length / PER_CALL) + (q.length % PER_CALL ? 1 : 0))
  console.log(`대기 ${q.length}단어 → 이번에 ${calls}번 실행 (한 번에 ${PER_CALL}단어, 동시 ${PAR})`)
  if (DRY || !calls) return
  const nextDir = nextBatchDir()
  const jobs = Array.from({ length: calls }, (_, i) => {
    const rows = q.slice(i * PER_CALL, (i + 1) * PER_CALL)
    // 판은 4단어씩이라 끝에 모자라면 그 판은 다음에
    const full = rows.slice(0, rows.length - (rows.length % PER_SHEET))
    return full.length ? { dir: nextDir(), rows: full } : null
  }).filter(Boolean)
  let limited = false
  let drawn = 0
  const worker = async () => {
    while (jobs.length && !limited) {
      const job = jobs.shift()
      writeBatch(job.dir, job.rows)
      const t0 = Date.now()
      const r = await runCodex(job.dir, job.rows.length / PER_SHEET)
      if (r.code === 2) limited = true
      const n = cutAndMark(job.dir, job.rows)
      drawn += n
      console.log(`${path.basename(job.dir)}: ${n}/${job.rows.length}단어, ${Math.round((Date.now() - t0) / 1000)}초 (${r.out.split('\n').pop()})`)
    }
  }
  await Promise.all(Array.from({ length: PAR }, worker))
  console.log(`끝: ${drawn}단어 그림${limited ? ' — 코덱스 한도에 걸려 멈춤' : ''}`)
  execFileSync('node', [path.join(ROOT, 'scripts', 'lexicon.mjs'), 'publish-images'], { stdio: 'inherit' })
  execFileSync('node', [path.join(ROOT, 'scripts', 'build-words.mjs')], { stdio: 'inherit' })
}

main().catch((e) => {
  console.error(e.message)
  process.exit(1)
})
