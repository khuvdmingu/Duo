// 두 컷 이야기 그림 (12/11): 단어 하나를 「앞 장면 → 바로 뒤 장면」 두 컷으로 그려 앱이 넘겨 보여 준다.
// 한 장으로는 뜻이 잘 안 보이는 단어(추상어·변화·대비)부터, 우선순위 순서대로.
//
//   node scripts/images/story.mjs import data/inbox/story/p1.tsv [--by opus-5.5]   # id|앞 장면|뒤 장면  (줄 순서 = 우선순위)
//   CODEX=<codex.exe> node scripts/images/story.mjs run [--calls 4] [--par 3] [--sheets 6] [--dry]
//   node scripts/images/story.mjs publish     # public/img/story/<slug>-1.webp, -2.webp
//   node scripts/images/story.mjs redo id,id  # 다시 그리기 대기열로
//
// 판 하나(2x2) = 단어 둘: 윗줄 = 단어 A 의 두 컷, 아랫줄 = 단어 B 의 두 컷. 한 번 실행에 판 6장 = 12단어.
// 결과 폴더: <assets>/story-NNN/ (prompt.txt, words.txt, sheet-*.png, cells/<slug>-1.webp …, _확인판.jpg, codex.log)
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn, execFileSync } from 'node:child_process'
import { ROOT, readLexicon, slug, today, updateLexicon } from '../lexicon-lib.mjs'

const [cmd, ...args] = process.argv.slice(2)
const opt = (k, d) => (args.includes(`--${k}`) ? args[args.indexOf(`--${k}`) + 1] : d)
const ASSETS = path.resolve(ROOT, opt('assets', '../duo-assets'))
const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
const WORDS_PER_SHEET = 2
const SHEETS = Number(opt('sheets', 6)) // 한 번 실행에 그릴 판 수

const STYLE =
  'SHARED STYLE (applies to every panel of every sheet): flat vector illustration in a calm editorial style, simple geometric shapes, no outlines, soft subtle grain texture. Keep each whole scene inside a night palette: deep navy panel backgrounds (#181C2C), soft periwinkle indigo (#8C9EFF), warm amber (#F0B25A) as the main accent, and only small touches of off-white for highlights. No large white or bright areas. One clear focal subject per panel, with generous empty margins so it reads at phone size. People are simple and friendly with minimal facial features. Absolutely no text, letters, numbers, labels, arrows-with-words, speech bubbles with writing, borders or frames anywhere — screens, papers, signs and calendars show only simple shapes or lines.'
const LAYOUT =
  'SHARED LAYOUT (repeat exactly for every sheet): a 2x2 grid of four separate 4:3 panels on one canvas, separated by thick plain gutters of solid near-black navy (#0F1115) about 4% of the canvas width, with the same gutter around the outer edge. Each ROW is one tiny two-beat story for one word: the LEFT panel is the first moment and the RIGHT panel is the moment just after. Inside a row keep the same characters, the same colours, the same camera angle, framing and background, so the two panels work as two frames of a short animation — only what the story changes should change, and that change must be big and obvious at a glance. The two rows are unrelated stories. Nothing crosses between panels.'

function nextDir() {
  fs.mkdirSync(ASSETS, { recursive: true })
  const nums = fs.readdirSync(ASSETS).map((d) => d.match(/^story-(\d+)$/)?.[1]).filter(Boolean).map(Number)
  let n = Math.max(0, ...nums) + 1
  return () => path.join(ASSETS, `story-${String(n++).padStart(3, '0')}`)
}

function queue() {
  return [...readLexicon().values()]
    .filter((r) => r.story && (r.story.status === 'queued' || r.story.status === 'redo'))
    .sort((a, b) => (a.story.pri ?? 1e9) - (b.story.pri ?? 1e9))
}

