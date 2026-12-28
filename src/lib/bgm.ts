/*
 * 배경음악: 키위 게임용으로 12/2 만든 잔잔한 곡(ElevenLabs Music, 직접 만듦) 중 공부에 맞는 곡.
 * 원본 work/kiwi-assets/audio-2026-12-02b/files → public/bgm/<번호>.ogg (opus 48kbps)
 * - 12/8: 오르골·칼림바처럼 기계 같은 소리 말고, 사람이 연주한 듯한 따뜻한 곡 10개를 더함
 *   (아코디언 왈츠·우쿨렐레·나무 피리·켈틱 하프·기타·바이올린 — 게임 마을 브금 느낌). 크기는 -16 LUFS 로 맞춤
 * - 설정에서 곡마다 미리 듣고 끌 수 있다 (Settings.bgmSkip)
 * - 내 음악: 폰에서 넣은 곡도 같이 섞는다 (lib/myMusic.ts → bgmSetUserTracks)
 * - 자동: 낮(6~21시)엔 낮 곡, 밤엔 밤 곡을 섞어서 차례로
 * - 앱을 내리면 멈추고, 발음을 읽는 동안엔 소리를 줄인다 (bgmDuck) — 「크기 고정」(Settings.bgmSteady)이면 안 줄인다 (12/11)
 * - 처음 화면을 누를 때부터 튼다 (브라우저·웹뷰는 누르기 전엔 소리를 못 냄)
 * - 「소리 끄기」(muted)면 같이 멈춘다
 * - 12/8 틀 곡 정하는 방식 둘: 시간대 자동(auto: 낮·밤 곡 중 끄지 않은 곡) · 직접 고르기(pick: 고른 곡만, 시간 상관없음)
 *   day·night(낮 곡만·밤 곡만)는 예전 설정이 남아 있을 때만 쓴다
 */
const BASE = import.meta.env?.BASE_URL ?? '/'

export type BgmMode = 'auto' | 'pick' | 'day' | 'night' | 'off'
export const BGM_TRACKS: { id: string; title: string; mood: 'day' | 'night' }[] = [
  { id: '303', title: '집중 쉬는 시간, 우쿨렐레', mood: 'day' },
  { id: '302', title: '편지 읽기, 오르골', mood: 'day' },
  { id: '101', title: '바닷가 낮, 칼림바', mood: 'day' },
  { id: '104', title: '가을 호숫가, 기타', mood: 'day' },
  { id: '131', title: '은행나무 강가, 피아노, 가야금', mood: 'day' },
  { id: '135', title: '수국 연못, 빗방울 피아노', mood: 'day' },
  { id: '111', title: '바닷가 밤, 오르골', mood: 'night' },
  { id: '304', title: '잠자리 자장가, 하프', mood: 'night' },
  { id: '114', title: '가을 호숫가 밤, 첼로', mood: 'night' },
  // 12/8 더함: 따뜻한 연주 곡
  { id: '123', title: '라벤더 언덕, 아코디언 왈츠', mood: 'day' },
  { id: '124', title: '해바라기 강가, 우쿨렐레, 만돌린', mood: 'day' },
  { id: '125', title: '튤립 운하, 아코디언, 피치카토', mood: 'day' },
  { id: '155', title: '라벤더 모래톱, 아코디언, 기타', mood: 'day' },
  { id: '102', title: '숲속 낮, 나무 피리, 마림바', mood: 'day' },
  { id: '141', title: '헤더 언덕, 켈틱 하프, 틴 휘슬', mood: 'day' },
  { id: '128', title: '솔숲 바위 만, 기타, 나무 피리', mood: 'day' },
  { id: '112', title: '숲속 밤, 오카리나, 마림바', mood: 'night' },
  { id: '133', title: '붉은 협곡, 기타, 피리 메아리', mood: 'night' },
  { id: '139', title: '피오르, 바이올린, 하프', mood: 'night' },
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

/** 지금 있는 곡 전부 (기본 곡 + 내 음악) */
export function bgmAllIds(): string[] {
  return [...BGM_TRACKS.map((t) => t.id), ...user.map((t) => t.id)]
}

/** 직접 고르기: 고른 곡 중 지금 있는 것 (지운 내 음악은 빠짐). 하나도 없으면 시간대 자동으로 */
export function bgmPickPool(pick: readonly string[], fallbackMood: 'day' | 'night', skip: readonly string[] = []): string[] {
  const all = bgmAllIds()
  const on = pick.filter((id) => all.includes(id))
  return on.length ? on : bgmPool(fallbackMood, skip)
}

/** 시간으로 낮·밤 (6~21시 낮) */
export const moodAt = (h = new Date().getHours()): 'day' | 'night' => (h >= 21 || h < 6 ? 'night' : 'day')

/** 방식·설정으로 틀 곡 목록 (앱 배경음악·듣기 모드 서비스가 같이 씀) */
export function bgmPoolFor(o: { mode?: BgmMode; skip?: readonly string[]; pick?: readonly string[]; hour?: number }): string[] {
  const m = o.mode ?? 'auto'
  if (m === 'pick') return bgmPickPool(o.pick ?? [], moodAt(o.hour), o.skip)
  return bgmPool(m === 'day' || m === 'night' ? m : moodAt(o.hour), o.skip)
}

let audio: HTMLAudioElement | null = null
let mode: BgmMode = 'auto'
let volume = 0.3
let muted = false
let ducked = false
let steady = false
let unlocked = false
let order: string[] = []
let idx = 0
let current: string | null = null
let skip: string[] = []
let pick: string[] = []
/** D8: 연달아 못 연 곡 수. 틀 곡을 한 바퀴 다 못 열면 멈춘다 (오프라인 웹 등에서 무한히 넘기지 않게) */
let errs = 0
const listeners = new Set<() => void>()

/** 지금 틀 곡 무리를 가르는 열쇠: 직접 고르기는 하나, 나머지는 낮·밤 (바뀌면 차례를 새로 섞는다) */
const moodNow = (): string => (mode === 'pick' ? 'pick' : mode === 'day' || mode === 'night' ? mode : moodAt())
// 녹음하는 화면(사진 보고 말하기)이 떠 있는 동안: 다른 곳이 설정을 다시 적용해 음소거를 풀어도 틀지 않는다 (12/25).
// muted 를 쓰면 라디오를 멈출 때(radioPlayer 의 holdOthers) 설정대로 되돌리며 풀려서, 배경음악이 녹음에 섞였다
let quiet = false
const off = () => mode === 'off' || muted || quiet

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
  if (audio) audio.volume = Math.max(0, Math.min(1, (ducked && !steady ? volume * 0.25 : volume) * g))
}

