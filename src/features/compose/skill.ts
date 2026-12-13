import type { Res } from './grade'
import type { Diff } from './grade'
import type { Lv, Mode, Need, Rng } from './items'
import { GPS, type GP } from './tokens'
import * as T from './tuning'

/*
 * 내 약점 모델 · 단 오르내리기 · 틀린 문장 상자 (12/11, 문서 6장·7.4·9장). 순수 함수 — 저장은 round.ts.
 * FSRS 카드·답 기록(db.logs)·복습 날짜와 상관없다 (1단계 약속).
 */

export interface GpRec {
  ok: number
  err: number
  soft: number
  /** 마지막으로 고친 때 (ms) */
  at: number
}

/** 틀린 문장 상자: b = 상자 번호(0~3), due = 다시 낼 날(YYYY-MM-DD), lv = 틀렸던 단 */
export interface BoxRec {
  b: 0 | 1 | 2 | 3
  due: string
  lv: number
}

/** KV 'composeState' (문서 9장) */
export interface ComposeState {
  v: 1
  lv: Lv
  /** 직접 쓰기를 켰는가 */
  l5: boolean
  gp: Partial<Record<GP, GpRec>>
  /** 단마다 최근 결과 12개 (1 · 0.5 · 0) */
  recent: Partial<Record<number, number[]>>
  /** 단마다 최근 걸린 시간 40개 (ms) */
  pace: Partial<Record<number, number[]>>
  box: Record<string, BoxRec>
  /** 최근 낸 문장 키 80개 */
  seen: string[]
  /*
   * 문서 9장에 더한 선택 칸 (12/11 구현): 없으면 처음 값으로 본다
   */
  /** 단마다 최근 「걸린 시간 ÷ 느림 기준」 12개 — 올라감의 시간 조건 (문항마다 조각·칸 수가 달라 ms 만으로는 못 가른다) */
  slow?: Partial<Record<number, number[]>>
  /** 첫 판을 끝냈는가 (첫 판만 한 번에 한 단 더 오를 수 있다) */
  first?: true
  /** 단이 막 올랐음 (다음 판 6개 중 2개는 한 단 아래로) — 판 하나를 끝내면 지운다 */
  justUp?: true
  /** L4 에서 오를 조건이 됐음 → 「직접 쓰기도 해 볼까요?」를 한 번 물었는가 */
  askL5?: 'due' | 'asked'
  /** 하루 판 수 (결정 ①: 하루 한 판을 넘으면 권하는 글을 띄우지 않는다) */
  day?: { d: string; n: number }
  /** 푼 문항 수 · 푼 판 수 (통계) */
  items?: number
  rounds?: number
  /** 연습 꼴(듣고 쓰기 · 고치기) 기록 (12/12) — 단 · 상자 · 하루 판 수와 따로 */
  px?: Partial<Record<Mode, PracticeRec>>
  /** 연습 꼴에서 최근 낸 문장 키 120개 (만들기 판도 이 문장은 건너뛴다) */
  pseen?: string[]
}

/** 연습 꼴 하나의 기록 */
export interface PracticeRec {
  /** 듣고 쓰기: 문장 길이 띠 (tuning.DICT_BANDS 의 번호) · 빠르게 다시: 빠르기 단 (tuning.FAST_FACTORS 의 번호). 고치기는 0 */
  band: number
  /** 최근 결과 6개 (1 · 0.5 · 0) */
  recent: number[]
  /** 최근 걸린 시간 40개 (ms) */
  pace: number[]
  /** 푼 문항 수 · 판 수 · 마지막으로 한 날 */
  n: number
  rounds: number
  d?: string
  /** 듣고 쓰기: 지점별 놓친 비율 (만들기의 약점 모델과 따로 — 듣기와 쓰기는 다른 힘이라) */
  gp?: Partial<Record<GP, GpRec>>
}

export const freshState = (): ComposeState => ({ v: 1, lv: T.START_LV as Lv, l5: false, gp: {}, recent: {}, pace: {}, box: {}, seen: [] })

/** 결과 → 점수: ok·soft = 1, near = 0.5, miss = 0 (self 는 셈에서 뺀다) */
export const scoreOf = (r: Res | 'self'): number => (r === 'ok' || r === 'soft' ? 1 : r === 'near' ? 0.5 : 0)

/* ---------------- 지점별 틀린 비율 (6.1) ---------------- */

/** 최근 것에 무게: 지난 날 수만큼 0.5 ^ (날 ÷ 30) */
export function decayed(r: GpRec | undefined, now: number): GpRec {
  if (!r) return { ok: 0, err: 0, soft: 0, at: now }
  const f = Math.pow(0.5, Math.max(0, now - r.at) / 86_400_000 / T.HALF_LIFE_DAYS)
  return { ok: r.ok * f, err: r.err * f, soft: r.soft * f, at: now }
}

