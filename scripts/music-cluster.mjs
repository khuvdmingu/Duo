#!/usr/bin/env node
/*
 * 자른 곡들을 소리 특징으로 묶기 (12/8): music-split.mjs 결과 폴더를 받아
 * 비슷한 곡끼리 묶고(k-means), 묶음마다 앱의 낮·밤을 정해 태그로 적는다
 *
 *   node scripts/music-cluster.mjs <폴더>            묶음만 보여 줌 (파일은 그대로)
 *   node scripts/music-cluster.mjs <폴더> --apply    태그를 고쳐 씀 (album = 「<묶음> · <이름>」, DUO_MOOD = day|night|both)
 *   --k <3~6>   묶음 수 (기본: 3~5 중 실루엣 점수가 가장 좋은 것)
 *
 * 재는 것 (곡 앞뒤 5초 페이드는 뺌, 22kHz 모노)
 *   빠르기(BPM)·리듬 뚜렷함(박 자기상관)·바쁨(스펙트럼 변화량)·밝기(스펙트럼 무게중심)
 *   장조/단조(크룸한슬 조성 윤곽과 크로마 상관)·출렁임(프레임 세기 표준편차)·저음 비중(250Hz 아래)
 * 낮·밤: 기분(장조+밝기)이 낮으면 밤, 기운(빠르기+바쁨+리듬)이 높고 기분이 괜찮으면 낮, 나머지는 낮·밤 다
 * 결과: <폴더>/분류.txt · 분류.json
 */
import { spawn } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const argv = process.argv.slice(2)
const dir = argv.find((a) => !a.startsWith('--') && argv[argv.indexOf(a) - 1] !== '--k')
const apply = argv.includes('--apply')
const kFixed = argv.includes('--k') ? Number(argv[argv.indexOf('--k') + 1]) : null
if (!dir || !existsSync(dir)) {
  console.error('쓰는 법: node scripts/music-cluster.mjs <music-split 결과 폴더> [--apply] [--k 4]')
  process.exit(1)
}
const FFMPEG = [process.env.FFMPEG, path.resolve(ROOT, '..', 'duo-assets', 'tts', 'node_modules', 'ffmpeg-static', 'ffmpeg.exe')].find((p) => p && existsSync(p)) ?? 'ffmpeg'

// ---------- 태그 (앱 src/lib/audioTags.ts 와 같은 방식) ----------
function readTags(file) {
  const b = readFileSync(file).subarray(0, 64 * 1024)
  const i = b.indexOf('OpusTags')
  if (i < 0) return {}
  let p = i + 8
  const u32 = () => {
    const n = b.readUInt32LE(p)
    p += 4
    return n
  }
  const vendor = u32() // p += u32() 는 p 를 먼저 읽어 어긋남
  p += vendor
  const n = u32()
  const t = {}
  for (let k = 0; k < n; k++) {
    const len = u32()
    const s = b.subarray(p, p + len).toString('utf8')
    p += len
    const eq = s.indexOf('=')
    if (eq > 0) t[s.slice(0, eq).toUpperCase()] = s.slice(eq + 1)
  }
  return t
}

// ---------- 소리 읽기 ----------
const SR = 22050
function decode(file) {
  return new Promise((resolve, reject) => {
    const p = spawn(FFMPEG, ['-hide_banner', '-nostdin', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { stdio: ['ignore', 'pipe', 'ignore'] })
    const parts = []
    p.stdout.on('data', (d) => parts.push(d))
    p.on('error', reject)
    p.on('close', (code) => {
      if (code !== 0) return reject(new Error(`ffmpeg ${code}: ${file}`))
      const buf = Buffer.concat(parts)
      resolve(new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.length / 4)))
    })
  })
}

// ---------- FFT ----------
const N = 2048
const HOP = 512
const hann = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N))
const rev = new Uint32Array(N)
for (let i = 0, bits = Math.log2(N); i < N; i++) {
  let r = 0
  for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b)
  rev[i] = r
}
function fftMag(frame, out) {
  const re = new Float64Array(N)
  const im = new Float64Array(N)
  for (let i = 0; i < N; i++) re[rev[i]] = frame[i] * hann[i]
  for (let size = 2; size <= N; size <<= 1) {
    const half = size >> 1
    const step = (-2 * Math.PI) / size
    for (let i = 0; i < N; i += size) {
      for (let j = 0; j < half; j++) {
        const c = Math.cos(step * j)
        const s = Math.sin(step * j)
        const a = i + j
        const b = a + half
        const tr = re[b] * c - im[b] * s
        const ti = re[b] * s + im[b] * c
        re[b] = re[a] - tr
        im[b] = im[a] - ti
        re[a] += tr
        im[a] += ti
      }
    }
  }
  for (let k = 0; k < N / 2; k++) out[k] = Math.hypot(re[k], im[k])
}

