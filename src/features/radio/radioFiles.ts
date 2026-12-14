import { Capacitor, type PluginListenerHandle } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { getKV, setKV } from '@/db/db'
import { audioName, audioRemote, type Episode } from './episodes'

/*
 * 회차 음성 받아 두기 (안드로이드 앱만): 앱 데이터 폴더 radio/<파일> 에 둔다 (지하철에서도 끊기지 않게).
 * 받은 목록은 KV 'radioFiles'. 받다 끊긴 파일은 목록에 없으니 쓰지 않는다.
 * 웹(PWA·미리보기)은 받지 않고 인터넷으로 바로 튼다.
 */
const DIR = 'radio'
const KEY = 'radioFiles'

export interface RadioFile {
  file: string
  bytes: number
  at: number
}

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
  const f = (await files())[ep.id]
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
    h = await Filesystem.addListener('progress', (p) => {
      if (p.url !== url) return
      const total = p.contentLength > 0 ? p.contentLength : (ep.bytes ?? 0)
      if (total > 0) onProgress(Math.min(1, p.bytes / total))
    })
    await Filesystem.downloadFile({ url, path: `${DIR}/${file}`, directory: Directory.Data, recursive: true, progress: true })
    const st = await Filesystem.stat({ path: `${DIR}/${file}`, directory: Directory.Data })
    // 서버가 오류 쪽지(몇 KB)를 돌려준 경우 받은 것으로 치지 않는다
    if (st.size < 64 * 1024) {
      await Filesystem.deleteFile({ path: `${DIR}/${file}`, directory: Directory.Data }).catch(() => {})
      throw new Error('받은 파일이 너무 작아요')
    }
    ;(await files())[ep.id] = { file, bytes: st.size, at: Date.now() }
    resolved.delete(ep.id)
    await save()
    onProgress(1)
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