/** 지금 곡이 틀 곡에 없는 곡을 미리 듣는 것인가 (bgmPlay). 이때만 설정을 저장해도 끊지 않는다 */
let preview = false

function playNext() {
  if (off() || !unlocked || document.hidden) return
  const pool = bgmPoolFor({ mode, skip, pick })
  if (idx >= order.length || !order.every((id) => pool.includes(id))) {
    order = shuffled(pool)
    if (order[0] === current && order.length > 1) order.push(order.shift()!) // 같은 곡 연달아 안 나오게
    idx = 0
  }
  preview = false
  playId(order[idx++])
}

let unlockDone: (() => void) | null = null

function playId(id: string) {
  current = id
  if (!audio) {
    audio = new Audio()
    audio.preload = 'auto'
    audio.onended = () => playNext()
    // D8: 곡을 못 열면 ended 가 안 와서 멈춰 버렸다. 다음 곡으로 넘기되, 틀 곡을 다 한 번씩 못 열었으면 그만
    audio.onerror = () => {
      if (!audio?.getAttribute('src')) return // 일부러 비운 경우
      const limit = Math.max(1, bgmPoolFor({ mode, skip, pick }).length)
      if (++errs >= limit) return
      playNext()
    }
    audio.onplaying = () => {
      errs = 0
      unlockDone?.()
    }
  }
  audio.src = user.find((t) => t.id === id)?.url ?? `${BASE}bgm/${id}.ogg`
  applyVolume()
  void audio.play().catch(() => {})
  listeners.forEach((f) => f())
}

function resume() {
  if (off() || !unlocked || document.hidden) return
  const broken = !!audio?.error
  errs = 0 // 앞으로 올 때·설정을 바꿀 때마다 다시 한 바퀴까지는 시도한다
  // 못 연 곡은 다시 틀어도 새로 받지 않는다: 다음 곡으로 (12/28: 인터넷이 돌아와도 음악이 안 나왔다)
  if (broken) playNext()
  else if (audio?.src && audio.paused && !audio.ended) void audio.play().catch(() => {})
  else if (!audio?.src || audio.ended) playNext()
}

