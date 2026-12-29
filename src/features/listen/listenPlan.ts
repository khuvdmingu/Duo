import { db, getKV, setKV, wordsById } from '@/db/db'
import type { Word } from '@/data/types'
import { exampleAt } from '@/features/study/WordDetail'
import { dayKey } from '@/srs/streak'
import { isSnoozed } from '@/srs/snooze'
import { shuffle } from '@/lib/utils'
import type { Settings } from '@/data/types'
import { bgmConfigure } from '@/lib/bgm'
import { patchWidget, widgetControls } from '@/native/widget'
import { bgmPoolFor } from '@/lib/bgm'
import { listMyMusic, myMusicPath, myMusicReady } from '@/lib/myMusic'
import { targetOf } from '@/data/load'
import { koKey, naturalPick } from '@/speech/natural'
import { fixPath, spokenText, voiceText } from '@/speech/voiceFix'
import { localPath, packStatus, remoteUrl } from '@/native/audioPack'
import { nativeListen, playerPrepare, playerState, type ListenItem, type ListenStep, type PlayerState } from '@/native/listenPlayer'

/*
 * 듣기 모드 한 판 (12/7)
 * - 한 판은 시간으로 정한다 (10·15·20·30분, 기본 15분). 단어 하나에 걸리는 시간을 어림해서 그만큼 고른다.
 *   어림은 실제로 들은 시간으로 조금씩 맞춘다 (listenPace).
 * - 들은 자리는 저장해서 이어 듣는다. 홈 위젯에 「남은 단어 · 약 몇 분」을 보여 준다.
 * - 빠르기·배경음악은 위젯에서도 바꾼다. 위젯에서 바꾼 값은 안드로이드 쪽에 두고, 앱이 읽어서 맞춘다 (바꾼 때가 늦은 쪽이 이김).
 */

export type ListenSource = 'recent' | 'due' | 'hard'
export type Gap = 'short' | 'normal' | 'long'

export interface ListenPrefs {
  /** 한 판 길이 (분) */
  minutes: number
  /** 빠르기: 1 = 보통 (폰 음성 눈금 0.9) */
  speed: number
  /** 빠르기를 바꾼 때 (위젯과 맞추기) */
  speedAt: number
  /** 단어를 몇 번 읽을지 (두 번째부터는 조금 천천히) */
  repeat: 1 | 2 | 3
  /** 읽기 사이 쉬는 틈 */
  gap: Gap
  readKo: boolean
  readEx: boolean
  /** 예문 해석(한국어)도 읽기 */
  readExKo: boolean
  /** 빈칸 퀴즈: 예문에서 단어 자리를 비우고 속으로 답하기 */
  quiz: boolean
  /** 빈칸 퀴즈 생각 시간 (초) */
  think: number
  /** 순서 섞기 */
  shuffle: boolean
  /** 듣기 모드 배경음악 크기 0~1. 없으면 설정의 배경음악 크기를 따른다 (12/8) */
  bgmVolume?: number
}

export const LISTEN_DEFAULT: ListenPrefs = {
  minutes: 15,
  speed: 1,
  speedAt: 0,
  repeat: 2,
  gap: 'normal',
  readKo: true,
  readEx: true,
  readExKo: false,
  quiz: false,
  think: 3,
  shuffle: false,
}

export const MINUTES = [10, 15, 20, 30]
export const SPEEDS = [0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.5]
export const GAP_X: Record<Gap, number> = { short: 0.6, normal: 1, long: 1.6 }
/** 폰 음성·미리 만든 음성에 넘기는 rate (보통 = 0.9) */
export const rateOf = (speed: number) => 0.9 * speed
export const speedLabel = (s: number) => `${s.toFixed(1)}×`

export async function getListenPrefs(): Promise<ListenPrefs> {
  return { ...LISTEN_DEFAULT, ...(await getKV<Partial<ListenPrefs>>('listenPrefs', {})) }
}

export async function setListenPrefs(patch: Partial<ListenPrefs>): Promise<ListenPrefs> {
  const next = { ...(await getListenPrefs()), ...patch }
  await setKV('listenPrefs', next)
  return next
}

export const SOURCE_LABEL: Record<ListenSource, string> = { recent: '최근 배운 단어', due: '오늘 복습', hard: '자꾸 잊는 단어' }

/* ---------- 빠르기 · 배경음악 (위젯과 맞추기) ---------- */

