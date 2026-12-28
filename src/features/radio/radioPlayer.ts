import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { bgmConfigure } from '@/lib/bgm'
import { applyAudioSettings } from '@/lib/audioSettings'
import { getSettings } from '@/srs/session'
import { nativeListen, playerPause, playerState } from '@/native/listenPlayer'
import { audioRemote, categoryOf, loadCatalog, sortEpisodes, thumbAsset, thumbUrl, type Episode } from './episodes'
import { getRadioPrefs, markDone, mergeNativePos, nearEnd, radioPositions, resumeOf, savePos, setRadioPrefs } from './radioStore'
import { canDownload, downloadEpisode, localFile, touchFile } from './radioFiles'
import { queueAfter } from './shelf'

/*
 * 라디오 재생 엔진 (화면과 따로 산다 — 라디오 화면을 나갔다 와도 같은 소리를 이어서 보여 준다).
 * - 안드로이드 새 앱: 재생 서비스(RadioPlayer 플러그인, feat/android-radio 의 RadioService.java)가 튼다.
 *   화면을 꺼도·앱을 나가도 계속, 잠금 화면·알림·이어폰 단추로 멈춤 · 15초 뒤로 · 30초 앞으로.
 * - 웹·옛 앱: <audio> 로 튼다. 브라우저(PWA)는 Media Session 으로 잠금 화면 조작과 제목·썸네일을 보여 준다.
 * 트는 동안 앱 배경음악은 끄고(겹치지 않게), 멈추면 설정대로 되돌린다. 단어 듣기 모드가 읽고 있으면 멈춘다.
 */
export const RADIO_SPEEDS = [0.75, 0.9, 1, 1.15, 1.25, 1.5]
export const speedText = (s: number) => `${s === 1 ? '1.0' : String(s)}×`

export interface RadioState {
  id: string | null
  pos: number
  dur: number
  playing: boolean
  /** 불러오는 중 · 끊겨서 기다리는 중 */
  loading: boolean
  ended: boolean
  speed: number
  error: string | null
  /** 받아 둔 파일로 트는 중 */
  local: boolean
  /** 틀기 전에 음성을 받는 중이면 받은 정도 0~1 (안드로이드, 12/14) */
  fetch?: number | null
}

interface NativeState {
  id: string
  pos: number
  dur: number
  playing: boolean
  ended: boolean
  alive: boolean
  buffering?: boolean
  error?: string
  /** 서비스가 마지막으로 자리를 적은 때 (ms) */
  at?: number
  /** state() 만: 앱이 꺼진 사이 서비스가 튼 회차마다의 자리 (위젯 ⏭ 로 넘긴 회차 포함) */
  recent?: { id: string; pos: number; dur: number; ended: boolean; at: number }[]
  /** 서비스가 음성을 받는 중이면 0~1, 아니면 -1 (위젯으로 안 받은 회차를 틀 때, 12/15) */
  fetch?: number
}

interface RadioPlugin {
  load(o: { id: string; src: string; pos: number; speed: number; title: string; sub: string; art: string; play: boolean; bytes: number }): Promise<void>
  play(): Promise<void>
  pause(): Promise<void>
  seek(o: { pos: number }): Promise<void>
  speed(o: { speed: number }): Promise<void>
  state(): Promise<NativeState>
  /** 이 회차가 끝나면 이어서 틀 회차들. auto 가 false 면 끝나고 멈춘다 (⏭ 는 그래도 이 차례로) */
  queue(o: { ids: string; auto: boolean }): Promise<void>
  /** 라디오 위젯에 보여 줄 「이어 들을 회차」 */
  widget(o: { json: string }): Promise<void>
  addListener(e: 'state', f: (s: NativeState) => void): Promise<PluginListenerHandle>
}
const Native = registerPlugin<RadioPlugin>('RadioPlayer')

/** 재생 서비스가 있는 앱인가 (feat/android-radio 이후 APK) */
export const nativeRadio = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('RadioPlayer')

let st: RadioState = { id: null, pos: 0, dur: 0, playing: false, loading: false, ended: false, speed: 1, error: null, local: false }
let cur: Episode | null = null
const subs = new Set<(s: RadioState) => void>()

