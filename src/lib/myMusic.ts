import Dexie, { type Table } from 'dexie'
import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { getKV, setKV } from '@/db/db'
import { bgmSetUserTracks, type UserTrack } from '@/lib/bgm'
import { readAudioTags } from '@/lib/audioTags'
import { isZip, listZip } from '@/lib/unzip'

/*
 * 내 음악 (12/8): 폰에 있는 음악 파일을 골라 배경음악·듣기 모드에 같이 튼다.
 * - 파일은 이 기기 안에만 둔다 (저장소·APK 에 넣지 않는다 — 공개 배포가 되므로)
 *   안드로이드: 앱 데이터 폴더 music/<id>.<확장자> (듣기 서비스가 경로로 바로 연다)
 *   웹: 따로 둔 IndexedDB 'duo-music' (백업 파일에 음악 덩어리가 섞이지 않게)
 * - 목록(이름·낮밤·크기 맞춤)은 KV 'myMusic'. 백업에서 되살렸는데 파일이 없으면 목록에서 뺀다
 * - 넣을 때 소리 크기를 재서 기본 곡(-16 LUFS)과 비슷하게 맞춘다 (gain, 키우지는 않고 줄이기만)
 * - 12/8: 큰 모음 파일은 PC 에서 scripts/music-split.mjs 로 곡마다 잘라 넣는다.
 *   자른 곡의 태그(제목·묶음·곡 번호·DUO_LUFS)를 읽어 묶음(album)으로 보여 주고, 이미 맞춘 곡은 크기 재기를 건너뛴다
 *   같은 곡(같은 묶음·이름·크기)을 다시 넣으면 건너뛴다
 */
export type MyMusic = {
  id: string
  name: string
  mood: 'both' | 'day' | 'night'
  ext: string
  size: number
  gain: number
  at: number
  /** 묶음 이름 (태그 album) */
  album?: string
  /** 묶음 안 차례 */
  track?: number
  /** 장소(맵) — 태그 DUO_PLACE. 내 음악 [맵별] 보기에서 이걸로 묶는다 */
  place?: string
}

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
  // D10: 풀기(decode)가 실패해도 AudioContext 를 꼭 닫는다 (열린 채 쌓이면 다음 곡부터 new 가 던진다)
  let ctx: AudioContext | null = null
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    ctx = new Ctx()
    const audio = await ctx.decodeAudioData(buf.slice(0))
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
  } finally {
    if (ctx) void ctx.close().catch(() => {})
  }
}
export const MY_TARGET_DB = -17.5

const extOf = (f: Pick<File, 'name' | 'type'>) => {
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

/** 맞춘 소리 크기(LUFS)를 아는 곡: 기본 곡과 같은 크기가 되게 (줄이기만) */
const gainFromLufs = (lufs: number) => Math.max(0.15, Math.min(1, Math.pow(10, (-16 - lufs) / 20)))

/** 고른 파일들을 넣는다. 돌려주는 값: 넣은 수, 못 넣은 이름, 이미 있어 건너뛴 수 */
const AUDIO_EXT: Record<string, string> = { ogg: 'audio/ogg', opus: 'audio/ogg', mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', flac: 'audio/flac' }

/** 넣을 곡 하나. 내용은 넣을 차례에 읽는다 (12/28 Duet D1: 묶음의 곡을 모두 풀어 쥐고 있어서 메모리를 두 배로 썼다) */
interface Song {
  name: string
  type: string
  size: number
  /** 못 넣었을 때 알릴 이름 */
  label: string
  read: () => Promise<ArrayBuffer>
}

/** 고른 파일 중 zip 은 안의 음악 파일로 바꾼다 (12/9: 받은 압축 파일을 풀지 않고 그대로 넣기). 묶음당 300MB 까지 */
export async function expandZips(picked: File[], failed: string[]): Promise<Song[]> {
  const out: Song[] = []
  for (const f of picked) {
    if (!isZip(f)) {
      out.push({ name: f.name, type: f.type, size: f.size, label: f.name, read: () => f.arrayBuffer() })
      continue
    }
    try {
      if (f.size > 300 * 1024 * 1024) throw new Error('too big')
      const entries = await listZip(f)
      let n = 0
      for (const e of entries) {
        const ext = /\.([a-z0-9]{2,4})$/i.exec(e.name)?.[1]?.toLowerCase() ?? ''
        if (!AUDIO_EXT[ext]) continue
        out.push({ name: e.name, type: AUDIO_EXT[ext], size: e.size, label: `${f.name} 안의 ${e.name}`, read: async () => (await e.read()).buffer as ArrayBuffer })
        n++
      }
      if (!n) failed.push(`${f.name}(음악 파일 없음)`)
    } catch (e) {
      failed.push(e instanceof Error && e.message === 'too big' ? `${f.name}(300MB 넘음)` : `${f.name}(못 푼 압축 파일)`)
    }
  }
  return out
}

export async function addMyMusic(picked: File[], onStep?: (i: number, n: number) => void): Promise<{ added: number; failed: string[]; dup: number }> {
  await myMusicReady()
  const failed: string[] = []
  let added = 0
  let dup = 0
  const songs = await expandZips(picked, failed)
  // 묶음 곡은 곡 번호대로 넣는다 (파일 고르는 창이 차례를 섞어 줘도)
  const sorted = songs.sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }))
  for (let i = 0; i < sorted.length; i++) {
    const f = sorted[i]
    onStep?.(i + 1, sorted.length)
    try {
      if (f.size > 40 * 1024 * 1024) throw new Error('too big')
      const buf = await f.read()
      const tags = readAudioTags(buf)
      const name = tags.title ?? f.name.replace(/\.[^.]+$/, '')
      if (list.some((m) => m.size === f.size && m.name === name && m.album === tags.album)) {
        dup++
        continue
      }
      const gain = tags.lufs !== undefined ? gainFromLufs(tags.lufs) : await measureGain(buf)
      const id = `my-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`
      const ext = extOf(f)
      if (native()) await Filesystem.writeFile({ path: `${DIR}/${id}.${ext}`, data: toBase64(buf), directory: Directory.Data, recursive: true })
      else await files().put({ id, blob: new Blob([buf], { type: f.type || 'audio/mpeg' }) })
      const m: MyMusic = { id, name, mood: 'both', ext, size: f.size, gain, at: Date.now(), ...(tags.album ? { album: tags.album, track: tags.track } : {}), ...(tags.place ? { place: tags.place } : {}) }
      // 같은 묶음을 이미 낮/밤으로 정해 뒀으면 그대로 따르고, 아니면 태그(music-cluster.mjs 가 정한 낮밤)를 따른다
      const sib = tags.album ? list.find((x) => x.album === tags.album) : undefined
      m.mood = sib?.mood ?? tags.mood ?? 'both'
      if (!(await resolve(m))) throw new Error('resolve')
      list = [...list, m]
      await setKV('myMusic', list) // 곡마다 적는다 (12/28: 넣는 도중에 앱이 꺼지면 파일만 남고 목록에서 모두 사라졌다)
      added++
    } catch (e) {
      failed.push(e instanceof Error && e.message === 'too big' ? `${f.label}(40MB 넘음)` : f.label)
    }
  }
  await setKV('myMusic', list)
  publish()
  return { added, failed, dup }
}

