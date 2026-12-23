import Dexie, { type Table } from 'dexie'
import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import type { SceneId } from './memeScenes'
import { getKV, setKV } from '@/db/db'
import type { HypeEv } from './hype'

/*
 * 도파민 모드 「밈 짤」(12/13): 맞힘·틀림·큰 순간·한 판 끝에 밈 짤이 효과음과 함께 툭 나온다. 주접 채팅과 같은 순간을 듣는다(onHypeEvent).
 *
 * 짤은 두 가지:
 * - 기본 짤: 직접 만든 것 — 클라드 몸짓 + 밈 편집 연출(충격 줌인·선글라스·박수·비·로켓·디스코) + 합성 효과음(sfx.meme).
 * - 내 짤: 사용자가 폰에 저장해 둔 그림·GIF·짧은 영상·소리를 골라 넣은 것. 남의 저작물이 될 수 있어서
 *   **이 기기에만 둔다** (저장소·APK·백업 파일에 넣지 않는다 — 내 음악과 같은 방식, src/lib/myMusic.ts).
 *   안드로이드: 앱 데이터 폴더 memes/<파일>, 웹: 따로 둔 IndexedDB 'duo-memes'. 목록은 KV 'myMemes'.
 */
export type MemeTag = 'good' | 'bad' | 'big' | 'end'
export const MEME_TAGS: { key: MemeTag; label: string }[] = [
  { key: 'good', label: '맞힘' },
  { key: 'bad', label: '틀림' },
  { key: 'big', label: '큰 순간' },
  { key: 'end', label: '한 판 끝' },
]

export type MemeKind = 'image' | 'video' | 'audio'
export interface MyMeme {
  id: string
  name: string
  kind: MemeKind
  ext: string
  mime: string
  size: number
  tags: MemeTag[]
  at: number
  /** 그림에 붙인 소리 */
  sound?: { ext: string; mime: string; size: number }
}

export type SoundKey = 'dun' | 'drop' | 'clap' | 'trombone' | 'whistle' | 'disco' | 'charge' | 'goal' | 'fanfare' | 'slip'
export interface DefaultMeme {
  /** 짤 이름이자 무대 장면 (memeScenes.ts) */
  id: SceneId
  emoji: string
  /** 설정의 「기본 짤 보기」에 쓰는 이름 */
  name: string
  tags: MemeTag[]
  sound: SoundKey
  /** 순간마다 자막 (네모반듯체로 쓰니 한글·숫자·!?… 만) */
  captions: Partial<Record<MemeTag, string[]>>
}

/** 기본 짤 열 가지 (직접 만든 장면, 12/22 에 여섯에서 늘림) */
export const DEFAULT_MEMES: DefaultMeme[] = [
  { id: 'shock', emoji: '😱', name: '충격', tags: ['good', 'bad', 'big'], sound: 'dun', captions: { good: ['이걸 맞힌다고?', '두둥…!'], bad: ['충격', '이게 아니라고?'], big: ['실화냐…'] } },
  { id: 'cool', emoji: '😎', name: '인정', tags: ['good', 'big'], sound: 'drop', captions: { good: ['인정합니다', '계획대로'], big: ['이 구역 단어왕', '여유 그 자체'] } },
  { id: 'clap', emoji: '👏', name: '기립 박수', tags: ['good', 'big', 'end'], sound: 'clap', captions: { good: ['기립 박수', '브라보!'], big: ['박수 멈춰!', '전원 기립'], end: ['오늘 방송 끝! 박수', '수고했어요!'] } },
  { id: 'sad', emoji: '🌧️', name: '비 온 뒤', tags: ['bad'], sound: 'trombone', captions: { bad: ['괜찮아… 오히려 좋아', '다음엔 맞힌다', '비 온 뒤 굳는다'] } },
  { id: 'space', emoji: '🚀', name: '대기권 돌파', tags: ['big'], sound: 'whistle', captions: { big: ['어휘력 대기권 돌파', '우주로 간다!'] } },
  { id: 'party', emoji: '🪩', name: '디스코', tags: ['good', 'big', 'end'], sound: 'disco', captions: { good: ['흥 폭발', '파티 타임'], big: ['오늘 축제다!'], end: ['뒤풀이 가자!'] } },
  { id: 'power', emoji: '⚡', name: '각성', tags: ['good', 'big'], sound: 'charge', captions: { good: ['각성 완료', '봉인 해제'], big: ['진짜 실력 나온다', '한계 돌파!'] } },
  { id: 'goal', emoji: '⚽', name: '골', tags: ['good', 'big'], sound: 'goal', captions: { good: ['골!', '이게 들어가네'], big: ['골! 골! 골!', '결승골 터졌다'] } },
  { id: 'king', emoji: '👑', name: '대관식', tags: ['big', 'end'], sound: 'fanfare', captions: { big: ['단어왕 즉위', '왕관의 주인'], end: ['오늘의 왕 퇴근!', '왕의 하루 끝'] } },
  { id: 'slip', emoji: '🍌', name: '바나나', tags: ['bad'], sound: 'slip', captions: { bad: ['앗… 못 본 걸로', '괜찮아 안 다쳤어', '방금 건 몸개그'] } },
]