function emit(p: Partial<RadioState>) {
  st = { ...st, ...p }
  subs.forEach((f) => f(st))
}

export const radioState = () => st
export const currentEpisode = () => cur

export function onRadio(f: (s: RadioState) => void): () => void {
  subs.add(f)
  return () => subs.delete(f)
}

/* ---------- 배경음악 · 단어 듣기와 겹치지 않게 ---------- */

let bgmHeld = false
function holdOthers(on: boolean) {
  if (on) {
    if (nativeListen()) void playerPause()
    // 이미 잡아 둔 뒤에도 매번 끈다 (12/14 R3: 홈으로 돌아오거나 설정을 저장하면 배경음악이 다시 켜져 라디오와 겹쳤다)
    bgmHeld = true
    bgmConfigure({ muted: true })
  } else if (bgmHeld) {
    bgmHeld = false
    // 듣기 모드가 읽는 중이면 되돌리지 않는다 (12/14 R4: 듣기 모드가 라디오를 멈추게 하면 앱 배경음악이 켜져 듣기 서비스 소리와 겹쳤다)
    void (async () => {
      if (nativeListen() && (await playerState().catch(() => null))?.playing) return
      const s = await getSettings()
      // 설정을 읽는 사이 라디오를 다시 틀었으면 그대로 둔다 (12/28 Duet D7: 배경음악이 라디오와 같이 나왔다)
      if (!bgmHeld) applyAudioSettings(s)
    })()
  }
}
/** 음성을 받는 동안 설정을 저장하면 잡아 둔 표시 없이 배경음악만 꺼진다. 그때 멈추거나 실패해도 되돌린다 (12/27 코덱스 검토) */
function giveBack() {
  bgmHeld = true
  holdOthers(false)
}
// 앱을 다시 열 때 배경음악이 저절로 다시 켜지지 않게 (라디오를 트는 중이면)
if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return
    // 음성을 받는 중이면 아직 잡아 두기 전일 수 있다: 여기서 잡아 둬야 멈출 때 배경음악이 돌아온다 (12/27)
    if (st.playing) {
      bgmHeld = true
      setTimeout(() => bgmConfigure({ muted: true }), 0)
    }
    // 화면을 꺼 둔 사이 서비스가 이어서 튼 회차들을 맞춘다 (12/25)
    void syncRadioFromNative()
  })

/* ---------- 자리 저장 ---------- */

let lastSave = 0
function keep(pos: number, dur: number, force = false) {
  if (!cur) return
  const now = Date.now()
  if (!force && now - lastSave < 1000) return
  lastSave = now
  void savePos(cur.id, pos, dur, force)
  if (force) void tellWidget()
}

/* ---------- 웹: <audio> ---------- */

let audio: HTMLAudioElement | null = null
let pendingSeek: number | null = null
const fin = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0)

function el(): HTMLAudioElement {
  if (audio) return audio
  const a = new Audio()
  a.preload = 'metadata'
  a.addEventListener('loadedmetadata', () => {
    emit({ dur: fin(a.duration) || cur?.durationSec || 0 })
    if (pendingSeek != null) {
      a.currentTime = pendingSeek
      pendingSeek = null
    }
  })
  a.addEventListener('timeupdate', () => {
    if (pendingSeek != null) return
    emit({ pos: a.currentTime })
    keep(a.currentTime, st.dur)
    mediaPosition()
  })
  a.addEventListener('play', () => {
    emit({ playing: true, ended: false, error: null })
    holdOthers(true)
    mediaState()
  })
  a.addEventListener('playing', () => emit({ loading: false }))
  a.addEventListener('waiting', () => emit({ loading: true }))
  a.addEventListener('canplay', () => emit({ loading: false }))
  a.addEventListener('pause', () => {
    emit({ playing: false })
    if (!a.ended) keep(a.currentTime, st.dur, true)
    // 끝까지 들어 멈춘 것이면 다음 회차를 이어 틀지 정한 뒤에 푼다 (12/28: 회차가 바뀔 때마다 배경음악이 잠깐 났다)
    if (!a.ended || !cur) holdOthers(false)
    mediaState()
  })
  a.addEventListener('ended', () => {
    emit({ playing: false, ended: true, pos: st.dur })
    if (cur) void playNext(cur)
    else holdOthers(false)
    mediaState()
  })
  a.addEventListener('error', () => {
    if (!a.src || a.src === location.href) return
    emit({ playing: false, loading: false, error: '음성을 불러오지 못했어요. 인터넷 연결을 확인하거나, 와이파이에서 받아 두세요.' })
    holdOthers(false)
  })
  audio = a
  return a
}