/** 앱이 다시 앞으로 올 때 음악을 다시 틀기 전에 할 일 (위젯에서 바꾼 켜고 끄기를 먼저 맞춘다, App.tsx) */
let resumeGate: (() => Promise<unknown>) | null = null
export function setBgmResumeGate(f: () => Promise<unknown>) {
  resumeGate = f
}

/** 앱 시작 때 한 번: 첫 누름에 틀기, 앱을 내리면 멈추기 */
export function bgmInit() {
  // 첫 누름의 play() 가 거절되는 브라우저가 있다(pointerdown 은 누름으로 안 쳐 주는 경우). 소리가 실제로 날 때까지 다음 누름에도 다시 해 본다 (12/28)
  let tried = 0
  const unlock = () => {
    // 한 번 누르면 신호가 둘 온다. 못 여는 곡을 누를 때마다 넘기지 않게 3초에 한 번만
    // 막는 것은 못 여는 곡뿐이다. 누름이 거절되어 멈춰 있는 곡은 같은 누름의 다음 신호에 바로 다시 튼다
    if (unlocked && audio?.error && Date.now() - tried < 3000) return
    tried = Date.now()
    unlocked = true
    resume()
  }
  const evs = ['pointerdown', 'pointerup', 'keydown'] as const
  evs.forEach((e) => document.addEventListener(e, unlock))
  unlockDone = () => {
    evs.forEach((e) => document.removeEventListener(e, unlock))
    unlockDone = null
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) audio?.pause()
    else if (resumeGate) void resumeGate().catch(() => {}).finally(resume)
    else resume()
  })
}

/** 설정 적용 (앱 시작·설정 저장·소리 끄기) */
export function bgmConfigure(o: { mode?: BgmMode; volume?: number; muted?: boolean; skip?: string[]; pick?: string[]; steady?: boolean }) {
  const before = moodNow()
  // 값을 다 받은 뒤에 곡을 바꾼다 (12/28 Duet D9: 곡이 바뀌면 바로 돌아가서, 같이 온 크기와 소리 끔이 빠졌다)
  if (o.steady !== undefined) steady = o.steady
  if (o.mode) mode = o.mode
  if (o.pick) pick = o.pick
  if (o.skip) skip = o.skip
  if (o.volume !== undefined) volume = o.volume
  if (o.muted !== undefined) muted = o.muted
  if (off()) {
    if (mode === 'off') preview = false
    audio?.pause()
    return
  }
  applyVolume()
  // 미리 듣던 곡을 틀 곡에 넣었으면 그때부터는 보통 곡이다
  if (current && bgmPoolFor({ mode, skip, pick }).includes(current)) preview = false
  // 지금 곡이 틀 곡에 없으면 바로 다음 곡으로 (소리를 끈 동안 빠졌어도, 12/28). 설정에서 미리 듣는 곡은 끊지 않는다
  const dropped = !!current && !preview && !bgmPoolFor({ mode, skip, pick }).includes(current)
  if (moodNow() !== before || (dropped && unlocked)) {
    order = []
    playNext()
  } else resume()
}

/** 이 화면에 있는 동안은 설정과 상관없이 끈다 (녹음). 풀면 설정대로: 소리 끄기나 라디오가 잡아 둔 동안이면 그대로 꺼져 있다 */
export function bgmQuiet(on: boolean) {
  quiet = on
  if (on) audio?.pause()
  else resume()
}

/** 발음을 읽는 동안 소리 줄이기 */
export function bgmDuck(on: boolean) {
  ducked = on
  applyVolume()
}

export function bgmNext() {
  errs = 0
  playNext()
}

/** 설정에서 한 곡 미리 듣기 (그 곡을 지금 틀고, 끝나면 평소 차례로) */
export function bgmPlay(id: string) {
  if (off()) return
  unlocked = true
  errs = 0
  preview = !bgmPoolFor({ mode, skip, pick }).includes(id)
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
    if (audio) {
      audio.pause()
      // D8: 지운 곡 주소가 남아 있으면 나중에 resume() 이 그 주소로 틀다 조용히 실패한다
      audio.removeAttribute('src')
    }
    current = null
    playNext()
  } else applyVolume()
  listeners.forEach((f) => f())
}

export function onBgmChange(f: () => void): () => void {
  listeners.add(f)
  return () => listeners.delete(f)
}