/** 이 일이 어떤 순간인지 (반응 안 하는 일은 null) */
export function momentOf(ev: HypeEv): MemeTag | null {
  switch (ev.t) {
    case 'correct':
      return (ev.combo >= 5 && ev.combo % 5 === 0) || ev.bet || ev.comeback ? 'big' : 'good'
    case 'wrong':
      return ev.bet ? 'big' : 'bad'
    case 'rare':
      return ev.rarity === 'gold' ? 'big' : null
    // 보스를 쓰러뜨렸을 때만. 한 칸 깎은 날은 보스 화면이 이미 보여 준다
    case 'boss':
      return ev.won ? 'big' : null
    case 'done':
      return 'end'
    default:
      return null
  }
}

/** 얼마나 자주: 맞힘 1/7 · 틀림 1/5 · 큰 순간 3/4 · 한 판 끝 늘 (카드마다 뜨면 공부를 끊으니까) */
const CHANCE: Record<MemeTag, number> = { good: 1 / 7, bad: 1 / 5, big: 0.75, end: 1 }
export function shouldShow(tag: MemeTag, rnd = Math.random()): boolean {
  return rnd < CHANCE[tag]
}

export type MemePick = { kind: 'default'; meme: DefaultMeme; caption: string } | { kind: 'mine'; meme: MyMeme; visual: DefaultMeme; caption: string }

let last = ''
/** 고르기: 그 순간에 맞는 내 짤이 있으면 열에 일곱은 내 짤, 아니면 기본 짤. 같은 짤이 잇달아 나오지 않게 */
export function pickMeme(tag: MemeTag, ev: HypeEv, mine: MyMeme[] = list): MemePick {
  const any = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)]
  const myPool = mine.filter((m) => m.tags.includes(tag) && m.id !== last)
  // 많이 틀리는 중이면 충격 짤 말고 위로(슬픈 트롬본)만 — 이땐 같은 짤이 잇달아 나와도 된다
  const comfort = tag === 'bad' && ev.t === 'wrong' && ev.run >= 3
  const byTag = DEFAULT_MEMES.filter((d) => d.tags.includes(tag) && (!comfort || d.id === 'sad'))
  const fresh = byTag.filter((d) => d.id !== last)
  const defPool = fresh.length ? fresh : byTag
  const captionOf = (d: DefaultMeme) => any(d.captions[tag] ?? Object.values(d.captions).flat())
  if (myPool.length && Math.random() < 0.7) {
    const meme = any(myPool)
    last = meme.id
    // 소리 짤은 기본 연출(클라드·자막) 위에 그 소리를 튼다
    const visual = any(defPool)
    return { kind: 'mine', meme, visual, caption: captionOf(visual) }
  }
  const meme = any(defPool)
  last = meme.id
  return { kind: 'default', meme, caption: captionOf(meme) }
}

// ── 내 짤 저장 (내 음악과 같은 방식) ──
const native = () => Capacitor.getPlatform() === 'android'
const DIR = 'memes'
class MemeDB extends Dexie {
  files!: Table<{ id: string; blob: Blob }, string>
  constructor() {
    super('duo-memes')
    this.version(1).stores({ files: 'id' })
  }
}
let webDb: MemeDB | null = null
const files = () => (webDb ??= new MemeDB()).files

let list: MyMeme[] = []
const urls = new Map<string, string>()
let ready: Promise<void> | null = null
const listeners = new Set<(l: MyMeme[]) => void>()
const emit = () => listeners.forEach((f) => f(list))

export function onMyMemes(f: (l: MyMeme[]) => void) {
  listeners.add(f)
  return () => void listeners.delete(f)
}
export const listMyMemes = () => list
export const memeUrl = (id: string) => urls.get(id)
export const memeSoundUrl = (id: string) => urls.get(`${id}-s`)

async function resolveFile(key: string, ext: string): Promise<boolean> {
  try {
    if (native()) {
      const path = `${DIR}/${key}.${ext}`
      await Filesystem.stat({ path, directory: Directory.Data })
      const { uri } = await Filesystem.getUri({ path, directory: Directory.Data })
      urls.set(key, Capacitor.convertFileSrc(uri))
      return true
    }
    if (urls.has(key)) return true
    const row = await files().get(key)
    if (!row) return false
    urls.set(key, URL.createObjectURL(row.blob))
    return true
  } catch {
    return false
  }
}