/** 빠르기 바꾸기 (앱에서): 저장하고 위젯에도 알린다 */
export async function setSpeed(speed: number): Promise<ListenPrefs> {
  const p = await setListenPrefs({ speed, speedAt: Date.now() })
  void patchWidget({ listenSpeed: p.speed, listenSpeedAt: p.speedAt })
  return p
}

export async function bgmIsOn(): Promise<boolean> {
  const raw = await getKV<Partial<Settings>>('settings', {})
  return (raw.bgm ?? 'auto') !== 'off'
}

/** 배경음악 켜고 끄기: 끌 때 쓰던 방식(시간대 자동·직접 고르기)을 기억했다가 켤 때 되돌린다 */
export async function setBgmOn(on: boolean, at = Date.now(), tellWidget = true): Promise<void> {
  const raw = await getKV<Partial<Settings>>('settings', {})
  const cur = raw.bgm ?? 'auto'
  const next = on ? (cur === 'off' ? (raw.bgmPrev ?? 'auto') : cur) : 'off'
  await setKV('settings', { ...raw, bgm: next, ...(cur !== 'off' ? { bgmPrev: cur } : {}), bgmAt: at })
  bgmConfigure({ mode: next, volume: raw.bgmVolume ?? 0.3 })
  if (tellWidget) void patchWidget({ bgmOn: on, bgmAt: at })
}

/** 위젯에서 바꾼 빠르기·배경음악이 더 나중이면 받아들인다. 바뀐 게 있으면 true */
export async function syncFromWidget(): Promise<boolean> {
  const c = await widgetControls()
  if (!c) return false
  let changed = false
  const p = await getListenPrefs()
  if (c.speedAt > p.speedAt && c.speed > 0) {
    await setListenPrefs({ speed: c.speed, speedAt: c.speedAt })
    changed = true
  }
  const raw = await getKV<Partial<Settings>>('settings', {})
  if (c.bgmAt > (raw.bgmAt ?? 0)) {
    await setBgmOn(c.bgmOn, c.bgmAt, false)
    changed = true
  }
  return changed
}

/** 한 단어에 걸리는 시간 어림 (초). 말하는 시간은 빠르기로 나누고, 쉬는 틈은 gap 배율 */
export function secPerWord(w: Word, p: ListenPrefs): number {
  const g = GAP_X[p.gap]
  const say = (sec: number) => sec / p.speed
  const ex = exampleAt(w, 0)
  const exWords = ex ? ex.en.split(/\s+/).length : 0
  const ko = (w.ko ?? '').split(/[;,]/)[0]
  const koSec = ko ? 0.5 + ko.length * 0.14 : 0
  if (p.quiz && ex) {
    return say(exWords * 0.36) + (0.9 + p.think) * g + say(0.8) + 0.4 * g + (p.readKo ? koSec + 0.9 * g : 0.9 * g)
  }
  let t = say(0.8) * p.repeat + 0.45 * g * p.repeat
  if (p.readKo && ko) t += koSec + 0.5 * g
  if (p.readEx && ex) t += say(exWords * 0.36 + 0.3) + 0.9 * g
  if (p.readExKo && p.readEx && ex?.ko) t += 0.4 + ex.ko.length * 0.12 + 0.6 * g
  return t
}

/** 어림을 실제 들은 시간으로 맞추는 배율 (0.7~1.6) */
export async function paceFactor(): Promise<number> {
  return Math.max(0.7, Math.min(1.6, await getKV<number>('listenPace', 1)))
}

/** 한 단어를 실제로 들은 시간을 반영 (건너뛰거나 멈춘 단어는 넘기지 않는다) */
export async function recordPace(actualSec: number, estSec: number): Promise<void> {
  if (estSec <= 0 || actualSec <= 0) return
  const r = Math.max(0.5, Math.min(2.5, actualSec / estSec))
  const prev = await getKV<number>('listenPace', 1)
  await setKV('listenPace', prev * 0.85 + r * 0.15)
}

/** 학습에서 뺀 단어와 「당분간 안 보기」로 미룬 단어는 읽어 주지 않는다 (12/28) */
const listenable = (w: Word) => w.status !== 'suspended' && !isSnoozed(w, Date.now())

