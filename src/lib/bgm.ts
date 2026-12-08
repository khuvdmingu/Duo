/*
 * 배경음악: 키위 게임용으로 12/2 만든 잔잔한 곡(ElevenLabs Music, 직접 만듦) 중 공부에 맞는 곡.
 * 원본 work/kiwi-assets/audio-2026-12-02b/files → public/bgm/<번호>.ogg (opus 48kbps)
 * - 12/8: 오르골·칼림바처럼 기계 같은 소리 말고, 사람이 연주한 듯한 따뜻한 곡 10개를 더함
 *   (아코디언 왈츠·우쿨렐레·나무 피리·켈틱 하프·기타·바이올린 — 게임 마을 브금 느낌). 크기는 -16 LUFS 로 맞춤
 * - 설정에서 곡마다 미리 듣고 끌 수 있다 (Settings.bgmSkip)
 * - 내 음악: 폰에서 넣은 곡도 같이 섞는다 (lib/myMusic.ts → bgmSetUserTracks)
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
  // 12/8 더함: 따뜻한 연주 곡
  { id: '123', title: '라벤더 언덕 · 아코디언 왈츠', mood: 'day' },
  { id: '124', title: '해바라기 강가 · 우쿨렐레·만돌린', mood: 'day' },
  { id: '125', title: '튤립 운하 · 아코디언·피치카토', mood: 'day' },
  { id: '155', title: '라벤더 모래톱 · 아코디언·기타', mood: 'day' },
  { id: '102', title: '숲속 낮 · 나무 피리·마림바', mood: 'day' },
  { id: '141', title: '헤더 언덕 · 켈틱 하프·틴 휘슬', mood: 'day' },
  { id: '128', title: '솔숲 바위 만 · 기타·나무 피리', mood: 'day' },
  { id: '112', title: '숲속 밤 · 오카리나·마림바', mood: 'night' },
  { id: '133', title: '붉은 협곡 · 기타·피리 메아리', mood: 'night' },
  { id: '139', title: '피오르 · 바이올린·하프', mood: 'night' },
]

/** 폰에서 넣은 곡 (both = 낮·밤 다), gain = 크기 맞춤 0~1 */
export type UserTrack = { id: string; title: string; mood: 'both' | 'day' | 'night'; url: string; gain: number }
let user: UserTrack[] = []

/** 낮·밤 곡 중 끄지 않은 것 (다 껐으면 그 무리 전부) */
export function bgmPool(mood: 'day' | 'night', skip: readonly string[] = []): string[] {
  const all = [...BGM_TRACKS.filter((t) => t.mood === mood).map((t) => t.id), ...user.filter((t) => t.mood === mood || t.mood === 'both').map((t) => t.id)]
  const on = all.filter((id) => !skip.includes(id))
  return on.length ? on : all
}

let audio: HTMLAudioElement | null = null
let mode: BgmMode = 'auto'
let volume = 0.3
let muted = false
let ducked = false
let unlocked = false
let order: string[] = []
let idx = 0
let current: string | null = null
let skip: string[] = []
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
  const g = user.find((t) => t.id === current)?.gain ?? 1
  if (audio) audio.volume = Math.max(0, Math.min(1, (ducked ? volume * 0.25 : volume) * g))
}

function playNext() {
  if (off() || !unlocked || document.hidden) return
  const mood = moodNow()
  const pool = bgmPool(mood, skip)
  if (idx >= order.length || !order.every((id) => pool.includes(id))) {
    order = shuffled(pool)
    if (order[0] === current && order.length > 1) order.push(order.shift()!) // 같은 곡 연달아 안 나오게
    idx = 0
  }
  playId(order[idx++])
}

function playId(id: string) {
  current = id
  if (!audio) {
    audio = new Audio()
    audio.preload = 'auto'
    audio.onended = () => playNext()
  }
  audio.src = user.find((t) => t.id === id)?.url ?? `${BASE}bgm/${id}.ogg`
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
export function bgmConfigure(o: { mode?: BgmMode; volume?: number; muted?: boolean; skip?: string[] }) {
  const before = moodNow()
  if (o.mode) mode = o.mode
  if (o.skip) {
    skip = o.skip
    // 지금 곡을 껐으면 바로 다음 곡으로
    if (current && skip.includes(current) && !off() && unlocked) {
      order = []
      playNext()
      return
    }
  }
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

/** 설정에서 한 곡 미리 듣기 (그 곡을 지금 틀고, 끝나면 평소 차례로) */
export function bgmPlay(id: string) {
  if (off()) return
  unlocked = true
  playId(id)
}

export function bgmCurrent(): string | null {
  return current
}

export function bgmNow(): string | null {
  return BGM_TRACKS.find((t) => t.id === current)?.title ?? user.find((t) => t.id === current)?.title ?? null
}

/** 내 음악 목록이 바뀜 (지금 곡이 지워졌으면 다음 곡으로) */
export function bgmSetUserTracks(tracks: UserTrack[]) {
  user = tracks
  order = []
  if (current?.startsWith('my-') && !tracks.some((t) => t.id === current)) {
    if (audio) audio.pause()
    playNext()
  } else applyVolume()
  listeners.forEach((f) => f())
}

export function onBgmChange(f: () => void): () => void {
  listeners.add(f)
  return () => listeners.delete(f)
}
