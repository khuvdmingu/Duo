import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { accessStatus, releaseText } from './privateAccess'

/*
 * 발음 음성 묶음 (12/7): APK 에는 음성 파일을 넣지 않는다 (295MB → 약 90MB, 업데이트가 가벼워진다).
 * - 묶음은 GitHub Pages 에 있다: <REMOTE>audio-pack/{w,s,wm,sm}.zip + manifest.json (pages.yml 이 만든다)
 * - 앱(안드로이드)이 설정 「발음 음성 받기」에서 한 번 받아 files/audio/ 에 풀어 둔다 (AudioPackPlugin.java)
 * - 받기 전이거나 묶음에 없는 파일은 Pages 에서 그때그때 받아 튼다 (natural.ts). 그것도 안 되면 폰 음성
 * - 12/24: 설정에 GitHub 토큰을 넣었으면 Releases 의 audio-pack 태그에서 받는다 (저장소를 비공개로 바꾸면 Pages 가 없어진다)
 * 웹(PWA·미리보기)은 예전처럼 같은 사이트의 audio/ 를 쓴다.
 */
/** k = 한국어 뜻 · 예문 해석 (Supertonic 3 F3 여자, 12/9) */
/** y·ym = 새로 더한 문장과 바로잡은 문장 (2027-01-02). 받아 둔 s·x 묶음을 다시 받지 않게 따로 묶는다 */
export type PackKind = 'w' | 's' | 'wm' | 'sm' | 'k' | 'x' | 'xm' | 'y' | 'ym'
export const PACK_KINDS: PackKind[] = ['w', 's', 'wm', 'sm', 'k', 'x', 'xm', 'y', 'ym']
export const PACK_LABEL: Record<PackKind, string> = { w: '단어 (여자)', s: '예문 (여자)', wm: '단어 (남자)', sm: '예문 (남자)', k: '한국어 뜻 (여자)', x: '연어, 풀이 (여자)', xm: '연어, 풀이 (남자)', y: '새 문장 (여자)', ym: '새 문장 (남자)' }
/** 음성 파일을 내보내는 곳 (GitHub Pages, CORS 허용) */
export const REMOTE = 'https://khuvdmingu.github.io/Duo/'
/** 토큰으로 받는 곳 (GitHub Releases, .github/workflows/audio-pack.yml 이 올린다) */
export const PACK_RELEASE = 'https://github.com/khuvdmingu/Duo/releases/download/audio-pack/'

export interface PackManifest {
  /** 영어 묶음(w·s·wm·sm) 목록의 해시 (음성이 바뀌면 바뀐다) */
  version: string
  /** version: 묶음마다 따로 (12/9 한국어 묶음부터). 없으면 위 version */
  packs: { kind: PackKind; bytes: number; files: number; version?: string }[]
  /** 이 목록을 받은 곳 (묶음도 같은 곳에서 받는다) */
  base?: string
}

interface PackStatus {
  dir: string
  /** 받은 묶음과 그 판 */
  kinds: Partial<Record<PackKind, string>>
  bytes: number
  /** 저장소가 비공개라 Pages 의 낱개 음성이 없다 (12/24) */
  pagesOff?: boolean
}

interface AudioPackPlugin {
  status(): Promise<PackStatus>
  download(o: { url: string; kind: PackKind; version: string }): Promise<{ files: number }>
  remove(): Promise<void>
  headset(): Promise<{ on: boolean }>
  addListener(e: 'progress', f: (p: { kind: PackKind; phase: 'download' | 'unzip'; done: number; total: number }) => void): Promise<PluginListenerHandle>
}
const Pack = registerPlugin<AudioPackPlugin>('AudioPack')

export const packSupported = () => Capacitor.getPlatform() === 'android'

/** 이어폰(유선·블루투스) 연결 여부 (12/9). 안드로이드 앱이 아니거나 옛 앱이면 null = 모름 */
export async function headsetOn(): Promise<boolean | null> {
  if (!packSupported()) return null
  try {
    return (await Pack.headset()).on
  } catch {
    return null
  }
}

let status: PackStatus | null = null
let statusP: Promise<PackStatus | null> | null = null

/** 받은 묶음 (안드로이드가 아니거나 옛 앱이면 null) */
export function packStatus(refresh = false): Promise<PackStatus | null> {
  if (!packSupported()) return Promise.resolve(null)
  if (refresh) statusP = null
  statusP ??= Pack.status()
    .then((s) => (status = s))
    .catch(() => null)
  return statusP
}

/** 이미 읽어 둔 상태로 바로 (natural.ts 가 파일 주소를 고를 때) */
export function packStatusNow(): PackStatus | null {
  return status
}

let manifestRefused = false
/** 마지막 packManifest 가 토큰이 틀렸거나 기한이 지나서 막혔나. 못 받는 까닭을 인터넷 문제와 가려 말하려고 본다 (12/24 QA) */
export const packTokenRefused = () => manifestRefused

