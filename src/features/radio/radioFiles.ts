import { Capacitor, type PluginListenerHandle } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { getKV, setKV } from '@/db/db'
import { accessStatus, downloadRadio } from '@/native/privateAccess'
import { audioName, audioRemote, type Episode } from './episodes'
import { radioPositions } from './radioStore'

/*
 * 회차 음성 받아 두기 (안드로이드 앱만): 앱 데이터 폴더 radio/<파일> 에 둔다 (지하철에서도 끊기지 않게).
 * 받은 목록은 KV 'radioFiles'. 받다 끊긴 파일은 목록에 없으니 쓰지 않는다.
 * 12/15: 재생 서비스(위젯 ▶ · ⏭)가 받은 파일도 크기가 맞으면 알아보고 목록에 넣는다 (localFile).
 *   받은 음성은 최근 KEEP_FILES 편만 남긴다 — 다 들은 것 · 오래 안 튼 것부터 지운다 (pruneFiles). 목록 화면에 「모두 지우기」.
 * 웹(PWA·미리보기)은 받지 않고 인터넷으로 바로 튼다.
 */
const DIR = 'radio'
const KEY = 'radioFiles'

export interface RadioFile {
  file: string
  bytes: number
  at: number
  /** 마지막으로 이 파일로 튼 때 (오래 안 튼 것부터 지우려고) */
  used?: number
}

/** 기기에 남겨 둘 회차 수 (한 편 5~11MB → 대략 80MB 까지) */
export const KEEP_FILES = 8

export const canDownload = () => Capacitor.getPlatform() === 'android'

let mem: Record<string, RadioFile> | null = null
const resolved = new Map<string, { path: string; url: string }>()
const listeners = new Set<() => void>()

export function onRadioFiles(f: () => void): () => void {
  listeners.add(f)
  return () => listeners.delete(f)
}

async function files(): Promise<Record<string, RadioFile>> {
  mem ??= await getKV<Record<string, RadioFile>>(KEY, {})
  return mem
}

async function save() {
  await setKV(KEY, mem)
  listeners.forEach((f) => f())
}

