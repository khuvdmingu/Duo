import { audioKey } from './audioKey'

/*
 * 자연스러운 발음: 컴에서 Kokoro-82M(오픈소스, Apache-2.0)으로 미리 만든 음성 파일을 튼다.
 * - 단어: public/audio/w/<key>.ogg (앱에 들어 있음)
 * - 예문: public/audio/s/<key>.ogg (있을 때만)
 * 목록(public/audio/index.json)에 없는 글은 폰 음성으로 읽는다 (tts.ts).
 * 만드는 법: work/duo-assets/tts/gen.mjs (README 「자연스러운 발음」)
 */
const BASE = import.meta.env.BASE_URL
let index: { w: Set<string>; s: Set<string> } | null = null
let loading: Promise<void> | null = null

function loadIndex(): Promise<void> {
  if (index) return Promise.resolve()
  loading ??= fetch(`${BASE}audio/index.json`)
    .then((r) => (r.ok ? r.json() : {}))
    .then((j: { w?: string[]; s?: string[] }) => {
      index = { w: new Set(j.w ?? []), s: new Set(j.s ?? []) }
    })
    .catch(() => {
      index = { w: new Set(), s: new Set() }
    })
  return loading
}

/** 이 글의 미리 만든 음성 주소 (없으면 null) */
export async function naturalUrl(text: string): Promise<string | null> {
  await loadIndex()
  const k = audioKey(text)
  if (index!.w.has(k)) return `${BASE}audio/w/${k}.ogg`
  if (index!.s.has(k)) return `${BASE}audio/s/${k}.ogg`
  return null
}

let current: HTMLAudioElement | null = null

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
    a.onended = () => end(true)
    a.onerror = () => end(false)
    a.onpause = () => a.ended || end(true)
    a.play().catch(() => end(false))
  })
}

export function stopNatural() {
  if (current) {
    const a = current
    current = null
    a.pause()
  }
}
