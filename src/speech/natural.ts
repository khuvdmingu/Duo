import { Capacitor } from '@capacitor/core'
import { audioKey } from './audioKey'
import { fixPath, isFixed, type FixKind } from './voiceFix'
import { localUrl, packStatus, remoteUrl } from '@/native/audioPack'

/*
 * 자연스러운 발음: 컴에서 Kokoro-82M(오픈소스, Apache-2.0)으로 미리 만든 음성 파일을 튼다.
 * - 단어: public/audio/w/<key>.ogg (앱에 들어 있음)
 * - 예문: public/audio/s/<key>.ogg (있을 때만)
 * 목록(public/audio/index.json)에 없는 글은 폰 음성으로 읽는다 (tts.ts).
 * 만드는 법: work/duo-assets/tts/gen.mjs (README 「자연스러운 발음」)
 * 12/29: 품사마다 소리가 다른 단어(live 살다)와 그 단어가 든 예문은 앱에 든 바로 읽은 파일이 먼저다 (voiceFix.ts).
 * 12/7: 안드로이드 앱(APK)에는 음성 파일이 없다. 받아 둔 묶음(files/audio) → GitHub Pages → 폰 음성 순 (native/audioPack.ts)
 */
const BASE = import.meta.env.BASE_URL
// x·xm (12/11) = 영어 덧붙임 묶음: 연어 · 영영 풀이 · 쉬운 단어 예문 · 새 지문 (따로 묶어 받아 둔 s·sm 을 다시 받지 않게)
// y·ym (2027-01-02) = 새로 더한 문장과, 소리가 둘인 단어를 바로잡은 문장. 같은 글이 s·x 에도 있으면 이쪽이 바로 읽은 것이라 먼저 찾는다
type Kind = 'w' | 's' | 'wm' | 'sm' | 'k' | 'x' | 'xm' | 'y' | 'ym'
let index: Record<Kind, Set<string>> | null = null
/**
 * 남자 목소리(wm · sm · xm · ym)는 12/13 부터 Pages 에 낱개 파일이 없다 — 사이트 한도 1GB 라 폰 받기용 묶음(zip)에만 둔다 (pages.yml).
 * 그래서 앱에서 그 묶음을 아직 안 받았으면 같은 글의 여자 목소리로 읽는다. 웹판은 Pages 의 index.json 에 남자 목록이 없어 늘 여자 목소리
 */
const MALE = new Set<Kind>(['wm', 'sm', 'xm', 'ym'])
/**
 * 발음 목소리 (12/7): female = 여자(af_heart), male = 남자(am_michael), mix = 번갈아(기본). 없는 쪽은 다른 목소리로.
 * 번갈아는 같은 단어도 들을 때마다, 날마다 목소리가 바뀐다 — 여러 화자로 들어야 처음 듣는 목소리도 잘 알아듣는다
 * (여러 화자 발음 훈련 HVPT). DET 듣기도 문제마다 목소리가 다르다
 */
export type VoiceGender = 'female' | 'male' | 'mix'
let gender: VoiceGender = 'mix'
/** 이번에 앱을 켠 뒤 글마다 몇 번 들었나 (번갈아에서 다음 목소리를 고르는 데 쓴다) */
const plays = new Map<string, number>()
export function setVoiceGender(g: VoiceGender) {
  gender = g
}
let loading: Promise<void> | null = null

function loadIndex(): Promise<void> {
  if (index) return Promise.resolve()
  loading ??= fetch(`${BASE}audio/index.json`)
    .then((r) => (r.ok ? r.json() : {}))
    .then((j: Partial<Record<Kind, string[]>>) => {
      index = { w: new Set(j.w ?? []), s: new Set(j.s ?? []), wm: new Set(j.wm ?? []), sm: new Set(j.sm ?? []), k: new Set(j.k ?? []), x: new Set(j.x ?? []), xm: new Set(j.xm ?? []), y: new Set(j.y ?? []), ym: new Set(j.ym ?? []) }
    })
    .catch(() => {
      index = { w: new Set(), s: new Set(), wm: new Set(), sm: new Set(), k: new Set(), x: new Set(), xm: new Set(), y: new Set(), ym: new Set() }
    })
  return loading
}

