/*
 * 배경음악: 키위 게임용으로 12/2 만든 잔잔한 곡(ElevenLabs Music, 직접 만듦) 중 공부에 맞는 9곡.
 * 원본 work/kiwi-assets/audio-2026-12-02b/files → public/bgm/<번호>.ogg (opus 48kbps)
 * - 자동: 낮(6~21시)엔 낮 곡, 밤엔 밤 곡을 섞어서 차례로
 * - 앱을 내리면 멈추고, 발음을 읽는 동안엔 소리를 줄인다 (bgmDuck)
 * - 처음 화면을 누를 때부터 튼다 (브라우저·웹뷰는 누르기 전엔 소리를 못 냄)
 * - 「소리 끄기」(muted)면 같이 멈춘다
 */
const BASE = import.meta.env.BASE_URL

export type BgmMode = 'auto' | 'day' | 'night' | 'off'
export const BGM_TRACKS: { id: string; title: string; mood: 'day' | 'night' }[] = [
  { id: '303', title: '집중 쉬는 시간 · 우쿨렐레', mood: 'day' },
  { id: '302', title: '편지 읽기 · 오르골', mood: 'day' },
  { id: '101', title: '바닷가 낮 · 칼림바', mood: 'day' },
  { id: '104', title: '가을 호숫가 · 기타', mood: 'day' },
  { id: '131', title: '은행나무 강가 · 피아노·가야금', mood: 'day' },
  { id: '135', title: '수국 연못 · 빗방울 피아노', mood: 'day' },
  { id: '111', title: '바닷가 밤 · 오르골', mood: 'night' },
  { id: '304', title: '잠자리 자장가 · 하프', mood: 'night' },
  { id: '114', title: '가을 호숫가 밤 · 첼로', mood: 'night' },
]

let audio: HTMLAudioElement | null = null
let mode: BgmMode = 'auto'
let volume = 0.3
let muted = false
let ducked = false
let unlocked = false
let order: string[] = []
let idx = 0
let current: string | null = null
const listeners = new Set<() => void>()

const moodNow = (): 'day' | 'night' => {
  if (mode === 'day' || mode === 'night') return mode
  const h = new Date().getHours()
  return h >= 21 || h < 6 ? 'night' : 'day'
}
const off = () => mode === 'off' || muted

function shuffled<T>(xs: T[]): T[] {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function applyVolume() {
  if (audio) audio.volume = Math.max(0, Math.min(1, ducked ? volume * 0.25 : volume))
}

function playNext() {
  if (off() || !unlocked || document.hidden) return
  const mood = moodNow()
  if (idx >= order.length || !order.every((id) => BGM_TRACKS.find((t) => t.id === id)?.mood === mood)) {
    order = shuffled(BGM_TRACKS.filter((t) => t.mood === mood).map((t) => t.id))
    idx = 0
  }
  current = order[idx++]
  if (!audio) {
    audio = new Audio()
    audio.preload = 'auto'
    audio.onended = () => playNext()
  }
  audio.src = `${BASE}bgm/${current}.ogg`
  applyVolume()
  void audio.play().catch(() => {})
  listeners.forEach((f) => f())
}

function resume() {
  if (off() || !unlocked || document.hidden) return
  if (audio?.src && audio.paused && !audio.ended) void audio.play().catch(() => {})
  else if (!audio?.src || audio.ended) playNext()
}

/** 앱이 다시 앞으로 올 때 음악을 다시 틀기 전에 할 일 (위젯에서 바꾼 켜고 끄기를 먼저 맞춘다, App.tsx) */
let resumeGate: (() => Promise<unknown>) | null = null
export function setBgmResumeGate(f: () => Promise<unknown>) {
  resumeGate = f
}

/** 앱 시작 때 한 번: 첫 누름에 틀기, 앱을 내리면 멈추기 */
export function bgmInit() {
  const unlock = () => {
    unlocked = true
    resume()
  }
  document.addEventListener('pointerdown', unlock, { once: true })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) audio?.pause()
    else if (resumeGate) void resumeGate().catch(() => {}).finally(resume)
    else resume()
  })
}

/** 설정 적용 (앱 시작·설정 저장·소리 끄기) */
export function bgmConfigure(o: { mode?: BgmMode; volume?: number; muted?: boolean }) {
  const before = moodNow()
  if (o.mode) mode = o.mode
  if (o.volume !== undefined) volume = o.volume
  if (o.muted !== undefined) muted = o.muted
  if (off()) {
    audio?.pause()
    return
  }
  applyVolume()
  if (moodNow() !== before) {
    order = []
    playNext()
  } else resume()
}

/** 발음을 읽는 동안 소리 줄이기 */
export function bgmDuck(on: boolean) {
  ducked = on
  applyVolume()
}

export function bgmNext() {
  playNext()
}

export function bgmNow(): string | null {
  return BGM_TRACKS.find((t) => t.id === current)?.title ?? null
}

export function onBgmChange(f: () => void): () => void {
  listeners.add(f)
  return () => listeners.delete(f)
}