/** 지우기 (한 곡이나 묶음 전체) */
export async function removeMyMusic(id: string | string[]) {
  const ids = new Set(Array.isArray(id) ? id : [id])
  const gone = list.filter((x) => ids.has(x.id))
  if (!gone.length) return
  list = list.filter((x) => !ids.has(x.id))
  await setKV('myMusic', list)
  for (const m of gone) {
    try {
      if (native()) await Filesystem.deleteFile({ path: `${DIR}/${m.id}.${m.ext}`, directory: Directory.Data })
      else {
        await files().delete(m.id)
        const u = urls.get(m.id)
        if (u) URL.revokeObjectURL(u)
      }
    } catch {
      // 이미 없음
    }
    urls.delete(m.id)
    paths.delete(m.id)
  }
  publish()
}

/** 낮·밤 정하기 (한 곡이나 묶음 전체) */
export async function setMyMusicMood(id: string | string[], mood: MyMusic['mood']) {
  const ids = new Set(Array.isArray(id) ? id : [id])
  list = list.map((m) => (ids.has(m.id) ? { ...m, mood } : m))
  await setKV('myMusic', list)
  publish()
}

/**
 * 묶음별로 나누기: 묶음은 곡 번호 차례, 묶음 없는 곡은 따로 (넣은 차례)
 * view 'place' 면 장소가 있는 곡은 장소(맵)로 묶고 첫 곡 번호 차례로 (장소 없는 곡은 원래 묶음대로)
 */
export function myMusicGroups(
  ms: MyMusic[] = list,
  view: 'album' | 'place' = 'album',
): { albums: { name: string; kind: 'album' | 'place'; tracks: MyMusic[] }[]; singles: MyMusic[] } {
  const by = new Map<string, { name: string; kind: 'album' | 'place'; tracks: MyMusic[] }>()
  const singles: MyMusic[] = []
  for (const m of ms) {
    const place = view === 'place' ? m.place : undefined
    const key = place ? `p:${place}` : m.album ? `a:${m.album}` : null
    if (!key) {
      singles.push(m)
      continue
    }
    const g = by.get(key) ?? { name: place ?? m.album!, kind: place ? ('place' as const) : ('album' as const), tracks: [] }
    g.tracks.push(m)
    by.set(key, g)
  }
  const byTrack = (a: MyMusic, b: MyMusic) => (a.track ?? 1e9) - (b.track ?? 1e9) || a.at - b.at
  const albums = [...by.values()].map((g) => ({ ...g, tracks: g.tracks.sort(byTrack) }))
  // 장소 묶음은 모음 안 차례(첫 곡 번호)대로, 앞에
  const first = (g: { tracks: MyMusic[] }) => g.tracks[0]?.track ?? 1e9
  albums.sort((a, b) => (a.kind === b.kind ? (a.kind === 'place' ? first(a) - first(b) : 0) : a.kind === 'place' ? -1 : 1))
  return { albums, singles }
}
