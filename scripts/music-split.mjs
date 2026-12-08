#!/usr/bin/env node
/*
 * 큰 음악 파일 하나(브금 모음 등)를 곡마다 잘라 「내 음악」에 넣기 좋게 만든다 (12/8)
 *
 *   node scripts/music-split.mjs <원본 파일> [옵션]
 *
 * 자르는 기준 (하나 고름, 안 주면 조용한 틈)
 *   --chapters <txt>   구간 목록 파일. 유튜브 설명란·고정 댓글의 「00:00 제목」 줄을 그대로 붙여 넣은 것
 *                      (「제목 03:21」「[1:02:03] 제목」「01. 제목 - 00:00」도 읽음)
 *   --silence          곡 사이 조용한 틈을 찾아 자름 (--silence-db -40, --silence-sec 1.0, --min 40)
 *   --every <길이>     일정 길이로 자름 (예: 10m, 600, 1h). 한 곡을 몇 시간 늘인 파일에 씀
 *
 * 그 밖
 *   --album <이름>     묶음 이름 (기본: 원본 파일 이름). 앱에서 이 이름으로 묶여 보임
 *   --kbps <숫자>      opus 음질 (기본 96. 앱 기본 곡은 48, 128 이면 원본과 거의 같음)
 *   --out <폴더>       (기본: work/duo-assets/my-music/<묶음 이름>/ — 저장소 밖. 저장소는 공개라 남의 곡을 넣지 않는다)
 *   --jobs <숫자>      동시에 자를 곡 수 (기본 4)
 *   --dry              자를 구간만 보여 주고 끝냄
 *
 * 하는 일
 *   - 구간마다 소리 크기를 두 번 재서(loudnorm 2-pass) 앱 기본 곡과 같은 -16 LUFS 로 맞춘다
 *   - 앞 0.3초·뒤 1.2초를 살짝 줄여(페이드) 자른 자리가 툭 끊기지 않게 한다
 *   - 48kHz opus(.ogg)로 쓰고 제목·묶음·곡 번호와 DUO_LUFS=-16 표시를 붙인다
 *     → 앱 「내 음악」이 이 표시를 읽어 묶음으로 보여 주고, 소리 크기 재기를 건너뛴다
 *
 * ffmpeg: 환경변수 FFMPEG → work/duo-assets/tts/node_modules/ffmpeg-static/ffmpeg.exe → PATH 의 ffmpeg
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, statSync, writeFileSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const TARGET_LUFS = -16

// ---------- 인자 ----------
const argv = process.argv.slice(2)
const opt = { silenceDb: -40, silenceSec: 1.0, min: 40, kbps: 96, jobs: 4 }
let input = null
for (let i = 0; i < argv.length; i++) {
  const a = argv[i]
  const next = () => {
    if (i + 1 >= argv.length) die(`${a} 다음에 값이 필요해요`)
    return argv[++i]
  }
  if (a === '--chapters') opt.chapters = next()
  else if (a === '--silence') opt.silence = true
  else if (a === '--silence-db') opt.silenceDb = Number(next())
  else if (a === '--silence-sec') opt.silenceSec = Number(next())
  else if (a === '--min') opt.min = Number(next())
  else if (a === '--every') opt.every = parseLength(next())
  else if (a === '--album') opt.album = next()
  else if (a === '--kbps') opt.kbps = Number(next())
  else if (a === '--out') opt.out = next()
  else if (a === '--jobs') opt.jobs = Math.max(1, Number(next()) || 1)
  else if (a === '--dry') opt.dry = true
  else if (a === '-h' || a === '--help') usage(0)
  else if (a.startsWith('--')) die(`모르는 옵션: ${a}`)
  else if (!input) input = a
  else die(`원본 파일은 하나만: ${a}`)
}
if (!input) usage(1)
if (!existsSync(input)) die(`파일이 없어요: ${input}`)
if ([opt.chapters, opt.silence, opt.every].filter(Boolean).length > 1) die('--chapters · --silence · --every 중 하나만 써요')

function usage(code) {
  console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0].replace(/^#!.*\n\/\*\n?/, '').replace(/^ \* ?/gm, ''))
  process.exit(code)
}
function die(msg) {
  console.error(`✗ ${msg}`)
  process.exit(1)
}

/** 10m · 1h · 90s · 600 · 1:30:00 → 초 */
export function parseLength(s) {
  const t = String(s).trim()
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t)
  const m = /^(\d+(?:\.\d+)?)\s*(h|m|s)$/i.exec(t)
  if (m) return Number(m[1]) * { h: 3600, m: 60, s: 1 }[m[2].toLowerCase()]
  const c = toSec(t)
  if (c != null) return c
  die(`길이를 못 읽었어요: ${s}`)
}

