/*
 * 귀 훈련 단계 사다리 (12/13): 짝마다 1~3단계, 약한 짝부터. 화면·저장과 떨어진 순수 함수 (ladder.test.ts)
 * - 1단계: 미국 목소리 둘 · 보통 빠르기 → 2단계: 여섯 목소리 → 3단계: 여섯 목소리 · 1.15배
 * - 올라가기: 이 단계에서 10번 이상, 최근 10번 중 9번 맞음 (3단계면 「익힘」)
 * - 내려가기: 최근 8번 중 4번 미만
 * - 첫 진단: 짝마다 3문제 → 다 맞으면 2단계, 아니면 1단계에서 시작
 * 근거: 여러 화자 소리 짝 훈련(HVPT) — 목소리를 섞고, 짝마다 묶어서, 바로 정답 (docs/handoff/sound-train.md)
 */
export type Level = 1 | 2 | 3

export interface CState {
  level: Level
  /** 이 단계에서 최근 답 (1 맞음 · 0 틀림, 마지막 20개) */
  recent: number[]
  n: number
  ok: number
  mastered: boolean
  last: number
  /** 첫 진단 정답률 */
  diag?: number
}

export interface SoundState {
  v: 1
  diagAt?: number
  c: Record<string, CState>
  chunks: Record<string, { n: number; ok: number; last: number }>
}

export interface Trial {
  contrast: string
  pair: [string, string]
  /** 들려줄 쪽 (0 = pair[0]) */
  target: 0 | 1
  voice: string
  /** 재생 빠르기 배수 */
  rate: number
}

export const RATE: Record<Level, number> = { 1: 1, 2: 1, 3: 1.15 }
export const LEVEL_NAME: Record<Level, string> = { 1: '한 목소리씩', 2: '여러 목소리', 3: '빠르게' }
export const DIAG_PER = 3
export const BLOCK = 7

export const emptyState = (): SoundState => ({ v: 1, c: {}, chunks: {} })
export const cstate = (s: SoundState, key: string): CState => s.c[key] ?? { level: 1, recent: [], n: 0, ok: 0, mastered: false, last: 0 }

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)

export type Change = 'up' | 'down' | 'mastered' | null

/** 한 문제 답을 남긴다. 단계가 바뀌면 change 로 알린다 */
export function record(s: SoundState, key: string, correct: boolean, now: number): { state: SoundState; change: Change } {
  const c = cstate(s, key)
  const recent = [...c.recent, correct ? 1 : 0].slice(-20)
  let next: CState = { ...c, recent, n: c.n + 1, ok: c.ok + (correct ? 1 : 0), last: now }
  let change: Change = null
  if (recent.length >= 10 && sum(recent.slice(-10)) >= 9) {
    if (c.level < 3) {
      next = { ...next, level: (c.level + 1) as Level, recent: [] }
      change = 'up'
    } else if (!c.mastered) {
      next = { ...next, mastered: true }
      change = 'mastered'
    }
  } else if (recent.length >= 8 && sum(recent.slice(-8)) < 4 && c.level > 1) {
    next = { ...next, level: (c.level - 1) as Level, recent: [], mastered: false }
    change = 'down'
  }
  return { state: { ...s, c: { ...s.c, [key]: next } }, change }
}

/** 첫 진단 결과로 짝마다 시작 단계를 정한다. 다시 진단에서 하나라도 틀린 짝은 「익힘」도 푼다 (12/25) */
export function applyDiagnosis(s: SoundState, res: Record<string, { ok: number; n: number }>, now: number): SoundState {
  const c = { ...s.c }
  for (const [key, r] of Object.entries(res)) {
    if (!r.n) continue
    const prev = cstate(s, key)
    c[key] = { ...prev, level: r.ok === r.n ? 2 : 1, recent: [], mastered: prev.mastered && r.ok === r.n, diag: r.ok / r.n, n: prev.n + r.n, ok: prev.ok + r.ok, last: now }
  }
  return { ...s, c, diagAt: now }
}

/** 최근 정답률 (사전값 1/2 를 섞어 몇 번 안 풀었을 때 튀지 않게). 아직 안 풀었으면 진단값, 그것도 없으면 0.5 */
export function accuracy(c: CState): number {
  if (c.recent.length) return (sum(c.recent) + 1) / (c.recent.length + 2)
  return c.diag ?? 0.5
}

/** 클수록 약한 짝: 정답률이 낮고 단계가 낮을수록. 익힌 짝은 맨 뒤 */
export function weakness(c: CState): number {
  return 1 - accuracy(c) + (3 - c.level) * 0.15 - (c.mastered ? 1 : 0)
}