/* ---------- 안드로이드 재생 서비스 ---------- */

let nativeSub: Promise<PluginListenerHandle> | null = null
function listenNative() {
  nativeSub ??= Native.addListener('state', (s) => applyNative(s))
}

/** 막 옮긴 자리: 서비스가 옮기기 전에 보낸 옛 자리 신호가 뒤늦게 와도 화면이 되돌아가지 않게 (2초) */
let seekGuard: { pos: number; until: number } | null = null

/** 서비스가 다른 회차를 틀고 있으면(위젯 ⏭ · 앱을 다시 열 때) 그 회차를 붙잡는다 */
let adopting = ''
async function adoptNative(s: NativeState): Promise<void> {
  if (!s.alive || !s.id || adopting === s.id || cur?.id === s.id) return
  adopting = s.id
  try {
    // 빠르기도 같이: 앱을 다시 열면 화면은 1.0× 인데 서비스는 고른 빠르기로 틀고 있었다 (12/25)
    const [c, prefs] = await Promise.all([loadCatalog(), getRadioPrefs()])
    const ep = c.episodes.find((e) => e.id === s.id)
    if (!ep) return
    // 앞 회차는 서비스가 이미 자리를 적어 두었다 (posMap → 다음에 열 때 recent 로)
    cur = ep
    emit({ id: ep.id, pos: s.pos, dur: s.dur || ep.durationSec, playing: s.playing, ended: s.ended, loading: !!s.buffering, speed: prefs.speed, error: null })
    holdOthers(s.playing)
    void tellWidget()
    void tellQueue()
  } finally {
    adopting = ''
  }
}

function applyNative(s: NativeState) {
  if (!cur || s.id !== cur.id) {
    // 새 회차를 받는 동안 서비스는 앞 회차를 쥐고 있다 — 그 신호로 화면을 앞 회차로 되돌리지 않는다
    if (!fetchingId) void adoptNative(s)
    return
  }
  if (seekGuard) {
    if (Date.now() < seekGuard.until && Math.abs(s.pos - seekGuard.pos) > 3) s = { ...s, pos: st.pos }
    else seekGuard = null
  }
  const wasPlaying = st.playing
  emit({
    pos: s.pos,
    dur: s.dur || st.dur,
    playing: s.playing,
    loading: !!s.buffering,
    ended: s.ended,
    error: s.error ? '음성을 불러오지 못했어요. 인터넷 연결을 확인하거나, 와이파이에서 받아 두세요.' : null,
    // 서비스가 받는 중이면 그 % (앱이 받는 중이면 앱 쪽 % 를 그대로)
    ...(fetchingId ? {} : { fetch: s.fetch != null && s.fetch >= 0 ? s.fetch : null }),
  })
  if (s.ended) {
    void markDone(cur.id, s.dur || st.dur).then(tellWidget)
    // 서비스가 곧 다음 회차를 튼다 → 그사이 배경음악을 켜지 않는다 (켜면 오디오 포커스를 빼앗아 다음 회차가 멈춘다)
    if (!goesOn) holdOthers(false)
    return
  }
  keep(s.pos, s.dur || st.dur, wasPlaying && !s.playing)
  if (s.playing !== wasPlaying) holdOthers(s.playing)
}