async function primaryPool(src: ListenSource): Promise<Word[]> {
  if (src === 'recent') {
    const ws = await db.words.where('status').equals('learning').toArray()
    return ws.filter((w) => w.introducedAt && listenable(w)).sort((a, b) => (b.introducedAt ?? 0) - (a.introducedAt ?? 0))
  }
  const cards = await db.cards.where('skill').equals('meaning').toArray()
  const pick =
    src === 'due'
      ? cards.filter((c) => c.unlocked === 1 && c.due <= Date.now()).sort((a, b) => a.due - b.due)
      : cards.filter((c) => c.fsrs.lapses >= 1).sort((a, b) => b.fsrs.lapses - a.fsrs.lapses)
  const by = await wordsById(pick.map((c) => c.wordId))
  const ws = pick.map((c) => by.get(c.wordId))
  return ws.filter((w): w is Word => !!w && listenable(w))
}

/** 모자라면 채울 단어: 곧 복습할 뜻 카드 순 (배운 단어만) */
async function fillPool(): Promise<Word[]> {
  const cards = (await db.cards.where('skill').equals('meaning').toArray()).filter((c) => c.unlocked === 1).sort((a, b) => a.due - b.due)
  const by = await wordsById(cards.map((c) => c.wordId))
  const ws = cards.map((c) => by.get(c.wordId))
  return ws.filter((w): w is Word => !!w && !!w.ko && listenable(w))
}

export interface ListenPhase {
  day: string
  src: ListenSource
  minutes: number
  ids: string[]
  /** 다음에 들을 자리 */
  idx: number
  /** 원래 고른 단어 수 (모자라서 채운 단어 수는 ids.length − main) */
  main: number
  at: number
  /** 만든 때 (안 바뀜). 단어가 같은 새 판을 앞 판과 가른다. 12/25 전에 저장한 판에는 없다 */
  born?: number
}

export async function getPhase(): Promise<ListenPhase | null> {
  return getKV<ListenPhase | null>('listenPhase', null)
}

export async function savePhase(p: ListenPhase): Promise<void> {
  await setKV('listenPhase', { ...p, at: Date.now() })
}

/** 오늘 다 들은 단어 (다음 판은 안 들은 단어부터) */
async function heardToday(): Promise<Set<string>> {
  const h = await getKV<{ day: string; ids: string[] } | null>('listenHeard', null)
  return new Set(h && h.day === dayKey() ? h.ids : [])
}

export async function markHeard(ids: string[]): Promise<void> {
  const h = await heardToday()
  ids.forEach((id) => h.add(id))
  await setKV('listenHeard', { day: dayKey(), ids: [...h] })
}

/** 새 판 만들기: 고른 묶음에서 시간이 찰 때까지, 모자라면 곧 복습할 단어로 채운다 */
export async function buildPhase(src: ListenSource, p: ListenPrefs): Promise<{ phase: ListenPhase; words: Word[] }> {
  const budget = p.minutes * 60
  const k = await paceFactor()
  const heard = await heardToday()
  const prim = await primaryPool(src)
  // 오늘 이미 들은 단어는 뒤로
  const order = (ws: Word[]) => {
    const a = ws.filter((w) => !heard.has(w.id))
    const b = ws.filter((w) => heard.has(w.id))
    return [...(p.shuffle ? shuffle(a) : a), ...(p.shuffle ? shuffle(b) : b)]
  }
  const out: Word[] = []
  const seen = new Set<string>()
  let t = 0
  for (const w of order(prim)) {
    if (t >= budget) break
    out.push(w)
    seen.add(w.id)
    t += secPerWord(w, p) * k
  }
  const main = out.length
  if (t < budget) {
    for (const w of order((await fillPool()).filter((w) => !seen.has(w.id)))) {
      if (t >= budget) break
      out.push(w)
      seen.add(w.id)
      t += secPerWord(w, p) * k
    }
  }
  const phase: ListenPhase = { day: dayKey(), src, minutes: p.minutes, ids: out.map((w) => w.id), idx: 0, main, at: Date.now(), born: Date.now() }
  await savePhase(phase)
  return { phase, words: out }
}

/** 남은 단어와 남은 시간 어림 (위젯·화면 글) */
export async function phaseLeft(phase: ListenPhase | null, p: ListenPrefs): Promise<{ left: number; min: number; total: number } | null> {
  if (!phase || phase.day !== dayKey() || phase.idx >= phase.ids.length) return null
  const rest = (await db.words.bulkGet(phase.ids.slice(phase.idx))).filter((w): w is Word => !!w)
  const k = await paceFactor()
  const sec = rest.reduce((s, w) => s + secPerWord(w, p) * k, 0)
  return { left: rest.length, min: Math.max(1, Math.round(sec / 60)), total: phase.ids.length }
}