// 크룸한슬-케슬러 조성 윤곽
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]
const corr = (a, b) => {
  const ma = a.reduce((s, x) => s + x, 0) / a.length
  const mb = b.reduce((s, x) => s + x, 0) / b.length
  let n = 0
  let da = 0
  let db = 0
  for (let i = 0; i < a.length; i++) {
    n += (a[i] - ma) * (b[i] - mb)
    da += (a[i] - ma) ** 2
    db += (b[i] - mb) ** 2
  }
  return n / Math.sqrt(da * db || 1)
}
const NOTE = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']

async function features(file) {
  const x = await decode(file)
  const start = 5 * SR
  const end = x.length - 5 * SR
  const binHz = SR / N
  const pc = new Int8Array(N / 2).fill(-1)
  for (let k = 1; k < N / 2; k++) {
    const f = k * binHz
    if (f >= 55 && f <= 2000) pc[k] = (((Math.round(12 * Math.log2(f / 440)) + 69) % 12) + 12) % 12
  }
  const lowK = Math.round(250 / binHz)
  const mag = new Float64Array(N / 2)
  let prev = null
  const chroma = new Float64Array(12)
  const flux = []
  const loud = []
  let cSum = 0
  let cW = 0
  let lowSum = 0
  let allSum = 0
  for (let s = Math.max(0, start); s + N < end; s += HOP) {
    fftMag(x.subarray(s, s + N), mag)
    let e = 0
    for (let i = s; i < s + N; i++) e += x[i] * x[i]
    const db = 10 * Math.log10(e / N + 1e-12)
    const lg = new Float64Array(N / 2)
    let f = 0
    let m = 0
    let fm = 0
    let p2 = 0
    let low = 0
    for (let k = 1; k < N / 2; k++) {
      const v = mag[k]
      lg[k] = Math.log1p(100 * v)
      if (prev) f += Math.max(0, lg[k] - prev[k])
      m += v
      fm += v * k * binHz
      p2 += v * v
      if (k < lowK) low += v * v
      if (pc[k] >= 0) chroma[pc[k]] += v * v
    }
    prev = lg
    flux.push(f)
    if (db > -50) {
      loud.push(db)
      cSum += (fm / (m || 1)) * p2
      cW += p2
      lowSum += low
      allSum += p2
    }
  }
  // 빠르기: 변화량의 자기상관 (60~180 BPM, 120 근처를 조금 더 믿음)
  const fps = SR / HOP
  const mean = flux.reduce((a, b) => a + b, 0) / flux.length
  const env = flux.map((v) => v - mean)
  const ac = (lag) => {
    let s = 0
    for (let i = lag; i < env.length; i++) s += env[i] * env[i - lag]
    return s
  }
  const ac0 = ac(0) || 1
  let best = { bpm: 0, score: -Infinity, raw: 0 }
  for (let bpm = 60; bpm <= 180; bpm += 1) {
    const lag = (60 * fps) / bpm
    const lo = Math.floor(lag)
    const r = ac(lo) * (1 - (lag - lo)) + ac(lo + 1) * (lag - lo)
    const w = Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.9) ** 2)
    if (r * w > best.score) best = { bpm, score: r * w, raw: r / ac0 }
  }
  const ld = loud.length ? loud : [-60]
  const lm = ld.reduce((a, b) => a + b, 0) / ld.length
  const ch = [...chroma]
  let maj = { r: -2, k: 0 }
  let min = { r: -2, k: 0 }
  for (let k = 0; k < 12; k++) {
    const rot = ch.map((_, i) => ch[(i + k) % 12])
    const a = corr(rot, MAJOR)
    const b = corr(rot, MINOR)
    if (a > maj.r) maj = { r: a, k }
    if (b > min.r) min = { r: b, k }
  }
  return {
    tempo: best.bpm,
    pulse: best.raw,
    busy: mean,
    bright: cSum / (cW || 1),
    mode: maj.r - min.r,
    key: maj.r >= min.r ? `${NOTE[maj.k]} 장조` : `${NOTE[min.k]} 단조`,
    swing: Math.sqrt(ld.reduce((a, b) => a + (b - lm) ** 2, 0) / ld.length),
    low: lowSum / (allSum || 1),
  }
}