/** 앱을 열 때: 화면을 꺼 둔 채 들은 자리를 받아 오고, 서비스가 트는 중이면 그 회차를 붙잡는다 */
export async function syncRadioFromNative(): Promise<void> {
  if (!nativeRadio()) return
  listenNative()
  try {
    const s = await Native.state()
    // 회차마다 서비스가 들은 자리 (앱보다 최근 것만 받아들인다)
    for (const r of s.recent ?? []) if (r.id && (r.pos > 0 || r.ended)) await mergeNativePos(r.id, r.ended ? r.dur : r.pos, r.dur, r.at || Date.now())
    void tellQueue(s.id)
    if (!s.id) return
    if (s.pos > 0) await mergeNativePos(s.id, s.pos, s.dur, s.at ?? Date.now())
    // 새 회차를 받는 동안 서비스는 앞 회차를 쥐고 있다 → 그사이 앱을 다시 열어도 화면을 앞 회차로 되돌리지 않는다 (applyNative 와 같은 까닭, 12/26)
    if (!fetchingId) await adoptNative(s)
  } catch {
    // 옛 앱이면 조용히
  }
}

/* ---------- 여는 · 트는 · 멈추는 ---------- */

/** 가장 마지막 nativeLoad 만 서비스에 넘긴다 (받는 사이 다른 회차를 열었을 때) */
let loadSeq = 0
/** 받고 있는 회차. 그동안 서비스는 앞 회차를 쥐고 있다 → 그 신호로 화면이 앞 회차로 돌아가지 않게 (applyNative) */
let fetchingId = ''
/** 다 받으면 틀까 (받는 사이 ▶ 를 누르면 켜지고, 멈추거나 화면을 나가면 꺼진다) */
let wantPlay = false
/** 받는 사이 옮긴 자리 (다 받으면 거기부터 튼다 — 그동안 서비스에 보내면 앞 회차가 옮겨진다) */
let wantPos: number | null = null

/**
 * 재생 서비스에 회차를 넘긴다.
 * 12/14 폰: 인터넷으로 바로 틀면(ogg/opus 스트림) 안드로이드 재생기가 자리 이동을 못 한다 — 15초 · 30초 · 목차 · 시크바를 눌러도
 * 안 넘어가고, 이어 듣기도 0:00 부터 나왔다. 받아 둔 파일은 된다 → 아직 안 받은 회차는 먼저 받아서(5~11MB) 그 파일로 튼다.
 * 받기에 실패하면 예전처럼 인터넷으로 튼다 (그땐 이동이 안 된다)
 */
async function nativeLoad(ep: Episode, pos: number, play: boolean): Promise<void> {
  const my = ++loadSeq
  wantPlay = play
  wantPos = null
  fetchingId = ''
  const c = await loadCatalog()
  let file = await localFile(ep)
  if (!file && canDownload()) {
    fetchingId = ep.id
    emit({ loading: true, fetch: 0 })
    // 앞 회차가 트는 중이면 받는 동안 멈춘다 (서비스가 죽어 있으면 깨우지 않는다)
    void Native.state()
      .then((s) => (s.alive && s.playing ? Native.pause() : undefined))
      .catch(() => {})
    try {
      await downloadEpisode(ep, c.audioBase, (r) => my === loadSeq && emit({ fetch: r }))
      file = await localFile(ep)
    } catch {
      // 못 받으면 인터넷으로 튼다
    }
    // 그사이 다른 회차를 열었으면 그쪽이 맡는다
    if (my !== loadSeq) return
    fetchingId = ''
    emit({ fetch: null })
  }
  const cat = categoryOf(c, ep.category)
  emit({ local: !!file })
  if (file) void touchFile(ep.id)
  // 받기에 실패해 인터넷 주소를 넘겨도 서비스가 먼저 받아서 튼다 (bytes 로 다 받았는지 본다)
  await Native.load({ id: ep.id, src: file ? file.path : audioRemote(ep, c.audioBase), pos: wantPos ?? pos, speed: st.speed, title: ep.title, sub: `${cat.icon} ${cat.label}, 발목 잡히지마! 라디오`, art: thumbAsset(ep), play: wantPlay, bytes: ep.bytes ?? 0 })
  void tellQueue()
}

/* ---------- 이어 틀기 (12/25) ---------- */