/** 틀릴 확률의 평균 (Beta(1 + err, 2 + ok)) — 기록이 없으면 1/3 */
export function errMean(r: GpRec | undefined, now: number): number {
  const d = decayed(r, now)
  return (T.PRIOR_ERR + d.err) / (T.PRIOR_ERR + d.err + T.PRIOR_OK + d.ok)
}

/**
 * 문항 하나를 풀고 지점 수를 고친다. stake 에 든 지점마다: 그 지점의 굳은 차이가 있으면 err, 없으면 ok.
 * 무른 차이는 ok 로 세고 soft 수만 따로. 힌트·self 는 부르는 쪽에서 거른다. 다시 내기 문항은 weight 0.5
 */
export function updateGp(gp: ComposeState['gp'], stake: GP[], diffs: Pick<Diff, 'gp' | 'hard'>[], now: number, weight = 1): ComposeState['gp'] {
  const out = { ...gp }
  for (const g of stake) {
    const d = decayed(out[g], now)
    const hard = diffs.some((x) => x.gp === g && x.hard)
    const soft = diffs.some((x) => x.gp === g && !x.hard)
    if (hard) d.err += weight
    else d.ok += weight
    if (soft && !hard) d.soft += weight
    out[g] = d
  }
  return out
}

/* ---------------- 톰슨 표집 (7.2) ---------------- */