/** 받아 둔 파일 (경로: 재생 서비스가 직접 연다 / url: WebView 가 연다). 없으면 null */
export async function localFile(ep: Episode): Promise<{ path: string; url: string } | null> {
  if (!canDownload()) return null
  const hit = resolved.get(ep.id)
  if (hit) return hit
  const f = (await files())[ep.id] ?? (await adopt(ep))
  if (!f) return null
  try {
    const at = { path: `${DIR}/${f.file}`, directory: Directory.Data }
    await Filesystem.stat(at)
    const { uri } = await Filesystem.getUri(at)
    const r = { path: decodeURIComponent(uri.replace(/^file:\/\//, '')), url: Capacitor.convertFileSrc(uri) }
    resolved.set(ep.id, r)
    return r
  } catch {
    // 지워졌으면 목록에서도 뺀다
    delete mem![ep.id]
    await save()
    return null
  }
}

/** 재생 서비스가 받아 둔 파일 (목록엔 없지만 크기가 맞으면 다 받은 것) */
async function adopt(ep: Episode): Promise<RadioFile | null> {
  const file = audioName(ep)
  try {
    const st = await Filesystem.stat({ path: `${DIR}/${file}`, directory: Directory.Data })
    if (st.size < 64 * 1024 || (ep.bytes && st.size !== ep.bytes)) return null
    const r: RadioFile = { file, bytes: st.size, at: Date.now() }
    ;(await files())[ep.id] = r
    await save()
    return r
  } catch {
    return null
  }
}

/** 이 파일로 틀었음 (오래 안 튼 것부터 지우려고) */
export async function touchFile(id: string): Promise<void> {
  const f = (await files())[id]
  if (!f) return
  f.used = Date.now()
  await setKV(KEY, mem)
}

/** 최근 KEEP_FILES 편만 남긴다: 다 들은 것 → 오래 안 튼 것부터. keep(지금 회차)은 안 지운다 */
export async function pruneFiles(keep: string): Promise<number> {
  const all = await files()
  const ids = Object.keys(all).filter((id) => id !== keep)
  if (ids.length + (all[keep] ? 1 : 0) <= KEEP_FILES) return 0
  const pos = await radioPositions()
  const when = (id: string) => all[id].used ?? all[id].at
  ids.sort((a, b) => Number(!pos[a]?.done) - Number(!pos[b]?.done) || when(a) - when(b))
  let n = ids.length + (all[keep] ? 1 : 0) - KEEP_FILES
  let gone = 0
  for (const id of ids) {
    if (n-- <= 0) break
    await Filesystem.deleteFile({ path: `${DIR}/${all[id].file}`, directory: Directory.Data }).catch(() => {})
    delete all[id]
    resolved.delete(id)
    gone++
  }
  if (gone) await save()
  return gone
}

/** 받아 둔 음성 모두 지우기 (지금 트는 회차는 남긴다). 받다 남은 조각(.part)도 */
export async function removeAllFiles(keep?: string): Promise<void> {
  const all = await files()
  for (const id of Object.keys(all)) {
    if (id === keep) continue
    await Filesystem.deleteFile({ path: `${DIR}/${all[id].file}`, directory: Directory.Data }).catch(() => {})
    delete all[id]
    resolved.delete(id)
  }
  try {
    const { files: left } = await Filesystem.readdir({ path: DIR, directory: Directory.Data })
    const keepFile = keep ? all[keep]?.file : undefined
    for (const f of left) if (f.name !== keepFile) await Filesystem.deleteFile({ path: `${DIR}/${f.name}`, directory: Directory.Data }).catch(() => {})
  } catch {
    // 폴더가 없으면 그만
  }
  await save()
}

export async function isDownloaded(id: string): Promise<boolean> {
  return !!(await files())[id]
}

export async function downloadedMap(): Promise<Record<string, RadioFile>> {
  return { ...(await files()) }
}

/**
 * 받는 중인 회차 (12/14 R5): 받는 중에 라디오 화면을 나갔다 오면 「받기」가 다시 보였고, 또 누르면 같은 파일을 둘이 동시에 썼다
 * (하나가 끊기면 가운데가 빈 파일이 「받아 뒀어요」로 남을 수 있었다) → 같은 회차는 받던 것에 붙는다
 */
const inflight = new Map<string, { p: Promise<void>; subs: Set<(r: number) => void> }>()

/** 받기. onProgress(0~1). 이미 받는 중이면 그 받기에 진행 알림만 더한다 */
export function downloadEpisode(ep: Episode, base: string, onProgress: (r: number) => void): Promise<void> {
  const going = inflight.get(ep.id)
  if (going) {
    going.subs.add(onProgress)
    return going.p
  }
  const subs = new Set([onProgress])
  const p = fetchEpisode(ep, base, (r) => subs.forEach((f) => f(r))).finally(() => inflight.delete(ep.id))
  inflight.set(ep.id, { p, subs })
  return p
}

async function fetchEpisode(ep: Episode, base: string, onProgress: (r: number) => void): Promise<void> {
  if (!canDownload()) throw new Error('앱에서만 받을 수 있어요')
  const url = audioRemote(ep, base)
  const file = audioName(ep)
  let h: PluginListenerHandle | null = null
  try {
    // 폴더를 먼저 만든다 (12/14 폰: 받기가 늘 실패했다 — downloadFile 은 recursive 를 안 보고 없는 폴더에 바로 써서 ENOENT)
    await Filesystem.mkdir({ path: DIR, directory: Directory.Data, recursive: true }).catch(() => {})
    const onBytes = (p: { url: string; bytes: number; contentLength: number }) => {
      if (p.url !== url) return
      const total = p.contentLength > 0 ? p.contentLength : (ep.bytes ?? 0)
      if (total > 0) onProgress(Math.min(1, p.bytes / total))
    }
    // 토큰을 넣었으면 비공개 저장소에서도 받게 우리 플러그인으로 (12/24)
    if ((await accessStatus()).has) await downloadRadio(url, file, onBytes)
    else {
      h = await Filesystem.addListener('progress', onBytes)
      await Filesystem.downloadFile({ url, path: `${DIR}/${file}`, directory: Directory.Data, recursive: true, progress: true })
    }
    const st = await Filesystem.stat({ path: `${DIR}/${file}`, directory: Directory.Data })
    // 서버가 오류 쪽지(몇 KB)를 돌려준 경우 받은 것으로 치지 않는다
    if (st.size < 64 * 1024) {
      await Filesystem.deleteFile({ path: `${DIR}/${file}`, directory: Directory.Data }).catch(() => {})
      throw new Error('받은 파일이 너무 작아요')
    }
    ;(await files())[ep.id] = { file, bytes: st.size, at: Date.now(), used: Date.now() }
    resolved.delete(ep.id)
    await save()
    onProgress(1)
    // 많이 쌓였으면 오래된 것부터 정리
    void pruneFiles(ep.id)
  } finally {
    await h?.remove()
  }
}

export async function removeEpisodeFile(ep: Episode): Promise<void> {
  const f = (await files())[ep.id]
  if (!f) return
  await Filesystem.deleteFile({ path: `${DIR}/${f.file}`, directory: Directory.Data }).catch(() => {})
  delete mem![ep.id]
  resolved.delete(ep.id)
  await save()
}