/** 서비스가 다음 회차를 이어서 틀 참인가 (이어 틀기가 켜져 있고 남은 회차가 있다) */
let goesOn = false
/**
 * 서비스에 넘기는 차례의 길이. 스무 편이면 대여섯 시간이 넘는다(회차 평균 22분). 더 늘리지 않는다:
 * 서비스는 이어 튼 회차를 받아 두기만 하고 지우지 못하고, 들은 자리도 30편까지만 적는다 (RadioService.putPos)
 */
const QUEUE_MAX = 20

/**
 * 이 회차 다음에 틀 차례를 재생 서비스에 넘긴다. 화면이 꺼져 있으면 앱 쪽 코드는 늦거나 멈춰서, 다음 회차로 넘어가는 일은 서비스가 직접 한다.
 * 회차가 바뀌거나 「이어 틀기」를 바꿀 때마다 부른다
 */
export async function tellQueue(id = cur?.id ?? ''): Promise<void> {
  if (!nativeRadio()) return
  const [c, m, { autoNext }] = await Promise.all([loadCatalog(), radioPositions(), getRadioPrefs()])
  const ids = queueAfter(c.episodes, m, id).slice(0, QUEUE_MAX).map((e) => e.id)
  goesOn = autoNext && ids.length > 0
  // 옛 앱에는 이 함수가 없다 → 조용히
  await Native.queue({ ids: JSON.stringify(ids), auto: autoNext }).catch(() => {
    goesOn = false
  })
}

/** 웹: 끝난 회차를 적고, 켜져 있으면 다음 회차를 튼다. 틀 것이 없을 때만 배경음악을 되돌린다 */
async function playNext(done: Episode): Promise<void> {
  // 다음 회차를 틀지 못하면 어느 길로 나가든 다른 소리를 풀어 준다
  let going = false
  try {
    await markDone(done.id, st.dur)
    const [c, m, { autoNext }] = await Promise.all([loadCatalog(), radioPositions(), getRadioPrefs()])
    // 그사이 다른 회차를 열었거나 다시 틀었으면 그대로 둔다
    if (cur !== done || !st.ended) return
    const next = autoNext ? queueAfter(c.episodes, m, done.id)[0] : undefined
    if (next) {
      await openEpisode(next, { autoplay: true })
      going = true
    }
  } finally {
    if (!going && !st.playing) holdOthers(false)
  }
}

/** 회차 열기. at 이 없으면 저장된 자리부터 (다 들은 회차는 처음부터) */
export async function openEpisode(ep: Episode, o: { at?: number; autoplay?: boolean } = {}): Promise<void> {
  const prefs = await getRadioPrefs()
  const m = await radioPositions()
  const saved = m[ep.id]
  // 다 들은 적 있는 회차도 다시 듣다 멈춘 자리가 있으면 거기부터 (12/14 R1: done 표시는 한 번 켜지면 안 꺼져서, 「이어서 듣기 5:00」을 눌러도
  // 0:00 부터 틀고 저장 자리까지 0 으로 덮었다). 끝까지 들으면 markDone 이 자리를 0 으로 돌려 처음부터 튼다
  const at = o.at ?? (saved && !nearEnd(saved.pos, saved.dur || ep.durationSec) ? saved.pos : 0)
  if (cur?.id === ep.id && !st.error) {
    if (o.at !== undefined) radioSeek(o.at)
    if (o.autoplay) radioPlay()
    return
  }
  // 다른 회차를 틀던 중이면 그 자리를 적고 바꾼다
  if (cur && st.pos > 0 && !st.ended) keep(st.pos, st.dur, true)
  cur = ep
  const c = await loadCatalog()
  const file = await localFile(ep)
  const src = file ? (nativeRadio() ? file.path : file.url) : audioRemote(ep, c.audioBase)
  if (file && !nativeRadio()) void touchFile(ep.id)
  // 폰에서 바로 틀려고 연 회차는 처음부터 트는 중으로 둔다: 음성을 받는 동안 단추가 ▶ 로 보여서, 멈추려고 눌러도 재생 요청이 됐다 (12/26 코덱스 검토).
  // 웹은 아래 radioPlay 가 곧바로 트는 중으로 바꾼다
  emit({ id: ep.id, pos: at, dur: saved?.dur || ep.durationSec, playing: nativeRadio() && !!o.autoplay, loading: true, ended: false, speed: prefs.speed, error: null, local: !!file })
  mediaMeta(ep, categoryOf(c, ep.category).label)
  if (nativeRadio()) {
    listenNative()
    if (audio) {
      audio.pause()
      audio.removeAttribute('src')
    }
    try {
      await nativeLoad(ep, at, !!o.autoplay)
      if (o.autoplay && wantPlay) holdOthers(true)
    } catch {
      emit({ playing: false, loading: false, error: '재생을 시작하지 못했어요. 재생 단추를 다시 눌러 보세요.' })
      if (o.autoplay && cur === ep) giveBack()
    }
    return
  }
  const a = el()
  pendingSeek = at > 0 ? at : null
  a.src = src
  a.defaultPlaybackRate = prefs.speed
  a.playbackRate = prefs.speed
  if (o.autoplay) radioPlay()
  else a.load()
}