// ---------- 묶기 ----------
const FEATS = ['tempo', 'pulse', 'busy', 'bright', 'mode', 'swing', 'low']
const WORD = {
  tempo: ['빠른', '느린'],
  pulse: ['리듬이 뚜렷한', '흐르는'],
  busy: ['바쁜', '고요한'],
  bright: ['밝은 소리', '부드러운 소리'],
  mode: ['장조', '단조'],
  swing: ['출렁이는', '고른'],
  low: ['묵직한', '가벼운'],
}
let seed = 12345
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648)
const dist = (a, b) => a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0)

function kmeans(X, k) {
  let best = null
  for (let run = 0; run < 60; run++) {
    // k-means++ 시작점
    const C = [X[Math.floor(rnd() * X.length)]]
    while (C.length < k) {
      const d = X.map((x) => Math.min(...C.map((c) => dist(x, c))))
      let t = rnd() * d.reduce((a, b) => a + b, 0)
      let i = 0
      while ((t -= d[i]) > 0 && i < X.length - 1) i++
      C.push(X[i])
    }
    let lab = new Array(X.length).fill(0)
    for (let it = 0; it < 100; it++) {
      const nl = X.map((x) => C.reduce((bi, c, j) => (dist(x, c) < dist(x, C[bi]) ? j : bi), 0))
      const same = nl.every((v, i) => v === lab[i])
      lab = nl
      for (let j = 0; j < k; j++) {
        const m = X.filter((_, i) => lab[i] === j)
        if (m.length) C[j] = m[0].map((_, f) => m.reduce((s, x) => s + x[f], 0) / m.length)
      }
      if (same && it) break
    }
    const sse = X.reduce((s, x, i) => s + dist(x, C[lab[i]]), 0)
    if (new Set(lab).size === k && (!best || sse < best.sse)) best = { lab, C, sse }
  }
  return best
}
function silhouette(X, lab) {
  const k = Math.max(...lab) + 1
  let s = 0
  X.forEach((x, i) => {
    const avg = (j) => {
      const m = X.filter((_, t) => lab[t] === j && t !== i)
      return m.length ? m.reduce((a, y) => a + Math.sqrt(dist(x, y)), 0) / m.length : 0
    }
    const a = avg(lab[i])
    let b = Infinity
    for (let j = 0; j < k; j++) if (j !== lab[i]) b = Math.min(b, avg(j))
    s += (b - a) / Math.max(a, b || 1)
  })
  return s / X.length
}

// ---------- 실행 ----------
const files = readdirSync(dir)
  .filter((f) => f.endsWith('.ogg'))
  .sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }))
if (files.length < 6) {
  console.error('곡이 6개보다 적으면 묶을 게 없어요')
  process.exit(1)
}
const songs = []
let done = 0
const queue = [...files]
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let f; (f = queue.shift()); ) {
      const full = path.join(dir, f)
      const tags = readTags(full)
      songs.push({ file: f, title: tags.TITLE ?? f.replace(/\.ogg$/, ''), album: tags.ALBUM, track: Number(String(tags.TRACKNUMBER ?? '').split('/')[0]) || undefined, tags, f: await features(full) })
      process.stdout.write(`\r재는 중 ${++done}/${files.length}`)
    }
  }),
)
songs.sort((a, b) => a.file.localeCompare(b.file, 'ko', { numeric: true }))
process.stdout.write('\n')

// 표준화
const mu = {}
const sd = {}
for (const k of FEATS) {
  const v = songs.map((s) => s.f[k])
  mu[k] = v.reduce((a, b) => a + b, 0) / v.length
  sd[k] = Math.sqrt(v.reduce((a, b) => a + (b - mu[k]) ** 2, 0) / v.length) || 1
}
for (const s of songs) {
  s.z = Object.fromEntries(FEATS.map((k) => [k, (s.f[k] - mu[k]) / sd[k]]))
  s.energy = (s.z.tempo + s.z.busy + s.z.pulse) / 3
  s.mood = (s.z.mode * 2 + s.z.bright) / 3
}
const X = songs.map((s) => FEATS.map((k) => s.z[k]))
let pick = null
for (const k of kFixed ? [kFixed] : [3, 4, 5]) {
  const r = kmeans(X, k)
  if (!r) continue
  const sil = silhouette(X, r.lab)
  console.log(`  k=${k} 실루엣 ${sil.toFixed(3)}`)
  if (!pick || sil > pick.sil) pick = { k, sil, ...r }
}