function normal(rng: Rng): number {
  const u = Math.max(rng(), 1e-12)
  const v = rng()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

/** 감마 분포 표본 (Marsaglia–Tsang) */
export function gammaSample(k: number, rng: Rng): number {
  if (k < 1) return gammaSample(k + 1, rng) * Math.pow(Math.max(rng(), 1e-12), 1 / k)
  const d = k - 1 / 3
  const c = 1 / Math.sqrt(9 * d)
  for (;;) {
    let x: number
    let v: number
    do {
      x = normal(rng)
      v = 1 + c * x
    } while (v <= 0)
    v = v * v * v
    const u = rng()
    if (u < 1 - 0.0331 * x ** 4) return d * v
    if (Math.log(Math.max(u, 1e-12)) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v
  }
}

export function betaSample(a: number, b: number, rng: Rng): number {
  const x = gammaSample(a, rng)
  const y = gammaSample(b, rng)
  return x / (x + y)
}

/** 지점마다 틀릴 확률을 한 번씩 뽑는다: need[gp] ~ Beta(1 + err, 2 + ok) */
export function sampleNeed(gp: ComposeState['gp'], now: number, rng: Rng = Math.random): Need {
  const out: Need = {}
  for (const g of GPS) {
    if (g === 'etc') continue
    const d = decayed(gp[g], now)
    out[g] = betaSample(T.PRIOR_ERR + d.err, T.PRIOR_OK + d.ok, rng)
  }
  return out
}

/* ---------------- 단 오르내리기 (6.2) · 속도 (6.3) ---------------- */

export const median = (xs: number[]): number => {
  if (!xs.length) return NaN
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN)

/** 그 단의 느림 기준(ms): 조각 꼴 = 4초 + 조각마다 2.5초, L4 = 15초 + 칸마다 5초, L5 = 60초 */
export function slowLimit(lv: number, parts: number): number {
  if (lv <= 3) return T.SLOW_CHIP_BASE + T.SLOW_CHIP_EACH * parts
  if (lv === 4) return T.SLOW_L4_BASE + T.SLOW_L4_EACH * parts
  return T.SLOW_L5
}

export interface ItemOutcome {
  lv: number
  res: Res | 'self'
  ms: number
  /** 조각 수(L0~L3) · 칸 수(L4) — 느림 기준에 쓴다 */
  parts: number
  hint?: boolean
  retry?: boolean
}

/**
 * 문항 하나의 결과를 단 기록에 넣고 단을 올리거나 내린다.
 * - 힌트·self·다시 내기는 결과 목록에서 뺀다 (걸린 시간은 힌트·다시 내기만 뺌)
 * - 올라감: 그 단 12개가 찼고 평균 0.85 이상이고 「걸린 시간 ÷ 느림 기준」 가운데값이 1 밑 → 한 단, 새 단 목록 비움
 * - 내려감: 최근 8개 평균 0.55 밑 → 한 단
 * - L5 는 저절로 안 간다: L4 에서 오를 조건이 되면 askL5 = 'due'
 * 단은 지금 단(state.lv)의 문항으로만 움직인다 (L0 덩어리, 한 단 아래로 낸 문항은 기록만)
 */
export function pushOutcome(s: ComposeState, o: ItemOutcome): ComposeState {
  const st: ComposeState = { ...s, recent: { ...s.recent }, pace: { ...s.pace }, slow: { ...(s.slow ?? {}) } }
  if (!o.hint && !o.retry) st.pace[o.lv] = [...(st.pace[o.lv] ?? []), o.ms].slice(-T.PACE_N)
  if (o.hint || o.retry || o.res === 'self') return st
  st.recent[o.lv] = [...(st.recent[o.lv] ?? []), scoreOf(o.res)].slice(-T.UP_N)
  st.slow![o.lv] = [...(st.slow![o.lv] ?? []), o.ms / slowLimit(o.lv, o.parts)].slice(-T.UP_N)
  if (o.lv !== st.lv) return st
  const rec = st.recent[o.lv]!
  const up = rec.length >= T.UP_N && avg(rec) >= T.UP_AVG && median(st.slow![o.lv]!) < 1
  if (up) {
    if (st.lv >= 4) {
      if (st.lv === 4 && st.askL5 !== 'asked') st.askL5 = 'due'
      return st
    }
    st.lv = (st.lv + 1) as Lv
    st.recent[st.lv] = []
    st.slow![st.lv] = []
    st.justUp = true
    return st
  }
  const last = rec.slice(-T.DOWN_N)
  if (last.length >= T.DOWN_N && avg(last) < T.DOWN_AVG && st.lv > 0) {
    st.recent[st.lv] = []
    st.slow![st.lv] = []
    st.lv = (st.lv - 1) as Lv
    st.recent[st.lv] = []
    st.slow![st.lv] = []
  }
  return st
}

/** 한 판 끝: 첫 판이면 8개 중 7개 넘게 맞힌 때 바로 한 단 (L2 → L3), 하루 판 수, 막 오름 지우기 */
export function finishRound(s: ComposeState, scores: number[], today: string, wasJustUp: boolean): ComposeState {
  const st: ComposeState = { ...s }
  if (!st.first) {
    st.first = true
    const sum = scores.reduce((a, b) => a + b, 0)
    if (scores.length >= T.ROUND_SIZE && sum > T.FIRST_ROUND_JUMP && st.lv < 3) {
      st.lv = (st.lv + 1) as Lv
      st.recent = { ...st.recent, [st.lv]: [] }
      st.slow = { ...(st.slow ?? {}), [st.lv]: [] }
      st.justUp = true
      wasJustUp = false
    }
  }
  if (wasJustUp) delete st.justUp
  st.day = st.day?.d === today ? { d: today, n: st.day.n + 1 } : { d: today, n: 1 }
  st.rounds = (st.rounds ?? 0) + 1
  return st
}

/** 한 판 걸릴 어림(분): 단마다 걸린 시간 가운데값 (기록이 없으면 3.2 표 어림) */
export function roundMinutes(s: ComposeState, lv: number): number {
  const p = (l: number) => {
    const m = median(s.pace[l] ?? [])
    return Number.isFinite(m) ? m / 1000 : T.PACE_GUESS_SEC[l]
  }
  const sec = T.ROUND_COLLOC * p(0) + (T.ROUND_SIZE - T.ROUND_COLLOC) * p(lv)
  return Math.max(1, Math.round(sec / 60))
}

/* ---------------- 틀린 문장 상자 (7.4) ---------------- */

export function addDaysKey(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00`)
  d.setDate(d.getDate() + n)
  const p = (x: number) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/**
 * 상자 고치기.
 * - 처음 낸 문장(retry 아님)이 near·miss → 상자 0, 다음 날
 * - 상자에서 다시 낸 문장: ok·soft → 다음 상자(1 → 3 → 7 → 21일), 21일째도 맞히면 뺀다. 틀리면 상자 0
 * - 그 판 끝의 바로 한 번 더(again)는 상자를 바꾸지 않는다
 */
export function updateBox(box: ComposeState['box'], key: string, res: Res | 'self', lv: number, today: string, kind: 'new' | 'retry' | 'again'): ComposeState['box'] {
  if (kind === 'again' || res === 'self') return box
  const out = { ...box }
  const good = res === 'ok' || res === 'soft'
  if (kind === 'new') {
    if (!good) out[key] = { b: 0, due: addDaysKey(today, T.BOX_DAYS[0]), lv }
    return out
  }
  const cur = out[key]
  if (!cur) return out
  if (!good) out[key] = { b: 0, due: addDaysKey(today, T.BOX_DAYS[0]), lv: cur.lv }
  else if (cur.b >= 3) delete out[key]
  else {
    const b = (cur.b + 1) as 1 | 2 | 3
    out[key] = { b, due: addDaysKey(today, T.BOX_DAYS[b]), lv: cur.lv }
  }
  return out
}

/** 오늘 다시 낼 문장 (오래 밀린 것부터, 둘까지) */
export function dueBoxes(box: ComposeState['box'], today: string, max = T.ROUND_RETRY_MAX): [string, BoxRec][] {
  return Object.entries(box)
    .filter(([, r]) => r.due <= today)
    .sort((a, b) => (a[1].due < b[1].due ? -1 : a[1].due > b[1].due ? 1 : 0))
    .slice(0, max)
}