export function radioPlay() {
  if (!cur) return
  // 불러오기에 실패한 뒤의 재생 단추는 그 자리부터 다시 불러온다 (12/14 R2: 인터넷을 켜고 눌러도 반응이 없었다)
  if (st.error) {
    void openEpisode(cur, { at: st.pos, autoplay: true })
    return
  }
  if (st.ended) radioSeek(0)
  if (nativeRadio()) {
    const ep = cur
    const at = st.ended ? 0 : st.pos
    emit({ playing: true, ended: false })
    holdOthers(true)
    // 음성을 받는 중이면 다 받은 뒤 틀게만 해 둔다 (다시 넘기면 받기부터 새로 걸었다)
    if (fetchingId === ep.id) {
      wantPlay = true
      return
    }
    // 서비스가 오래 멈춰 있다 끝났으면 이 회차를 그 자리부터 다시 넘긴다
    void Native.state()
      .then((s) => (s.alive && s.id === ep.id ? Native.play() : nativeLoad(ep, at, true)))
      .catch(() => emit({ playing: false }))
    return
  }
  const a = el()
  a.playbackRate = st.speed
  void a.play().catch(() => {
    emit({ playing: false, loading: false })
    // 틀지 못했으면(자동 재생 막힘) 줄여 둔 다른 소리를 풀어 준다: play 도 pause 도 오지 않아 배경음악이 꺼진 채 남았다 (12/28)
    if (a.paused) holdOthers(false)
  })
}

/** keepBgmOff: 듣기 모드가 곧 이어서 읽을 때 (안드로이드). 앱 배경음악을 되돌리지 않는다 */
export function radioPause(keepBgmOff = false) {
  if (!cur) return
  // 음성을 받는 중이면 다 받아도 틀지 않는다
  wantPlay = false
  if (nativeRadio()) {
    const waiting = st.loading
    emit({ playing: false })
    keep(st.pos, st.dur, true)
    if (keepBgmOff) bgmHeld = false
    else if (waiting) giveBack()
    holdOthers(false)
    void Native.pause().catch(() => {})
    return
  }
  audio?.pause()
}

export const radioToggle = () => (st.playing ? radioPause() : radioPlay())

export function radioSeek(t: number) {
  if (!cur) return
  const dur = st.dur || cur.durationSec
  const pos = Math.max(0, Math.min(dur > 0 ? dur - 0.5 : t, t))
  emit({ pos, ended: false })
  keep(pos, dur, true)
  if (nativeRadio()) {
    // 음성을 받는 중이면 자리만 적어 둔다 (다 받으면 거기부터)
    if (fetchingId === cur.id) {
      wantPos = pos
      return
    }
    // 트는 중이어도 서비스로 바로 보낸다 (서비스가 쉬다 끝났으면 다음 ▶ 가 이 자리부터 다시 넘김)
    seekGuard = { pos, until: Date.now() + 2000 }
    void Native.seek({ pos }).catch(() => {})
    return
  }
  const a = el()
  if (a.readyState >= 1) a.currentTime = pos
  else pendingSeek = pos
  mediaPosition()
}

export const radioSkip = (d: number) => radioSeek(st.pos + d)