export async function packManifest(): Promise<PackManifest | null> {
  manifestRefused = false
  if ((await accessStatus()).has) {
    try {
      return { ...(JSON.parse(await releaseText(`${PACK_RELEASE}manifest.json`)) as PackManifest), base: PACK_RELEASE }
    } catch (e) {
      // 아직 올린 묶음이 없거나 토큰이 안 되면 Pages 로.
      // 404 는 올린 묶음이 없을 때도 나와서 토큰 탓으로 치지 않는다
      const code = (e as { code?: string } | null)?.code
      manifestRefused = code === '401' || code === '403'
    }
  }
  try {
    const r = await fetch(`${REMOTE}audio-pack/manifest.json`, { cache: 'no-store' })
    return r.ok ? ((await r.json()) as PackManifest) : null
  } catch {
    return null
  }
}

/** 폰에 받아 둔 파일의 웹 주소 (WebView 가 읽을 수 있게) */
export function localUrl(kind: PackKind, key: string): string | null {
  if (!status?.kinds[kind]) return null
  return Capacitor.convertFileSrc(`${status.dir}/${kind}/${key}.ogg`)
}

/** 폰에 받아 둔 파일의 경로 (듣기 서비스가 직접 연다) */
export function localPath(kind: PackKind, key: string): string | null {
  if (!status?.kinds[kind]) return null
  return `${status.dir}/${kind}/${key}.ogg`
}

/** 낱개 음성의 인터넷 주소. 저장소가 비공개면 없다(null): 받아 둔 묶음 → 폰 음성 */
export const remoteUrl = (kind: PackKind, key: string): string | null => (status?.pagesOff ? null : `${REMOTE}audio/${kind}/${key}.ogg`)

type PackProgress = (ratio: number, label: string) => void
/** 지금 받는 중인 것 (radioFiles.ts 와 같은 방식). 설정을 나갔다 와도 진행을 이어 보여 준다 (12/25: 막대가 사라지고 다시 누르면 오류가 났다) */
let inflight: { p: Promise<void>; subs: Set<PackProgress>; last: [number, string] } | null = null

/** 받는 중이면 거기에 붙고, 그 받기가 끝나는 약속을 준다. 아니면 null */
export function joinPackDownload(onProgress: PackProgress): Promise<void> | null {
  if (!inflight) return null
  inflight.subs.add(onProgress)
  onProgress(...inflight.last)
  return inflight.p
}

/** 진행률 그만 받기 (화면을 나갈 때). 받기는 계속된다. 안 끊으면 설정을 드나들 때마다 나간 화면의 구독이 받기가 끝날 때까지 쌓였다 (12/26 코덱스 검토) */
export function leavePackDownload(onProgress: PackProgress): void {
  inflight?.subs.delete(onProgress)
}

/** 묶음 받기. onProgress(0~1, 지금 받는 묶음 이름). 이미 받는 중이면 그 받기에 붙는다 */
export function downloadPacks(m: PackManifest, onProgress: PackProgress, only?: PackKind[]): Promise<void> {
  const going = joinPackDownload(onProgress)
  if (going) return going
  const subs = new Set([onProgress])
  const last: [number, string] = [0, '']
  const p = fetchPacks(
    m,
    (r, label) => {
      last[0] = r
      last[1] = label
      subs.forEach((f) => f(r, label))
    },
    only,
  ).finally(() => {
    inflight = null
  })
  inflight = { p, subs, last }
  return p
}

async function fetchPacks(m: PackManifest, onProgress: PackProgress, only?: PackKind[]): Promise<void> {
  const packs = m.packs.filter((p) => !only || only.includes(p.kind))
  const total = packs.reduce((s, p) => s + p.bytes, 0) || 1
  let before = 0
  try {
    for (const p of packs) {
      const h = await Pack.addListener('progress', (e) => {
        if (e.kind !== p.kind) return
        // 받기 90% + 풀기 10%
        const part = e.phase === 'download' ? (e.done / Math.max(1, e.total > 0 ? e.total : p.bytes)) * 0.9 : 0.9 + Math.min(1, e.done / Math.max(1, p.files)) * 0.1
        onProgress((before + p.bytes * part) / total, PACK_LABEL[p.kind])
      })
      try {
        await Pack.download({ url: `${m.base ?? `${REMOTE}audio-pack/`}${p.kind}.zip`, kind: p.kind, version: p.version ?? m.version })
      } finally {
        await h.remove()
      }
      before += p.bytes
      onProgress(before / total, PACK_LABEL[p.kind])
    }
  } finally {
    // 도중에 끊겨도 이미 받은 묶음은 바로 쓴다 (12/24 QA: 전에는 앱을 다시 열 때까지 인터넷 음성으로 들려줬다)
    await packStatus(true)
  }
}

export async function removePacks(): Promise<void> {
  if (!packSupported()) return
  await Pack.remove()
  await packStatus(true)
}