/** 아직 판이 없을 때 위젯에 보여 줄 「한 판 몇 단어」 어림 */
export async function plannedCount(src: ListenSource, p: ListenPrefs): Promise<number> {
  const k = await paceFactor()
  const ws = [...(await primaryPool(src)), ...(await fillPool())]
  let t = 0
  let n = 0
  const seen = new Set<string>()
  for (const w of ws) {
    if (seen.has(w.id)) continue
    seen.add(w.id)
    if (t >= p.minutes * 60) break
    t += secPerWord(w, p) * k
    n++
  }
  return n
}

/* ---------- 화면을 꺼도 듣기: 재생 서비스에 넘길 차례 (안드로이드, 12/7) ---------- */

/**
 * 이 판을 가리키는 이름 (서비스가 읽던 판과 같은지 볼 때). 앞 10글자는 날짜 (ListenService.dayOf)
 * 만든 때를 붙인다 (12/25: 배운 단어가 적으면 새 판도 단어가 같아서, 다 들은 앞 판으로 알고 바로 끝난 것이 됐다)
 */
export const sessionOf = (ph: ListenPhase) => `${ph.day}:${ph.src}:${ph.ids.length}:${ph.ids[0] ?? ''}${ph.born ? `:${ph.born}` : ''}`

const plainEx = (s: string) => s.replace(/[[\]]/g, '')

/** 영어 한 마디: 받아 둔 파일 → 인터넷 → 폰 음성 순으로 서비스가 고른다 */
async function enStep(text: string, rel = 1, mark?: ListenStep['mark']): Promise<ListenStep> {
  const pick = await naturalPick(text)
  const step: ListenStep = { t: 'say', lang: 'en', text: spokenText(text), rel, ...(mark ? { mark } : {}) }
  if (pick?.kind === 'f' || pick?.kind === 'fm') step.path = `asset:public/${fixPath(pick.kind, pick.key)}`
  else if (pick) {
    const path = localPath(pick.kind, pick.key)
    if (path) step.path = path
    const url = remoteUrl(pick.kind, pick.key)
    if (url) step.url = url
  }
  return step
}

/** 한국어 한 마디: 미리 만든 AI 음성(받아 둔 파일 → 인터넷) → 폰 음성 순 (12/9) */
async function koStep(text: string, mark?: ListenStep['mark']): Promise<ListenStep> {
  const step: ListenStep = { t: 'say', lang: 'ko', text, ...(mark ? { mark } : {}) }
  const key = await koKey(text)
  if (key) {
    const path = localPath('k', key)
    if (path) step.path = path
    const url = remoteUrl('k', key)
    if (url) step.url = url
  }
  return step
}
const pause = (ms: number): ListenStep => ({ t: 'pause', ms: Math.round(ms) })

/** 한 단어를 읽는 차례 (ListenScreen 의 웹 재생과 같은 순서·틈) */
export async function stepsFor(w: Word, p: ListenPrefs): Promise<ListenStep[]> {
  const g = GAP_X[p.gap]
  const out: ListenStep[] = []
  const ko = w.ko ? w.ko.split(/[;,]/)[0] : ''
  const ex = exampleAt(w, 0)
  const t = ex ? targetOf(ex.en, w.lemma) : null
  if (p.quiz && t && (t.before || t.after)) {
    // 빈칸 퀴즈: 앞부분 → (빈칸) → 뒷부분 → 생각 시간 → 정답 → 뜻
    if (t.before.trim()) out.push({ ...(await enStep(t.before)), mark: 'blank' })
    else out.push({ ...pause(10), mark: 'blank' })
    out.push(pause(900 * g))
    if (t.after.trim()) out.push(await enStep(t.after))
    out.push(pause(p.think * 1000))
    out.push(await enStep(voiceText(w), 1, 'word'))
    out.push(pause(400 * g))
    if (p.readKo && ko) out.push(await koStep(ko, 'ko'))
    out.push(pause(900 * g))
    return out
  }
  for (let r = 0; r < p.repeat; r++) {
    out.push(await enStep(voiceText(w), r === 0 ? 1 : 0.85, r === 0 ? 'word' : undefined))
    out.push(pause((r < p.repeat - 1 ? 500 : 400) * g))
  }
  if (p.readKo && ko) {
    out.push(await koStep(ko, 'ko'))
    out.push(pause(500 * g))
  }
  if (p.readEx && ex) {
    out.push(await enStep(plainEx(ex.en), 1, 'ex'))
    out.push(pause(900 * g))
    if (p.readExKo && ex.ko) {
      out.push(await koStep(ex.ko))
      out.push(pause(600 * g))
    }
  }
  return out
}