/** 이 글의 미리 만든 음성: 어느 묶음의 어떤 파일인지 (없으면 null). 번갈아면 부를 때마다 목소리를 고른다. f·fm = 앱에 든 바로 읽은 파일 */
export async function naturalPick(text: string): Promise<{ kind: Kind | FixKind; key: string } | null> {
  await loadIndex()
  const k = audioKey(text)
  // 번갈아: 글(해시 끝자리) + 날짜 + 이번에 들은 횟수로 → 같은 단어도 들을 때마다·날마다 바뀐다
  let male = gender === 'male'
  if (gender === 'mix') {
    const n = plays.get(k) ?? 0
    plays.set(k, n + 1)
    const day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000)
    male = (parseInt(k.slice(-1), 16) + day + n) % 2 === 1
  }
  const order: Kind[] = male ? ['ym', 'wm', 'sm', 'xm', 'y', 'w', 's', 'x'] : ['y', 'w', 's', 'x', 'ym', 'wm', 'sm', 'xm']
  const kinds = Capacitor.isNativePlatform() ? ((await packStatus())?.kinds ?? {}) : null
  // 남자 목소리는 남자 단어 묶음을 쓰는 곳에서만 (웹판이나 묶음을 안 받은 앱은 다른 단어가 모두 여자 목소리다)
  if (isFixed(k)) return { kind: male && (kinds ? !!kinds.wm : index!.wm.size > 0) ? 'fm' : 'f', key: k }
  for (const kind of order) {
    if (kinds && MALE.has(kind) && !kinds[kind]) continue
    // 새 묶음을 아직 안 받았어도 먼저 받은 묶음에 같은 글이 있으면 그걸로 읽는다 (인터넷이 없어도 들리게)
    if (kinds && kind === 'y' && !kinds.y && (['s', 'x'] as const).some((o) => kinds[o] && index![o].has(k))) continue
    if (index![kind].has(k)) return { kind, key: k }
  }
  return null
}

/** 한국어(뜻 · 예문 해석) 미리 만든 음성 파일 이름 (없으면 null). 12/9: Supertonic 3 F3 여자 목소리 하나 */
export async function koKey(text: string): Promise<string | null> {
  await loadIndex()
  const k = audioKey(text)
  return index!.k.has(k) ? k : null
}

/** 한국어 음성 틀어 볼 주소들 (받아 둔 파일 → Pages, 웹은 같은 사이트) */
export async function naturalKoUrls(text: string): Promise<string[]> {
  const k = await koKey(text)
  if (!k) return []
  if (!Capacitor.isNativePlatform()) return [`${BASE}audio/k/${k}.ogg`]
  await packStatus()
  const local = localUrl('k', k)
  return [local, remoteUrl('k', k)].filter((u) => u !== null)
}

/** 틀어 볼 주소들 (앞에서부터): 웹은 같은 사이트, 앱은 받아 둔 파일 → Pages */
export async function naturalUrls(text: string): Promise<string[]> {
  const p = await naturalPick(text)
  if (!p) return []
  if (p.kind === 'f' || p.kind === 'fm') return [`${BASE}${fixPath(p.kind, p.key)}`]
  if (!Capacitor.isNativePlatform()) return [`${BASE}audio/${p.kind}/${p.key}.ogg`]
  await packStatus()
  const local = localUrl(p.kind, p.key)
  return [local, remoteUrl(p.kind, p.key)].filter((u) => u !== null)
}

let current: HTMLAudioElement | null = null

/** 소리가 나가지 않는 채 기다리는 시간: 받아 둔 파일과 녹음(blob)은 곧 나와야 하고, 내려받는 주소는 느린 연결을 봐준다 */
export const stallMs = (url: string) => (url.startsWith('blob:') || url.includes('_capacitor_file_') ? 3000 : 6000)

/** 끝까지 틀면 true, 못 틀면 false (그땐 폰 음성으로). rate 0.9 = 보통 빠르기 (폰 음성과 같은 눈금) */
export function playNatural(url: string, rate: number, volume: number): Promise<boolean> {
  stopNatural()
  return new Promise((resolve) => {
    const a = new Audio(url)
    current = a
    a.playbackRate = Math.max(0.5, Math.min(2, rate / 0.9))
    a.preservesPitch = true
    a.volume = Math.max(0, Math.min(1, volume))
    let done = false
    const end = (ok: boolean) => {
      if (done) return
      done = true
      if (current === a) current = null
      resolve(ok)
    }
    // 연결이 붙었다 끊기면 오류도 끝도 오지 않고 멈춰 선다 (12/28): 폰 음성으로 넘어가지 못하고, 줄여 둔 배경음악도 그대로 남고,
    // 듣기 모드는 그 단어에서 섰다. 소리가 나가지 않는 채 STALL_MS 가 지나면 요청을 끊고 못 튼 것으로 끝낸다
    let watch: ReturnType<typeof setTimeout> | undefined
    const arm = () => {
      clearTimeout(watch)
      watch = setTimeout(() => {
        if (done) return
        end(false)
        a.pause()
        a.removeAttribute('src')
        a.load()
      }, stallMs(url))
    }
    const calm = () => clearTimeout(watch)
    a.onended = () => (calm(), end(true))
    a.onerror = () => (calm(), end(false))
    a.onpause = () => (calm(), a.ended || end(true))
    a.onplaying = calm
    a.ontimeupdate = calm
    a.onwaiting = arm
    a.onstalled = () => a.paused || a.readyState >= 3 || arm()
    arm()
    a.play().catch(() => (calm(), end(false)))
  })
}

export function stopNatural() {
  if (current) {
    const a = current
    current = null
    a.pause()
  }
}