const albumBase = (songs[0].album ?? path.basename(dir)).split(' · ')[0]
const groups = Array.from({ length: pick.k }, (_, j) => {
  const m = songs.filter((_, i) => pick.lab[i] === j)
  const z = Object.fromEntries(FEATS.map((k) => [k, m.reduce((a, s) => a + s.z[k], 0) / m.length]))
  const top = [...FEATS].sort((a, b) => Math.abs(z[b]) - Math.abs(z[a])).slice(0, 2)
  const name = top.map((k) => WORD[k][z[k] >= 0 ? 0 : 1]).join('·')
  const energy = (z.tempo + z.busy + z.pulse) / 3
  const mood = (z.mode * 2 + z.bright) / 3
  const app = mood < -0.25 ? 'night' : energy > 0.2 ? 'day' : 'both'
  return { j, name, app, energy, mood, z, songs: m }
}).sort((a, b) => b.mood - a.mood)
// 이름이 겹치면 뒤에 번호
const seen = {}
for (const g of groups) {
  seen[g.name] = (seen[g.name] ?? 0) + 1
  if (seen[g.name] > 1) g.name += ` ${seen[g.name]}`
}

const APP = { day: '낮', night: '밤', both: '낮·밤' }
const lines = [`${albumBase} — ${songs.length}곡을 ${pick.k}묶음으로 (실루엣 ${pick.sil.toFixed(2)})`, '']
for (const g of groups) {
  lines.push(`■ ${g.name}  → 앱 ${APP[g.app]}  (${g.songs.length}곡 · 기운 ${g.energy.toFixed(2)} · 기분 ${g.mood.toFixed(2)})`)
  for (const s of g.songs) lines.push(`   ${String(s.track ?? '').padStart(2)}  ${s.title}  — ${Math.round(s.f.tempo)}BPM · ${s.f.key} · 밝기 ${Math.round(s.f.bright)}Hz`)
  lines.push('')
}
console.log('\n' + lines.join('\n'))
writeFileSync(path.join(dir, '분류.txt'), lines.join('\n'), 'utf8')
writeFileSync(
  path.join(dir, '분류.json'),
  JSON.stringify({ k: pick.k, silhouette: pick.sil, groups: groups.map((g) => ({ name: g.name, app: g.app, energy: g.energy, mood: g.mood, z: g.z, songs: g.songs.map((s) => ({ file: s.file, title: s.title, f: s.f })) })) }, null, 1),
  'utf8',
)

if (!apply) {
  console.log('파일은 그대로예요. 태그를 고쳐 쓰려면 --apply')
  process.exit(0)
}

// ---------- 태그 고쳐 쓰기 (소리는 그대로 복사) ----------
const run = (args) =>
  new Promise((resolve, reject) => {
    const p = spawn(FFMPEG, ['-hide_banner', '-nostdin', '-loglevel', 'error', ...args], { stdio: ['ignore', 'ignore', 'pipe'] })
    let err = ''
    p.stderr.on('data', (d) => (err += d))
    p.on('close', (c) => (c === 0 ? resolve() : reject(new Error(err))))
  })
let n = 0
for (const g of groups) {
  for (const s of g.songs) {
    const src = path.join(dir, s.file)
    const tmp = src.replace(/\.ogg$/, '.tmp.ogg')
    const meta = { ...Object.fromEntries(Object.entries(s.tags).filter(([k]) => !['ENCODER', 'ALBUM', 'DUO_MOOD'].includes(k))), ALBUM: `${albumBase} · ${g.name}`, DUO_MOOD: g.app }
    await run(['-y', '-i', src, '-map_metadata', '-1', '-c', 'copy', ...Object.entries(meta).flatMap(([k, v]) => ['-metadata', `${k === 'TITLE' ? 'title' : k === 'ALBUM' ? 'album' : k === 'TRACKNUMBER' ? 'track' : k}=${v}`]), tmp])
    renameSync(tmp, src)
    process.stdout.write(`\r태그 쓰는 중 ${++n}/${songs.length}`)
  }
}
console.log(`\n✓ 묶음 이름·낮밤을 태그에 적었어요: ${dir}`)