function writeBatch(dir, rows) {
  fs.mkdirSync(dir, { recursive: true })
  const parts = [STYLE, '', LAYOUT, '']
  for (let s = 0; s < rows.length / WORDS_PER_SHEET; s++) {
    parts.push(`SHEET ${s + 1} (${s ? 'a separate image, ' : ''}2x2 grid, shared layout and style):`)
    rows.slice(s * 2, s * 2 + 2).forEach((r, k) => {
      const row = k ? 'Bottom row' : 'Top row'
      parts.push(`${row}, "${r.lemma}" (${r.story.meaning}) — LEFT, first moment: ${r.story.f1} RIGHT, the moment just after: ${r.story.f2}`)
    })
    parts.push('')
  }
  fs.writeFileSync(path.join(dir, 'prompt.txt'), parts.join('\n'))
  fs.writeFileSync(path.join(dir, 'words.txt'), rows.map((r) => r.id).join('\n') + '\n')
}

function runCodex(dir, sheets) {
  return new Promise((resolve) => {
    const p = spawn('bash', [path.join(HERE, 'codex-sheets.sh'), String(sheets), path.join(dir, 'sheet'), path.join(dir, 'prompt.txt')], {
      env: { ...process.env, ASPECT: '4:3 landscape' },
    })
    let out = ''
    p.stdout.on('data', (d) => (out += d))
    p.stderr.on('data', (d) => (out += d))
    p.on('close', (code) => resolve({ code, out: out.trim() }))
  })
}

// 판은 「나온 순서」로만 저장된다. 한도에 걸려 끝이 잘린 것은 앞 판이 그대로 맞지만, 중간 판이 거절되면
// 뒤 판이 앞 단어 자리로 밀린다(12/23 story-109: regardless 자리에 intense 그림). 그때는 아무것도 붙이지 않는다.
function orderBroken(dir, rows, limited) {
  const want = rows.length / WORDS_PER_SHEET
  const got = Array.from({ length: want }, (_, i) => path.join(dir, `sheet-${i + 1}.png`)).filter((f) => fs.existsSync(f)).length
  if (!got || got === want) return false
  const log = path.join(dir, 'codex.log')
  const refused = fs.existsSync(log) && fs.readFileSync(log, 'utf8').includes('moderation_blocked')
  return refused || !limited
}

function cutAndMark(dir, rows, limited = false) {
  if (orderBroken(dir, rows, limited)) {
    console.warn(`${path.basename(dir)}: 중간 판이 빠져 순서를 믿을 수 없음, 단어에 붙이지 않음 (codex.log 확인)`)
    return 0
  }
  const marks = []
  for (let s = 0; s < rows.length / WORDS_PER_SHEET; s++) {
    const sheet = path.join(dir, `sheet-${s + 1}.png`)
    const pair = rows.slice(s * 2, s * 2 + 2)
    if (!fs.existsSync(sheet)) continue
    const names = pair.flatMap((r) => [`${slug(r.id)}-1`, `${slug(r.id)}-2`])
    execFileSync('python', [path.join(HERE, 'cut_grid.py'), sheet, path.join(dir, 'cells'), ...names])
    for (const r of pair) {
      const cells = [1, 2].map((k) => path.join(dir, 'cells', `${slug(r.id)}-${k}.webp`))
      if (!cells.every((c) => fs.existsSync(c))) continue
      marks.push([r.id, { status: 'done', src: cells.map((c) => path.relative(path.join(ROOT, '..'), c).replace(/\\/g, '/')), by: 'codex/gpt-6.2-sol', at: today() }])
    }
  }
  updateLexicon((map) => {
    for (const [id, m] of marks) if (map.has(id)) Object.assign(map.get(id).story, m)
  })
  try {
    execFileSync('python', [path.join(HERE, 'story_contact.py'), dir])
  } catch {}
  return marks.length
}

