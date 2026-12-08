import Dexie, { type Table } from 'dexie'
import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { getKV, setKV } from '@/db/db'
import { bgmSetUserTracks, type UserTrack } from '@/lib/bgm'

/*
 * 내 음악 (12/8): 폰에 있는 음악 파일을 골라 배경음악·듣기 모드에 같이 튼다.
 * - 파일은 이 기기 안에만 둔다 (저장소·APK 에 넣지 않는다 — 공개 배포가 되므로)
 *   안드로이드: 앱 데이터 폴더 music/<id>.<확장자> (듣기 서비스가 경로로 바로 연다)
 *   웹: 따로 둔 IndexedDB 'duo-music' (백업 파일에 음악 덩어리가 섞이지 않게)
 * - 목록(이름·낮밤·크기 맞춤)은 KV 'myMusic'. 백업에서 되살렸는데 파일이 없으면 목록에서 뺀다
 * - 넣을 때 소리 크기를 재서 기본 곡(-16 LUFS)과 비슷하게 맞춘다 (gain, 키우지는 않고 줄이기만)
 */
export type MyMusic = { id: string; name: string; mood: 'both' | 'day' | 'night'; ext: string; size: number; gain: number; at: number }

const native = () => Capacitor.getPlatform() === 'android'
const DIR = 'music'

class MusicDB extends Dexie {
  files!: Table<{ id: string; blob: Blob }, string>
  constructor() {
    super('duo-music')
    this.version(1).stores({ files: 'id' })
  }
}
let webDb: MusicDB | null = null
const files = () => (webDb ??= new MusicDB()).files

let list: MyMusic[] = []
const urls = new Map<string, string>()
const paths = new Map<string, string>()
let ready: Promise<void> | null = null

export function listMyMusic(): MyMusic[] {
  return list
}

/** 듣기 서비스가 열 파일 경로 (안드로이드) */
export function myMusicPath(id: string): string | undefined {
  return paths.get(id)
}

async function resolve(m: MyMusic): Promise<boolean> {
  try {
    if (native()) {
      const { uri } = await Filesystem.getUri({ path: `${DIR}/${m.id}.${m.ext}`, directory: Directory.Data })
      await Filesystem.stat({ path: `${DIR}/${m.id}.${m.ext}`, directory: Directory.Data })
      paths.set(m.id, decodeURIComponent(uri.replace(/^file:\/\//, '')))
      urls.set(m.id, Capacitor.convertFileSrc(uri))
      return true
    }
    if (urls.has(m.id)) return true
    const row = await files().get(m.id)
    if (!row) return false
    urls.set(m.id, URL.createObjectURL(row.blob))
    return true
  } catch {
    return false
  }
}

function publish() {
  const tracks: UserTrack[] = list.filter((m) => urls.has(m.id)).map((m) => ({ id: m.id, title: m.name, mood: m.mood, url: urls.get(m.id)!, gain: m.gain }))
  bgmSetUserTracks(tracks)
}

/** 앱 시작 때 한 번 (파일이 없어진 곡은 목록에서 뺀다) */
export function loadMyMusic(): Promise<void> {
  ready ??= (async () => {
    const saved = await getKV<MyMusic[]>('myMusic', [])
    const ok: MyMusic[] = []
    for (const m of saved) if (await resolve(m)) ok.push(m)
    list = ok
    if (ok.length !== saved.length) await setKV('myMusic', ok)
    publish()
  })()
  return ready
}

export async function myMusicReady() {
  await (ready ?? loadMyMusic())
}

/** 소리 크기 재기: 평균 세기(RMS)를 기본 곡과 견줘 줄일 만큼 (실패하면 그대로) */
async function measureGain(buf: ArrayBuffer): Promise<number> {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    const audio = await ctx.decodeAudioData(buf.slice(0))
    void ctx.close()
    let sum = 0
    let n = 0
    for (let ch = 0; ch < audio.numberOfChannels; ch++) {
      const d = audio.getChannelData(ch)
      // 다 더하면 느리니 4칸마다
      for (let i = 0; i < d.length; i += 4) {
        sum += d[i] * d[i]
        n++
      }
    }
    if (!n) return 1
    const db = 10 * Math.log10(sum / n + 1e-12)
    // 기본 곡(-16 LUFS)의 평균 세기가 약 -17.5 dBFS (12/8 미리보기에서 123·124·303 을 잼)
    const gain = Math.pow(10, (MY_TARGET_DB - db) / 20)
    return Math.max(0.15, Math.min(1, gain))
  } catch {
    return 1
  }
}
export const MY_TARGET_DB = -17.5

const extOf = (f: File) => {
  const m = /\.([a-z0-9]{2,4})$/i.exec(f.name)
  if (m) return m[1].toLowerCase()
  if (f.type.includes('mpeg')) return 'mp3'
  if (f.type.includes('ogg')) return 'ogg'
  if (f.type.includes('mp4') || f.type.includes('aac')) return 'm4a'
  return 'mp3'
}

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

/** 고른 파일들을 넣는다. 돌려주는 값: 넣은 수, 못 넣은 이름 */
export async function addMyMusic(picked: File[], onStep?: (i: number, n: number) => void): Promise<{ added: number; failed: string[] }> {
  await myMusicReady()
  const failed: string[] = []
  let added = 0
  for (let i = 0; i < picked.length; i++) {
    const f = picked[i]
    onStep?.(i + 1, picked.length)
    try {
      if (f.size > 40 * 1024 * 1024) throw new Error('too big')
      const buf = await f.arrayBuffer()
      const gain = await measureGain(buf)
      const id = `my-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`
      const ext = extOf(f)
      if (native()) await Filesystem.writeFile({ path: `${DIR}/${id}.${ext}`, data: toBase64(buf), directory: Directory.Data, recursive: true })
      else await files().put({ id, blob: new Blob([buf], { type: f.type || 'audio/mpeg' }) })
      const m: MyMusic = { id, name: f.name.replace(/\.[^.]+$/, ''), mood: 'both', ext, size: f.size, gain, at: Date.now() }
      if (!(await resolve(m))) throw new Error('resolve')
      list = [...list, m]
      added++
    } catch {
      failed.push(f.name)
    }
  }
  await setKV('myMusic', list)
  publish()
  return { added, failed }
}

export async function removeMyMusic(id: string) {
  const m = list.find((x) => x.id === id)
  if (!m) return
  list = list.filter((x) => x.id !== id)
  await setKV('myMusic', list)
  try {
    if (native()) await Filesystem.deleteFile({ path: `${DIR}/${m.id}.${m.ext}`, directory: Directory.Data })
    else {
      await files().delete(id)
      const u = urls.get(id)
      if (u) URL.revokeObjectURL(u)
    }
  } catch {
    // 이미 없음
  }
  urls.delete(id)
  paths.delete(id)
  publish()
}

export async function setMyMusicMood(id: string, mood: MyMusic['mood']) {
  list = list.map((m) => (m.id === id ? { ...m, mood } : m))
  await setKV('myMusic', list)
  publish()
}
