import { getKV, setKV } from '@/db/db'
import type { Episode } from './episodes'

/*
 * 라디오 들은 자리 (기기 DB 의 KV 'radioPos' — 학습 기록 백업에 같이 들어간다).
 * - pos: 이어 들을 자리(초). 끝까지 들으면 0
 * - heard: 가장 멀리 들은 자리(초) — 카드의 「들은 정도」
 * - done: 끝까지 들었음 (다시 들으면 처음부터)
 * 재생 중엔 5초마다, 멈추거나 옮기거나 나갈 때는 바로 적는다.
 */
export interface RadioPos {
  pos: number
  dur: number
  heard: number
  at: number
  done?: boolean
}
export type RadioPosMap = Record<string, RadioPos>

const KEY = 'radioPos'
let mem: RadioPosMap | null = null
let loading: Promise<RadioPosMap> | null = null
let lastWrite = 0
let writeTimer: ReturnType<typeof setTimeout> | null = null
const listeners = new Set<(m: RadioPosMap) => void>()

export function radioPositions(): Promise<RadioPosMap> {
  if (mem) return Promise.resolve(mem)
  // 폰 시계가 앞섰을 때 적힌 자리는 지금으로 (12/27: 「이어 듣기」가 그날이 올 때까지 그 회차만 골랐다)
  loading ??= getKV<RadioPosMap>(KEY, {}).then((m) => (mem = Object.fromEntries(Object.entries(m).map(([k, p]) => [k, p.at > Date.now() ? { ...p, at: Date.now() } : p]))))
  return loading
}

export function onRadioPositions(f: (m: RadioPosMap) => void): () => void {
  listeners.add(f)
  return () => listeners.delete(f)
}

function changed() {
  const m = mem!
  listeners.forEach((f) => f(m))
}

function flushSoon(force: boolean) {
  const now = Date.now()
  if (force || now - lastWrite > 5000) {
    if (writeTimer) clearTimeout(writeTimer)
    writeTimer = null
    lastWrite = now
    void setKV(KEY, mem)
  } else if (!writeTimer) {
    writeTimer = setTimeout(() => flushSoon(true), 5000 - (now - lastWrite))
  }
}

/** 끝에서 20초 안이면 다 들은 것으로 */
export const nearEnd = (pos: number, dur: number) => dur > 0 && pos >= dur - 20

export async function savePos(id: string, pos: number, dur: number, force = false): Promise<void> {
  const m = await radioPositions()
  const old = m[id]
  const d = dur > 0 ? dur : (old?.dur ?? 0)
  const heard = Math.max(old?.heard ?? 0, pos)
  const done = !!old?.done || nearEnd(heard, d)
  m[id] = { pos: Math.max(0, pos), dur: d, heard, at: Date.now(), ...(done ? { done: true } : {}) }
  changed()
  flushSoon(force)
}

/** 끝까지 들었음: 다음엔 처음부터 */
export async function markDone(id: string, dur: number): Promise<void> {
  const m = await radioPositions()
  m[id] = { pos: 0, dur, heard: dur, at: Date.now(), done: true }
  changed()
  flushSoon(true)
}

/** 화면을 꺼 둔 채 서비스가 들은 자리(안드로이드)가 더 최근이면 받아들인다 */
export async function mergeNativePos(id: string, pos: number, dur: number, at: number): Promise<void> {
  const m = await radioPositions()
  const old = m[id]
  // 저장된 때가 지금보다 뒤면(폰 시계가 앞섰던 것) 새 자리를 받아들인다 (12/27)
  if (old && old.at >= at && old.at <= Date.now()) return
  const heard = Math.max(old?.heard ?? 0, pos)
  m[id] = { pos, dur, heard, at, ...(old?.done || nearEnd(heard, dur) ? { done: true } : {}) }
  changed()
  flushSoon(true)
}

/** 들은 정도 0~1 */
export function heardRatio(p: RadioPos | undefined, durationSec: number): number {
  if (!p) return 0
  if (p.done) return 1
  const d = p.dur || durationSec
  return d > 0 ? Math.min(1, p.heard / d) : 0
}

/** 이어 들을 회차: 20초 넘게 듣다 멈춘 것 중 가장 최근 */
export function resumeOf(m: RadioPosMap, eps: Episode[]): { ep: Episode; p: RadioPos } | null {
  let best: { ep: Episode; p: RadioPos } | null = null
  for (const ep of eps) {
    const p = m[ep.id]
    if (!p || p.pos < 20 || nearEnd(p.pos, p.dur || ep.durationSec)) continue
    if (!best || p.at > best.p.at) best = { ep, p }
  }
  return best
}

/* ---------- 홈 · 위젯에서 라디오를 열 때 바로 틀 회차 ---------- */

let pending: { id: string; auto: boolean } | null = null

export function setRadioStart(id: string, auto = true) {
  pending = { id, auto }
}

export function takeRadioStart(): { id: string; auto: boolean } | null {
  const p = pending
  pending = null
  return p
}

/* ---------- 새로 들어온 회차 (12/25) ---------- */

const SEEN_KEY = 'radioSeen'

/**
 * 회차를 이 앱에서 처음 본 때. 만든 날(createdAt)로 새것을 가리면, 만든 지 한참 뒤에 앱에 들어온 회차가 새것으로 안 보인다.
 * 처음 한 번은 견줄 것이 없어 만든 날을 쓴다 (모두 「새로」가 되지 않게)
 */
export async function noteEpisodes(eps: Episode[], now = Date.now()): Promise<Record<string, number>> {
  const seen = await getKV<Record<string, number>>(SEEN_KEY, {})
  const first = !Object.keys(seen).length
  const add = eps.filter((e) => !seen[e.id])
  if (!add.length) return seen
  const next = { ...seen }
  for (const e of add) next[e.id] = first ? Math.min(now, Date.parse(e.createdAt) || now) : now
  await setKV(SEEN_KEY, next)
  return next
}

/* ---------- 목록 고르기 · 플레이어 보기 (기억) ---------- */

export interface RadioPrefs {
  /** 카테고리에서 「안 들은 것만」 (12/25). 전에 있던 cat, lang 은 서가로 바뀌며 안 쓴다 */
  left: boolean
  speed: number
  /** 끝나면 다음 회차를 이어서 튼다 (12/25) */
  autoNext: boolean
  /** 플레이어 가운데: 표지(핵심 요약) · 목차 · 스크립트 · 단어(인덱스) */
  view: 'cover' | 'chapters' | 'script' | 'index'
}

const PREFS_KEY = 'radioPrefs'
const DEFAULT_PREFS: RadioPrefs = { left: false, speed: 1, autoNext: true, view: 'cover' }

export async function getRadioPrefs(): Promise<RadioPrefs> {
  return { ...DEFAULT_PREFS, ...(await getKV<Partial<RadioPrefs>>(PREFS_KEY, {})) }
}

/** 저장은 한 줄로 세운다: 빠르기와 이어 틀기를 거의 동시에 바꾸면 둘 다 옛 값을 읽고 써서 한쪽이 덮였다 (12/26 코덱스 검토) */
let prefsQueue: Promise<unknown> = Promise.resolve()

export function setRadioPrefs(p: Partial<RadioPrefs>): Promise<RadioPrefs> {
  const run = prefsQueue.then(async () => {
    const next = { ...(await getRadioPrefs()), ...p }
    await setKV(PREFS_KEY, next)
    return next
  })
  // 앞 저장이 실패해도 다음 저장은 이어서 한다
  prefsQueue = run.catch(() => {})
  return run
}