const commands = {
  import() {
    const file = args.find((a) => !a.startsWith('--') && a !== opt('by'))
    const by = opt('by', 'opus-5.5')
    const lines = fs.readFileSync(file, 'utf8').replace(/\r/g, '').split('\n').filter((l) => l.trim() && !l.startsWith('#'))
    updateLexicon((map) => {
        let pri = Math.max(0, ...[...map.values()].map((r) => r.story?.pri ?? 0))
        let n = 0
        for (const l of lines) {
          const [id, meaning, f1, f2] = l.split('|').map((x) => x.trim())
          const r = map.get(id)
          if (!r) {
            console.warn(`없는 단어: ${id}`)
            continue
          }
          if (!f1 || !f2) throw new Error(`장면 두 개가 필요: ${l}`)
          const keep = r.story?.status === 'done' && r.story.f1 === f1 && r.story.f2 === f2
          if (keep) continue
          r.story = { meaning, f1, f2, by, at: today(), status: 'queued', pri: ++pri }
          n++
        }
        console.log(`두 컷 장면 ${n}개 대기열에`)
      })
  },

  async run() {
    if (!process.env.CODEX && !args.includes('--dry')) throw new Error('CODEX=<codex.exe 경로> 가 필요합니다')
    const CALLS = Number(opt('calls', 4))
    const PAR = Number(opt('par', 3))
    const PER_CALL = WORDS_PER_SHEET * SHEETS
    const q = queue()
    const calls = Math.min(CALLS, Math.ceil(q.length / PER_CALL))
    console.log(`대기 ${q.length}단어 → 이번에 ${calls}번 실행 (한 번에 ${PER_CALL}단어, 동시 ${PAR})`)
    if (args.includes('--dry') || !calls) return
    const next = nextDir()
    const jobs = Array.from({ length: calls }, (_, i) => {
      const rows = q.slice(i * PER_CALL, (i + 1) * PER_CALL)
      const full = rows.slice(0, rows.length - (rows.length % 2))
      return full.length ? { dir: next(), rows: full } : null
    }).filter(Boolean)
    let limited = false
    let drawn = 0
    const worker = async () => {
      while (jobs.length && !limited) {
        const job = jobs.shift()
        writeBatch(job.dir, job.rows)
        const t0 = Date.now()
        const r = await runCodex(job.dir, job.rows.length / WORDS_PER_SHEET)
        if (r.code === 2) limited = true
        const n = cutAndMark(job.dir, job.rows, r.code === 2)
        drawn += n
        console.log(`${path.basename(job.dir)}: ${n}/${job.rows.length}단어, ${Math.round((Date.now() - t0) / 1000)}초 (${r.out.split('\n').pop()})`)
      }
    }
    await Promise.all(Array.from({ length: PAR }, worker))
    console.log(`끝: ${drawn}단어 두 컷${limited ? ' — 코덱스 한도에 걸려 멈춤' : ''}`)
  },

  publish() {
    {
      const map = readLexicon()
      const WORK = path.join(ROOT, '..')
      const pairs = []
      const targets = []
      for (const r of map.values()) {
        const s = r.story
        if (s?.status !== 'done' || !Array.isArray(s.src)) continue
        const files = [1, 2].map((k) => `img/story/${slug(r.id)}-${k}.webp`)
        const fresh = files.every((f, i) => {
          const dst = path.join(ROOT, 'public', f)
          return s.file?.[i] === f && fs.existsSync(dst) && fs.statSync(dst).mtimeMs >= fs.statSync(path.join(WORK, s.src[i])).mtimeMs
        })
        if (fresh) continue
        s.src.forEach((src, i) => pairs.push([path.join(WORK, src), path.join(ROOT, 'public', files[i])]))
        targets.push([r, files])
      }
      if (!pairs.length) return console.log('새로 넣을 두 컷 없음')
      const list = path.join(os.tmpdir(), `duo-story-${Date.now()}.json`)
      fs.writeFileSync(list, JSON.stringify(pairs))
      const out = execFileSync('python', [path.join(ROOT, 'scripts', 'publish_images.py'), list]).toString()
      fs.rmSync(list)
      updateLexicon((m) => {
        for (const [r, files] of targets) m.get(r.id).story.file = files
      })
      console.log(`두 컷 넣음 (${targets.length}단어): ${out.trim()}`)
    }
  },

  redo() {
    const ids = (args[0] || '').split(',').filter(Boolean)
    updateLexicon((map) => {
      for (const id of ids) if (map.get(id)?.story) map.get(id).story.status = 'redo'
    })
    console.log(`다시 그리기: ${ids.length}단어`)
  },
}

if (!commands[cmd]) {
  console.log('명령: import <tsv> | run | publish | redo id,id')
  process.exit(1)
}
Promise.resolve(commands[cmd]()).catch((e) => {
  console.error(e.message)
  process.exit(1)
})