/** 오늘 연습할 짝: 익히지 않은 약한 짝 둘 + 다시 보기 하나(익힌 짝 중 오래된 것, 없으면 셋째로 약한 짝). 늘 셋 */
export function planSession(s: SoundState, keys: string[]): string[] {
  const byWeak = [...keys].sort((a, b) => weakness(cstate(s, b)) - weakness(cstate(s, a)))
  const open = byWeak.filter((k) => !cstate(s, k).mastered)
  const done = keys.filter((k) => cstate(s, k).mastered).sort((a, b) => cstate(s, a).last - cstate(s, b).last)
  const pick = open.slice(0, 2)
  // 다 익혀 가면 익힌 짝을 오래된 것부터 채운다 (12/28: 모두 익히면 한 짝 7문제로 줄었다)
  for (const k of [...done, ...open.slice(2)]) if (pick.length < 3) pick.push(k)
  return pick
}

export interface ContrastLike {
  key: string
  pairs: [string, string][]
}

function shuffle<T>(a: T[], rand: () => number): T[] {
  const x = [...a]
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[x[i], x[j]] = [x[j], x[i]]
  }
  return x
}

/** 단계에 맞는 목소리: 1단계는 기본(미국) 목소리만 */
export function levelVoices(level: Level, voices: { id: string; base?: boolean }[]): string[] {
  const base = voices.filter((v) => v.base).map((v) => v.id)
  return level === 1 && base.length ? base : voices.map((v) => v.id)
}

/**
 * 짝마다 BLOCK 문제씩 묶어서 (짝 안에서는 같은 쌍이 붙지 않게, 내 단어가 든 쌍은 두 배로 자주).
 * 목소리는 문제마다 바꾼다 (바로 앞과 다른 목소리)
 */
export function buildTrials(
  s: SoundState,
  keys: string[],
  contrasts: ContrastLike[],
  voices: { id: string; base?: boolean }[],
  o: { per?: number; prefer?: Set<string>; rand?: () => number } = {},
): Trial[] {
  const rand = o.rand ?? Math.random
  const per = o.per ?? BLOCK
  const out: Trial[] = []
  for (const key of keys) {
    const c = contrasts.find((x) => x.key === key)
    if (!c?.pairs.length) continue
    const st = cstate(s, key)
    const vs = levelVoices(st.level, voices)
    const pool = c.pairs.flatMap((p) => (o.prefer && (o.prefer.has(p[0].toLowerCase()) || o.prefer.has(p[1].toLowerCase())) ? [p, p] : [p]))
    let bag: [string, string][] = []
    let prevPair: [string, string] | null = null
    let prevVoice = ''
    for (let i = 0; i < per; i++) {
      if (!bag.length) bag = shuffle(pool, rand)
      let at = bag.findIndex((p) => p !== prevPair)
      if (at < 0) at = 0
      const pair = bag.splice(at, 1)[0]
      const vChoices = vs.length > 1 ? vs.filter((v) => v !== prevVoice) : vs
      const voice = vChoices[Math.floor(rand() * vChoices.length)]
      out.push({ contrast: key, pair, target: rand() < 0.5 ? 0 : 1, voice, rate: RATE[st.level] })
      prevPair = pair
      prevVoice = voice
    }
  }
  return out
}

/** 첫 진단: 모든 짝에서 DIAG_PER 문제씩, 짝 순서는 섞고 목소리는 여섯 다 */
export function buildDiagnosis(contrasts: ContrastLike[], voices: { id: string }[], rand: () => number = Math.random): Trial[] {
  const all = voices.map((v) => v.id)
  const out: Trial[] = []
  for (const c of contrasts) {
    const pairs = shuffle(c.pairs, rand).slice(0, DIAG_PER)
    for (const pair of pairs) out.push({ contrast: c.key, pair, target: rand() < 0.5 ? 0 : 1, voice: all[Math.floor(rand() * all.length)], rate: 1 })
  }
  // 같은 짝이 바로 이어지지 않게 섞는다
  const mixed = shuffle(out, rand)
  for (let i = 1; i < mixed.length; i++) {
    if (mixed[i].contrast !== mixed[i - 1].contrast) continue
    const j = mixed.findIndex((t, k) => k > i && t.contrast !== mixed[i].contrast && (k + 1 >= mixed.length || mixed[k + 1].contrast !== mixed[i].contrast))
    if (j > 0) [mixed[i], mixed[j]] = [mixed[j], mixed[i]]
  }
  return mixed
}

/** 진단 결과를 짝마다 모은다 */
export function tally(trials: Trial[], answers: boolean[]): Record<string, { ok: number; n: number }> {
  const r: Record<string, { ok: number; n: number }> = {}
  trials.forEach((t, i) => {
    if (i >= answers.length) return
    const x = (r[t.contrast] ??= { ok: 0, n: 0 })
    x.n++
    if (answers[i]) x.ok++
  })
  return r
}
