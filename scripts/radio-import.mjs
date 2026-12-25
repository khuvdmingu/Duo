// 라디오 회차 가져오기 (12/13): PC 에서 만든 회차 정보·썸네일·스크립트를 앱(public/radio/)에 넣고,
// 음성은 opus 48kbps 로 줄여 올릴 폴더(radio-pack/)에 모은다. 음성은 저장소·APK 에 넣지 않는다.
//
//   node scripts/radio-import.mjs [app-data 폴더] [radio-pack 폴더]
//   기본: ../duo-assets/podcast-test/app-data  ../duo-assets/podcast-test/radio-pack
//
// app-data/episodes.json 의 audio(m4a)를 radio-pack/<id>.ogg 로 줄이고(이미 있으면 건너뜀) 크기를 적는다.
// 썸네일은 webp 만, 스크립트는 json 만 복사한다. 스크립트가 아직 없는 회차는 script 를 빼고 넣는다(앱은 「준비 중」).
// 그다음 radio-pack 의 .ogg 를 GitHub Releases 의 radio 태그에 올린다 (docs/handoff/radio.md 참고):
//   gh release upload radio ../duo-assets/podcast-test/radio-pack/*.ogg --clobber
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fillIndex } from './radio-index-fill.mjs'

const SRC = path.resolve(process.argv[2] ?? '../duo-assets/podcast-test/app-data')
const PACK = path.resolve(process.argv[3] ?? path.join(SRC, '..', 'radio-pack'))
const OUT = path.resolve('public/radio')
const FF = path.resolve('../duo-assets/tts/node_modules/ffmpeg-static/ffmpeg.exe')

const raw = JSON.parse(fs.readFileSync(path.join(SRC, 'episodes.json'), 'utf8'))
fs.mkdirSync(path.join(OUT, 'thumbs'), { recursive: true })
fs.mkdirSync(path.join(OUT, 'scripts'), { recursive: true })
fs.mkdirSync(PACK, { recursive: true })

const base = (p) => (p ? p.split('/').pop() : undefined)
const episodes = []
for (const e of raw.episodes) {
  const ogg = path.join(PACK, `${e.id}.ogg`)
  const src = path.join(SRC, e.audio)
  if (!fs.existsSync(ogg)) {
    if (!fs.existsSync(src)) {
      console.warn(`음성 없음, 건너뜀: ${e.id} (${src})`)
      continue
    }
    console.log(`줄이는 중: ${e.id}`)
    execFileSync(FF, ['-hide_banner', '-loglevel', 'error', '-y', '-i', src, '-ac', '1', '-c:a', 'libopus', '-b:a', '48k', '-vbr', 'on', ogg])
  }
  const out = {
    id: e.id,
    category: e.category,
    lang: e.lang === 'en' ? 'en' : 'ko',
    title: e.title,
    summary: e.summary ?? '',
    durationSec: Math.round(e.durationSec),
    audio: `${e.id}.ogg`,
    bytes: fs.statSync(ogg).size,
    words: e.words ?? [],
    // 소스에 넣은 단어 (스크립트에 한글 표기로만 나온 짝 단어도 포함 — 「이 회차 단어」 칩)
    ...(e.plannedWords?.length && e.plannedWords.join() !== (e.words ?? []).join() ? { plannedWords: e.plannedWords } : {}),
    priority: e.priority ?? 99,
    createdAt: e.createdAt ?? new Date().toISOString().slice(0, 10),
  }
  const thumb = base(e.thumb)
  if (thumb && fs.existsSync(path.join(SRC, 'thumbs', thumb))) {
    fs.copyFileSync(path.join(SRC, 'thumbs', thumb), path.join(OUT, 'thumbs', thumb))
    out.thumb = thumb
  }
  const script = base(e.script)
  if (script && fs.existsSync(path.join(SRC, 'scripts', script))) {
    // 앱이 쓰는 것만 (start · end · text), 소수 둘째 자리까지
    const j = JSON.parse(fs.readFileSync(path.join(SRC, 'scripts', script), 'utf8'))
    // 한국어 진행 회차에서 영어로 다시 받아쓴 줄은 lang: 'en' 을 남긴다 (ko_text 는 한글 표기라 뺌)
    const segments = (j.segments ?? []).map((s) => ({ start: Math.round(s.start * 100) / 100, end: Math.round(s.end * 100) / 100, text: String(s.text).trim(), ...(s.lang === 'en' ? { lang: 'en' } : {}) }))
    // 회차 노트 (12/13): 목차(장 시작·제목) · 핵심 요약 5줄 · 인덱스(단어와 나오는 시각) — 있으면 같이
    const r2 = (x) => Math.round(x * 100) / 100
    const chapters = (j.chapters ?? []).map((c) => ({ start: r2(c.start), title: String(c.title).trim() }))
    const keyPoints = (j.keyPoints ?? []).map((k) => String(k).trim()).filter(Boolean)
    // 만드는 쪽 인덱스는 원형이 나온 줄만 잡으므로, 변화형(convicted, embodies)으로만 나온 자리를 여기서 채운다
    const index = fillIndex((j.index ?? []).map((x) => ({ term: x.term, ...(x.ko ? { ko: x.ko } : {}), times: (x.times ?? []).map(r2) })), segments)
    fs.writeFileSync(path.join(OUT, 'scripts', script), JSON.stringify({ segments, ...(chapters.length ? { chapters } : {}), ...(keyPoints.length ? { keyPoints } : {}), ...(index.length ? { index } : {}) }))
    out.script = script
  }
  episodes.push(out)
}

const categories = (raw.categories ?? []).map((c) => ({ key: c.key ?? c.id, label: c.label, icon: c.icon ?? c.emoji }))
fs.writeFileSync(path.join(OUT, 'episodes.json'), JSON.stringify({ version: 1, updatedAt: raw.updatedAt, categories, episodes }, null, 1) + '\n')
const mb = (n) => (n / 1024 / 1024).toFixed(1)
console.log(`회차 ${episodes.length}편 → public/radio/episodes.json`)
for (const e of episodes) console.log(`  ${e.id}  ${mb(e.bytes)}MB  썸네일 ${e.thumb ? 'O' : '-'}  스크립트 ${e.script ? 'O' : '-'}`)
console.log(`올릴 음성: ${PACK}`)
