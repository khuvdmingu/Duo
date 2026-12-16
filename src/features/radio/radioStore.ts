import { getKV, setKV } from '@/db/db'
import type { Episode } from './episodes'

/*
 * 라디오 들은 자리 (기기 DB 의 KV 'radioPos' — 학습 기록 백업에 같이 들어간다).
 * - pos: 이어 들을 자리(초). 「처음부터 다시」를 고르면 0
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
  loading ??= getKV<RadioPosMap>(KEY, {}).then((m) => (mem = { ...m }))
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

/** 「처음부터 다시」: 이어 들을 자리만 지운다 (들은 정도는 남김) */
export async function resetPos(id: string): Promise<void> {
  const m = await radioPositions()
  const old = m[id]
  if (!old) return
  m[id] = { ...old, pos: 0, at: Date.now() }
  changed()
  flushSoon(true)
}

/** 화면을 꺼 둔 채 서비스가 들은 자리(안드로이드)가 더 최근이면 받아들인다 */
export async function mergeNativePos(id: string, pos: number, dur: number, at: number): Promise<void> {
  const m = await radioPositions()
  if ((m[id]?.at ?? 0) >= at) return
  const old = m[id]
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

/* ---------- 목록 고르기 · 플레이어 보기 (기억) ---------- */

export interface RadioPrefs {
  cat: string
  lang: 'all' | 'ko' | 'en'
  speed: number
  /** 플레이어 가운데: 표지(핵심 요약) · 목차 · 스크립트 · 단어(인덱스) */
  view: 'cover' | 'chapters' | 'script' | 'index'
}

const PREFS_KEY = 'radioPrefs'
const DEFAULT_PREFS: RadioPrefs = { cat: 'all', lang: 'all', speed: 1, view: 'cover' }

export async function getRadioPrefs(): Promise<RadioPrefs> {
  return { ...DEFAULT_PREFS, ...(await getKV<Partial<RadioPrefs>>(PREFS_KEY, {})) }
}

export async function setRadioPrefs(p: Partial<RadioPrefs>): Promise<RadioPrefs> {
  const next = { ...(await getRadioPrefs()), ...p }
  await setKV(PREFS_KEY, next)
  return next
}