// ---------- 시간·이름 ----------
/** 1:02:03 · 02:03 · 2:03 → 초 */
export function toSec(t) {
  const p = t.split(':').map(Number)
  if (p.some((x) => !Number.isFinite(x)) || p.length < 2 || p.length > 3) return null
  return p.reduce((acc, x) => acc * 60 + x, 0)
}
const fmt = (sec) => {
  const s = Math.max(0, Math.round(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`
}
/** 윈도·안드로이드 파일 이름에 못 쓰는 글자를 뺀다 */
const safeName = (s) =>
  s
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '')
    .slice(0, 80) || '곡'

/**
 * 구간 목록 읽기: 줄마다 첫 시간 표시를 시작 시각으로, 나머지를 제목으로
 * 「00:00 헤네시스」「[00:00] 헤네시스」「헤네시스 - 0:00」「01. 헤네시스 (03:21)」
 */
export function parseChapters(text) {
  const out = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const m = /(?:^|[^\d:])((?:\d{1,2}:)?\d{1,2}:\d{2})(?![\d:])/.exec(line)
    if (!m) continue
    const start = toSec(m[1])
    if (start == null) continue
    const title = (line.slice(0, m.index + m[0].indexOf(m[1])) + ' ' + line.slice(m.index + m[0].length))
      .replace(/\[\s*\]|\(\s*\)|\{\s*\}/g, ' ') // 시간을 감쌌던 빈 괄호만 (「(구) 메인화면」의 괄호는 남김)
      .replace(/^\s*\d{1,3}\s*[.)]\s+/, '') // 앞 번호 「01. 」
      .replace(/^[\s\-–—|:~·•]+|[\s\-–—|:~·•]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim()
    out.push({ start, title })
  }
  out.sort((a, b) => a.start - b.start)
  // 같은 시각이 두 번이면 뒤엣것을 버림
  return out.filter((c, i) => i === 0 || c.start > out[i - 1].start)
}

// ---------- ffmpeg ----------
function findFfmpeg() {
  const cands = [process.env.FFMPEG, path.resolve(ROOT, '..', 'duo-assets', 'tts', 'node_modules', 'ffmpeg-static', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg')].filter(Boolean)
  for (const c of cands) if (existsSync(c)) return c
  return 'ffmpeg'
}
const FFMPEG = findFfmpeg()

function run(args) {
  return new Promise((resolve, reject) => {
    const p = spawn(FFMPEG, ['-hide_banner', '-nostdin', ...args], { stdio: ['ignore', 'ignore', 'pipe'] })
    let err = ''
    p.stderr.on('data', (d) => (err += d))
    p.on('error', (e) => reject(new Error(`ffmpeg 을 못 열었어요 (${FFMPEG}): ${e.message}`)))
    p.on('close', (code) => (code === 0 ? resolve(err) : reject(new Error(err.split('\n').slice(-6).join('\n')))))
  })
}

async function duration(file) {
  const err = await run(['-i', file, '-f', 'null', '-t', '0', '-']).catch((e) => e.message)
  const m = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(err)
  if (!m) die('길이를 못 읽었어요 (음악 파일이 맞나요?)')
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
}

/** 조용한 틈 [시작, 끝] 목록 */
async function silences(file) {
  const err = await run(['-i', file, '-vn', '-af', `silencedetect=noise=${opt.silenceDb}dB:d=${opt.silenceSec}`, '-f', 'null', '-'])
  const list = []
  let s = null
  for (const line of err.split('\n')) {
    const a = /silence_start:\s*(-?[\d.]+)/.exec(line)
    const b = /silence_end:\s*([\d.]+)/.exec(line)
    if (a) s = Math.max(0, Number(a[1]))
    if (b && s != null) {
      list.push([s, Number(b[1])])
      s = null
    }
  }
  return list
}

// ---------- 구간 정하기 ----------
const album = safeName(opt.album ?? path.basename(input).replace(/\.[^.]+$/, ''))
const total = await duration(input)
let segs = [] // { start, end, title }

if (opt.chapters) {
  if (!existsSync(opt.chapters)) die(`구간 목록 파일이 없어요: ${opt.chapters}`)
  const ch = parseChapters(readFileSync(opt.chapters, 'utf8'))
  if (!ch.length) die('구간 목록에서 「00:00 제목」 같은 줄을 하나도 못 찾았어요')
  const late = ch.filter((c) => c.start >= total)
  if (late.length) console.warn(`! 파일 길이(${fmt(total)})보다 늦은 구간 ${late.length}개는 뺐어요: ${late.map((c) => fmt(c.start)).join(', ')}`)
  const ok = ch.filter((c) => c.start < total)
  if (ok[0].start > 5) console.warn(`! 첫 구간이 ${fmt(ok[0].start)} 에 시작해요. 그 앞은 버려요`)
  segs = ok.map((c, i) => ({ start: c.start, end: i + 1 < ok.length ? ok[i + 1].start : total, title: c.title }))
} else if (opt.every) {
  if (opt.every < 30) die('--every 는 30초 이상으로 써요')
  for (let s = 0, n = 1; s < total - 1; s += opt.every, n++) segs.push({ start: s, end: Math.min(total, s + opt.every), title: `${album} ${n}` })
  // 마지막 조각이 너무 짧으면 앞 조각에 붙임
  if (segs.length > 1 && segs.at(-1).end - segs.at(-1).start < Math.min(60, opt.every / 3)) {
    const last = segs.pop()
    segs.at(-1).end = last.end
  }
} else {
  console.log(`조용한 틈 찾는 중… (${opt.silenceDb}dB 아래 ${opt.silenceSec}초 이상)`)
  const sil = await silences(input)
  // 맨 앞·맨 뒤 조용한 부분은 잘라 내고, 사이 틈은 가운데에서 자름
  let from = sil.length && sil[0][0] < 0.5 ? sil[0][1] : 0
  let to = sil.length && sil.at(-1)[1] > total - 0.5 ? sil.at(-1)[0] : total
  const cuts = sil.filter(([a, b]) => a > from + 1 && b < to - 1).map(([a, b]) => [a, b])
  let s = from
  for (const [a, b] of cuts) {
    segs.push({ start: s, end: a + Math.min(0.5, (b - a) / 2) })
    s = b - Math.min(0.3, (b - a) / 2)
  }
  segs.push({ start: s, end: to })
  // 너무 짧은 조각(효과음·짧은 쉼)은 앞 조각에 붙임
  const merged = []
  for (const g of segs) {
    if (merged.length && g.end - g.start < opt.min) merged.at(-1).end = g.end
    else merged.push(g)
  }
  if (merged.length > 1 && merged[0].end - merged[0].start < opt.min) {
    merged[1].start = merged[0].start
    merged.shift()
  }
  segs = merged.map((g, i) => ({ ...g, title: `${album} ${String(i + 1).padStart(2, '0')}` }))
  if (segs.length === 1) console.warn('! 조용한 틈을 못 찾아 통째로 한 곡이에요. --silence-db -35 나 --silence-sec 0.6 으로 다시 해 보거나 --chapters 를 써요')
}

segs = segs.filter((g) => g.end - g.start >= 3)
const width = String(segs.length).length < 2 ? 2 : String(segs.length).length
segs.forEach((g, i) => {
  g.n = i + 1
  g.title = g.title || `${album} ${g.n}`
  g.file = `${String(g.n).padStart(width, '0')} ${safeName(g.title)}.ogg`
})

console.log(`\n원본  ${input}  (${fmt(total)})`)
console.log(`묶음  ${album}  · ${segs.length}곡 · opus ${opt.kbps}kbps · ${TARGET_LUFS} LUFS\n`)
for (const g of segs) console.log(`  ${String(g.n).padStart(width)}  ${fmt(g.start).padStart(8)} – ${fmt(g.end).padEnd(8)} ${fmt(g.end - g.start).padStart(6)}  ${g.title}`)
const estMB = (total * opt.kbps * 1000) / 8 / 1024 / 1024
console.log(`\n예상 크기 약 ${estMB.toFixed(0)}MB`)
const long = segs.filter((g) => ((g.end - g.start) * opt.kbps * 1000) / 8 > 38 * 1024 * 1024)
if (long.length) console.warn(`! 40MB 가 넘어 앱에 못 넣을 곡 ${long.length}개: ${long.map((g) => g.n).join(', ')} → --kbps 를 낮추거나 --every 로 나눠요`)
if (opt.dry) process.exit(0)

// ---------- 자르기 ----------
const outDir = path.resolve(opt.out ?? path.join(ROOT, '..', 'duo-assets', 'my-music', album))
if (outDir.startsWith(ROOT + path.sep)) die(`저장소 안에는 쓰지 않아요 (공개 저장소): ${outDir}`)
mkdirSync(outDir, { recursive: true })

async function cut(g) {
  const len = g.end - g.start
  const seek = ['-ss', g.start.toFixed(3), '-t', len.toFixed(3), '-i', input, '-vn']
  // 1) 소리 크기 재기
  const err = await run([...seek, '-af', `loudnorm=I=${TARGET_LUFS}:TP=-1.5:LRA=11:print_format=json`, '-f', 'null', '-'])
  const j = JSON.parse(err.slice(err.lastIndexOf('{'), err.lastIndexOf('}') + 1))
  const ln =
    Number(j.input_i) > -70
      ? `loudnorm=I=${TARGET_LUFS}:TP=-1.5:LRA=11:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}:linear=true,`
      : '' // 거의 무음이면 그대로
  const fadeOut = Math.min(1.2, len / 4)
  const af = `${ln}aresample=48000,afade=t=in:d=${Math.min(0.3, len / 8).toFixed(2)},afade=t=out:st=${(len - fadeOut).toFixed(3)}:d=${fadeOut.toFixed(2)}`
  const dest = path.join(outDir, g.file)
  // 2) 맞춰서 쓰기
  await run([
    '-y',
    ...seek,
    '-af',
    af,
    '-map_metadata',
    '-1',
    '-c:a',
    'libopus',
    '-b:a',
    `${opt.kbps}k`,
    '-vbr',
    'on',
    '-application',
    'audio',
    '-metadata',
    `title=${g.title}`,
    '-metadata',
    `album=${album}`,
    '-metadata',
    `track=${g.n}/${segs.length}`,
    '-metadata',
    `DUO_LUFS=${TARGET_LUFS}`,
    dest,
  ])
  g.size = statSync(dest).size
  g.lufs = Number(j.input_i)
}

const t0 = Date.now()
let done = 0
const queue = [...segs]
await Promise.all(
  Array.from({ length: Math.min(opt.jobs, segs.length) }, async () => {
    for (let g; (g = queue.shift()); ) {
      await cut(g)
      done++
      process.stdout.write(`\r자르는 중 ${done}/${segs.length}`)
    }
  }),
)
const sum = segs.reduce((a, g) => a + g.size, 0)
const list = [
  `${album}`,
  `원본: ${path.basename(input)} (${fmt(total)}) · ${segs.length}곡 · opus ${opt.kbps}kbps · ${TARGET_LUFS} LUFS · ${new Date().toLocaleString('sv-SE').slice(0, 16)}`,
  '',
  ...segs.map((g) => `${g.file}\t${fmt(g.start)}–${fmt(g.end)}\t${(g.size / 1024 / 1024).toFixed(1)}MB\t원래 ${g.lufs.toFixed(1)} LUFS`),
  '',
  '폰에 옮긴 뒤 앱 설정 → 소리 → 배경음악 → 곡 고르기 → 「+ 음악 파일 넣기」에서 .ogg 를 한꺼번에 골라요.',
].join('\n')
writeFileSync(path.join(outDir, '목록.txt'), list, 'utf8')
console.log(`\r✓ ${segs.length}곡 · ${(sum / 1024 / 1024).toFixed(1)}MB · ${((Date.now() - t0) / 1000).toFixed(0)}초`)
console.log(`  ${outDir}`)