export async function buildItems(words: Word[], p: ListenPrefs): Promise<ListenItem[]> {
  await packStatus()
  const k = await paceFactor()
  const out: ListenItem[] = []
  for (const w of words) out.push({ id: w.id, lemma: w.lemma, ko: w.ko ?? '', est: secPerWord(w, p) * k, steps: await stepsFor(w, p) })
  return out
}

/** 듣기 모드 배경음악 크기: 듣기 세부 설정에서 정한 값, 없으면 설정의 배경음악 크기 */
export async function listenBgmVolume(): Promise<number> {
  const lp = await getListenPrefs()
  if (typeof lp.bgmVolume === 'number') return lp.bgmVolume
  return (await getKV<Partial<Settings>>('settings', {})).bgmVolume ?? 0.3
}

/**
 * 서비스가 틀 배경음악 곡 (설정의 시간대 자동·직접 고르기, lib/bgm.ts bgmPoolFor). 기본 곡은 번호(앱 안 파일), 내 음악은 「파일 경로|크기 맞춤」
 * 크기는 듣기 모드 크기 (listenBgmVolume). 서비스는 읽는 동안 이 크기의 40% 로 줄인다 (ListenService.duck) — 「크기 고정」(bgmSteady)이면 안 줄인다
 */
export async function bgmForPlayer(): Promise<{ volume: number; tracks: string[]; steady: boolean }> {
  await myMusicReady()
  const raw = await getKV<Partial<Settings>>('settings', {})
  const mode = raw.bgm && raw.bgm !== 'off' ? raw.bgm : (raw.bgmPrev ?? 'auto')
  return { volume: await listenBgmVolume(), steady: !!raw.bgmSteady, tracks: bgmPoolFor({ mode, skip: raw.bgmSkip ?? [], pick: raw.bgmPick ?? [] }).map((id) => {
      const path = myMusicPath(id)
      return path ? `${path}|${listMyMusic().find((m) => m.id === id)?.gain ?? 1}` : id
    }),
  }
}

let preparing: Promise<void> | null = null

/**
 * 위젯 ▶ 를 앱 없이 (12/12 사용자 「재생 누르면 앱 안 들어가고 재생되게」): 다음에 들을 판을 미리 만들어
 * 재생 서비스에 파일로 넘겨 둔다 (읽지는 않는다, ListenPlayerPlugin.prepare).
 * 오늘 듣던 판이 남았으면 그 판, 없으면 새 판(buildPhase, 듣기 화면이 여는 판과 같다 — 화면을 열면 이 판이 그대로 나온다).
 * 같은 판·같은 자리·같은 설정이면 다시 넘기지 않는다. 서비스가 읽는 중이면 건드리지 않는다.
 */
export function prepareForWidget(): Promise<void> {
  if (!nativeListen()) return Promise.resolve()
  preparing ??= (async () => {
    try {
      if ((await playerState())?.alive) return
      const p = await getListenPrefs()
      let ph = await getPhase()
      if (!ph || ph.day !== dayKey() || ph.idx >= ph.ids.length) ph = (await buildPhase('recent', p)).phase
      if (!ph.ids.length) return
      const bgm = await bgmForPlayer()
      const key = JSON.stringify([sessionOf(ph), ph.idx, p, bgm])
      if ((await getKV<string>('listenReadyKey', '')) === key) return
      const words = (await db.words.bulkGet(ph.ids)).filter((w): w is Word => !!w)
      if (!words.length) return
      await playerPrepare({ session: sessionOf(ph), index: ph.idx, items: await buildItems(words, p), bgm })
      await setKV('listenReadyKey', key)
    } catch {
      // 못 넘기면 위젯 ▶ 는 예전처럼 앱을 열어 시작한다
    } finally {
      preparing = null
    }
  })()
  return preparing
}

/** 서비스가 읽던 자리를 이 판에 반영 (앱을 다시 열 때·홈에서). 끝났으면 다 들은 것으로 */
export async function syncFromPlayer(): Promise<PlayerState | null> {
  const st = await playerState()
  const ph = await getPhase()
  if (!st || !ph || st.session !== sessionOf(ph)) return st
  const idx = st.ended ? ph.ids.length : Math.min(st.index, ph.ids.length)
  if (idx !== ph.idx) {
    await savePhase({ ...ph, idx })
    if (st.ended) await markHeard(ph.ids)
  }
  return st
}
