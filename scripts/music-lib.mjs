/*
 * music-*.mjs 가 같이 쓰는 것 (12/8): ffmpeg 찾기, ogg 태그 읽기, 소리는 그대로 두고 태그만 다시 쓰기
 * 태그 이름은 대문자로 읽는다 (TITLE·ALBUM·TRACKNUMBER·DUO_LUFS·DUO_MOOD·DUO_PLACE)
 */
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, renameSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const FFMPEG =
  [process.env.FFMPEG, path.resolve(ROOT, '..', 'duo-assets', 'tts', 'node_modules', 'ffmpeg-static', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg')].find(
    (p) => p && existsSync(p),
  ) ?? 'ffmpeg'

/** ogg(OpusTags) 주석 → { 대문자 이름: 값 } (앱 src/lib/audioTags.ts 와 같은 방식) */
export function readTags(file) {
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

export function ffmpeg(args) {
  return new Promise((resolve, reject) => {
    const p = spawn(FFMPEG, ['-hide_banner', '-nostdin', '-loglevel', 'error', ...args], { stdio: ['ignore', 'ignore', 'pipe'] })
    let err = ''
    p.stderr.on('data', (d) => (err += d))
    p.on('error', reject)
    p.on('close', (c) => (c === 0 ? resolve() : reject(new Error(err))))
  })
}

/** 소리는 복사만 하고 태그를 고친다: patch 의 값이 null 이면 그 태그를 뺀다 */
export async function rewriteTags(file, patch) {
  const cur = readTags(file)
  delete cur.ENCODER
  const next = { ...cur }
  for (const [k, v] of Object.entries(patch)) {
    if (v == null) delete next[k.toUpperCase()]
    else next[k.toUpperCase()] = String(v)
  }
  // ffmpeg 이 ogg 에 바로 쓰는 이름(title·album·track)은 소문자로, 나머지는 그대로
  const name = (k) => ({ TITLE: 'title', ALBUM: 'album', TRACKNUMBER: 'track' })[k] ?? k
  const tmp = file.replace(/\.ogg$/, '.tmp.ogg')
  await ffmpeg(['-y', '-i', file, '-map_metadata', '-1', '-c', 'copy', ...Object.entries(next).flatMap(([k, v]) => ['-metadata', `${name(k)}=${v}`]), tmp])
  renameSync(tmp, file)
}