/** 처음 쓸 때 한 번: 목록을 읽고 파일이 없는 것(백업에서 되살렸는데 파일이 없는 등)은 뺀다 */
export function loadMyMemes(): Promise<void> {
  ready ??= (async () => {
    const saved = await getKV<MyMeme[]>('myMemes', [])
    const ok: MyMeme[] = []
    for (const m of saved) {
      if (!(await resolveFile(m.id, m.ext))) continue
      if (m.sound && !(await resolveFile(`${m.id}-s`, m.sound.ext))) delete m.sound
      ok.push(m)
    }
    list = ok
    if (ok.length !== saved.length) await setKV('myMemes', ok)
    emit()
  })()
  return ready
}

const LIMIT: Record<MemeKind, number> = { image: 10 * 1024 * 1024, video: 25 * 1024 * 1024, audio: 5 * 1024 * 1024 }
export function kindOf(f: File): MemeKind | null {
  const t = f.type
  const ext = /\.([a-z0-9]{2,4})$/i.exec(f.name)?.[1]?.toLowerCase() ?? ''
  if (t.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) return 'image'
  if (t.startsWith('video/') || ['mp4', 'webm', 'mov'].includes(ext)) return 'video'
  if (t.startsWith('audio/') || ['mp3', 'm4a', 'ogg', 'wav', 'aac', 'opus'].includes(ext)) return 'audio'
  return null
}
const extOf = (f: File, kind: MemeKind) =>
  /\.([a-z0-9]{2,4})$/i.exec(f.name)?.[1]?.toLowerCase() ?? (kind === 'image' ? 'png' : kind === 'video' ? 'mp4' : 'mp3')

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
async function writeFile(key: string, ext: string, f: File) {
  const buf = await f.arrayBuffer()
  if (native()) await Filesystem.writeFile({ path: `${DIR}/${key}.${ext}`, data: toBase64(buf), directory: Directory.Data, recursive: true })
  else await files().put({ id: key, blob: new Blob([buf], { type: f.type }) })
  await resolveFile(key, ext)
}
async function deleteFile(key: string, ext: string) {
  try {
    if (native()) await Filesystem.deleteFile({ path: `${DIR}/${key}.${ext}`, directory: Directory.Data })
    else await files().delete(key)
  } catch {
    // 이미 없으면 그만
  }
  const u = urls.get(key)
  if (u?.startsWith('blob:')) URL.revokeObjectURL(u)
  urls.delete(key)
}
const save = async () => {
  await setKV('myMemes', list)
  emit()
}

/** 고른 파일을 넣는다. 그림·영상은 짤, 소리만 있는 파일은 「소리 짤」(기본 연출 위에 그 소리) */
export async function addMyMemes(picked: File[], tags: MemeTag[] = ['good', 'bad', 'big']): Promise<{ added: number; failed: string[] }> {
  await loadMyMemes()
  const failed: string[] = []
  let added = 0
  for (const f of picked) {
    const kind = kindOf(f)
    if (!kind || f.size > LIMIT[kind]) {
      failed.push(f.name)
      continue
    }
    try {
      const id = `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
      const ext = extOf(f, kind)
      await writeFile(id, ext, f)
      list = [...list, { id, name: f.name.replace(/\.[^.]+$/, ''), kind, ext, mime: f.type, size: f.size, tags, at: Date.now() }]
      added++
    } catch {
      failed.push(f.name)
    }
  }
  await save()
  return { added, failed }
}

/** 그림 짤에 소리를 붙인다 (있던 소리는 바꿈) */
export async function setMemeSound(id: string, f: File): Promise<boolean> {
  const m = list.find((x) => x.id === id)
  if (!m || kindOf(f) !== 'audio' || f.size > LIMIT.audio) return false
  if (m.sound) await deleteFile(`${id}-s`, m.sound.ext)
  const ext = extOf(f, 'audio')
  await writeFile(`${id}-s`, ext, f)
  list = list.map((x) => (x.id === id ? { ...x, sound: { ext, mime: f.type, size: f.size } } : x))
  await save()
  return true
}

export async function removeMemeSound(id: string) {
  const m = list.find((x) => x.id === id)
  if (!m?.sound) return
  await deleteFile(`${id}-s`, m.sound.ext)
  list = list.map((x) => (x.id === id ? { ...x, sound: undefined } : x))
  await save()
}

export async function removeMyMeme(id: string) {
  const m = list.find((x) => x.id === id)
  if (!m) return
  await deleteFile(id, m.ext)
  if (m.sound) await deleteFile(`${id}-s`, m.sound.ext)
  list = list.filter((x) => x.id !== id)
  await save()
}

export async function setMemeTags(id: string, tags: MemeTag[]) {
  list = list.map((x) => (x.id === id ? { ...x, tags } : x))
  await save()
}