export async function radioSpeed(s: number) {
  emit({ speed: s })
  await setRadioPrefs({ speed: s })
  if (nativeRadio()) {
    void Native.speed({ speed: s }).catch(() => {})
    return
  }
  if (audio) {
    audio.defaultPlaybackRate = s
    audio.playbackRate = s
  }
  mediaPosition()
}

/* ---------- 위젯 (안드로이드): 이어 들을 회차 ---------- */

/** 회차를 잇달아 바꿀 때 먼저 부른 쪽이 늦게 끝나도 옛 회차를 덮어쓰지 않게 */
let widgetSeq = 0

export async function tellWidget(): Promise<void> {
  if (!nativeRadio()) return
  const my = ++widgetSeq
  try {
    const c = await loadCatalog()
    const m = await radioPositions()
    // 트는 중이면 그 회차가 먼저 (12/25: 막 틀기 시작한 회차는 20초 전이라 위젯에 앞서 듣다 만 회차가 보였다)
    const r = cur && st.playing ? { ep: cur, p: { pos: st.pos, dur: st.dur, heard: st.pos, at: Date.now() } } : resumeOf(m, c.episodes)
    if (!r) {
      const next = sortEpisodes(c.episodes).find((e) => !m[e.id]?.done)
      if (my !== widgetSeq) return
      await Native.widget({ json: JSON.stringify({ id: '', count: c.episodes.length, next: next?.title ?? '' }) })
      return
    }
    const cat = categoryOf(c, r.ep.category)
    const file = await localFile(r.ep)
    const { speed } = await getRadioPrefs()
    if (my !== widgetSeq) return
    // src · sub · speed: 위젯 ▶ 가 앱 없이 재생 서비스로 바로 튼다
    await Native.widget({
      json: JSON.stringify({
        id: r.ep.id,
        title: r.ep.title,
        cat: `${cat.icon} ${cat.label}`,
        sub: `${cat.icon} ${cat.label}, 발목 잡히지마! 라디오`,
        lang: r.ep.lang,
        thumb: thumbAsset(r.ep),
        src: file ? file.path : audioRemote(r.ep, c.audioBase),
        bytes: r.ep.bytes ?? 0,
        pos: Math.round(r.p.pos),
        dur: Math.round(r.p.dur || r.ep.durationSec),
        speed,
        at: r.p.at,
        count: c.episodes.length,
      }),
    })
  } catch {
    // 옛 앱이면 조용히
  }
}

/* ---------- Media Session (브라우저 · PWA 의 잠금 화면) ---------- */

let handlersSet = false
function mediaMeta(ep: Episode, cat: string) {
  if (nativeRadio() || !('mediaSession' in navigator)) return
  const t = thumbUrl(ep)
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: ep.title,
      artist: '발목 잡히지마! 라디오',
      album: cat,
      artwork: t ? [{ src: new URL(t, location.href).href, sizes: '512x512', type: 'image/webp' }] : [],
    })
  } catch {
    // 지원하지 않으면 그냥 둔다
  }
  if (handlersSet) return
  handlersSet = true
  const set = (a: MediaSessionAction, f: MediaSessionActionHandler | null) => {
    try {
      navigator.mediaSession.setActionHandler(a, f)
    } catch {
      // 모르는 동작
    }
  }
  set('play', () => radioPlay())
  set('pause', () => radioPause())
  set('stop', () => radioPause())
  set('seekbackward', (d) => radioSkip(-(d.seekOffset ?? 15)))
  set('seekforward', (d) => radioSkip(d.seekOffset ?? 30))
  set('seekto', (d) => d.seekTime != null && radioSeek(d.seekTime))
}

function mediaState() {
  if (nativeRadio() || !('mediaSession' in navigator)) return
  navigator.mediaSession.playbackState = st.playing ? 'playing' : 'paused'
}

let lastPosSet = 0
function mediaPosition() {
  if (nativeRadio() || !('mediaSession' in navigator) || !st.dur) return
  const now = Date.now()
  if (now - lastPosSet < 1000) return
  lastPosSet = now
  try {
    navigator.mediaSession.setPositionState({ duration: st.dur, position: Math.min(st.dur, st.pos), playbackRate: st.speed })
  } catch {
    // 지원하지 않으면 그냥 둔다
  }
}
