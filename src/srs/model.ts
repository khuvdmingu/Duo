import { allLogs, allWords, getKV, logsMark, setKV } from '@/db/db'
import type { Level, LogRow, PlacementResult, Settings, Word } from '@/data/types'
import { slotOfTime } from '@/lib/slots'
import { studyLevelOfGrade } from './grades'
import { spellAnswer } from './mistakes'
import { levelRatesOf, scoreEstimate } from './scoreLevel'
import { sessionsOf } from './pace'
import tagDefs from '../../data/lexicon/tags.json'
import semLabels from '@/data/semLabels.generated.json'

/*
 * 학습자 모델: 내 답 기록으로 「이 단어를 내가 알 확률」을 셈하고, 학습 패턴을 모은다. 전부 폰 안에서.
 *
 * 1) 실력 점수 θ 와 단어 난이도 b (라쉬 모형, 시험 문항 분석에 쓰는 방식)
 *      알 확률 p = 1 / (1 + e^-(θ + 묶음 보정 - b))
 *    b 는 단어 수준(A1~C1)과 길이로 정한다. θ 는 아래 관찰로 맞춘다(뉴턴법, 사전값 쪽으로 살짝 당김).
 *    - 고른 것: 「알아요」·거르기 「맞았어요」 = 1, 「외울게요」·「틀렸어요/모름」 = 0
 *    - 뜻 카드 첫 답: 맞힘 1 / 틀림 0 — 고른 것이 없는 단어만 (외울게요 단어의 첫 답은 방금 본 뒤 떠올리기라 뺀다, 12/9)
 *    - 어휘량 재기: 수준별 아는 비율 (수준마다 6개 몫)
 * 2) 묶음(주제 태그·품사)마다 「예상보다 더 아는지 / 모르는지」 보정 δ (기록이 적으면 0 쪽으로 줄임)
 *    → 약한 묶음은 새 단어로 더 먼저, 강한 묶음은 뒤로
 * 3) 새 단어 고르기: 알 확률 45~90% 단어(조금 어려운 단어)를 먼저, 90% 넘는 단어(이미 알 듯)는 뒤로
 * 4) 학습 패턴: 시간대별 한 판 크기·정답률, 지치는 지점, 카드 종류별 정답률, 헷갈린 철자
 */

const LEVEL_B: Record<Level, number> = { A1: -2.2, A2: -1.3, B1: -0.4, B2: 0.5, C1: 1.4 }
const TAG_KO: Record<string, string> = Object.fromEntries([...tagDefs.topics, ...tagDefs.traits].map((t) => [t.key, t.ko]))
const POS_KO: Record<string, string> = { n: '명사', v: '동사', adj: '형용사', adv: '부사' }
const sig = (x: number) => 1 / (1 + Math.exp(-x))

/**
 * 단어 난이도(사전값): 수준 + 길이 − 빈도.
 * 빈도(fz, 12/9 C6)는 같은 수준 평균보다 얼마나 흔한가(Zipf 차). 같은 수준 안 1,400개가 한 난이도로 뭉치지 않게 한다.
 * 12/12 빈도 자료(wordfreq)가 들어왔다. 계수의 출발값은 Zipf 1 차이에 0.6 (어림값: 수준 사이로 보면 Zipf 0.3 에 난이도 0.9 라
 * 위쪽 끝이 3 쯤이고, 수준이 이미 빈도를 많이 담고 있어 그 안에서는 훨씬 작다). 내 기록이 쌓이면 fitModel 이 계수를 내 기록에 맞춘다
 * (LearnerModel.freqCoef). 빈도 띠(yesno.ts bandOf)는 언제 재도 같아야 해서 이 출발값으로만 센다. 빈도 자료가 없으면 0 이라 예전과 같다.
 */
export const FREQ_COEF = 0.6
type DiffWord = Pick<Word, 'level' | 'lemma'> & { fz?: number }
const baseDifficulty = (w: DiffWord): number => (w.level ? LEVEL_B[w.level] : 0.5) + 0.06 * (w.lemma.length - 7)
export function wordDifficulty(w: DiffWord, coef = FREQ_COEF): number {
  return baseDifficulty(w) - coef * (w.fz ?? 0)
}
/** 빈도 계수를 내 기록에 맞추는 데 필요한 관찰 수(무게 합) · 출발값 쪽으로 당기는 세기 · 범위 */
export const FREQ_FIT_MIN = 80
const FREQ_PRIOR_SD = 0.4
const FREQ_COEF_MAX = 2
/** 스스로 채점한 「안다」의 확인 통과율 출발값과 그 무게 (확인 5개 몫) */
const CHECK_PRIOR = 0.9
const CHECK_PRIOR_N = 5

/** 단어가 속한 묶음: 주제 태그 + 품사 */
function clustersOf(w: Word): string[] {
  const out = (w.tags ?? []).filter((t) => TAG_KO[t]).map((t) => `tag:${t}`)
  if (POS_KO[w.pos]) out.push(`pos:${w.pos}`)
  // 의미 묶음 (12/7): 「법·재판」「감정·기분」처럼 주제 태그보다 잘게
  if (typeof w.sem === 'number') out.push(`sem:${w.sem}`)
  // 한국어 외래어 (12/9): 이미 반쯤 아는 단어(동족어 효과) · 뜻이 다른 콩글리시는 오히려 헷갈림.
  // 얼마나 쉬운지·어려운지는 어림하지 않고 내 기록에서 묶음 보정으로 배운다
  if (w.loan) out.push(w.loan.same ? 'loan:same' : 'loan:diff')
  return out
}
export function clusterLabel(k: string): string {
  const [kind, v] = k.split(':')
  if (kind === 'loan') return v === 'same' ? '외래어(같은 뜻)' : '외래어(한국에선 다른 뜻)'
  if (kind === 'sem') return (semLabels as Record<string, string>)[v]?.replace(/·/g, '/') ?? `묶음 ${v}`
  return kind === 'tag' ? TAG_KO[v] ?? v : `${POS_KO[v] ?? v}`
}

interface Obs {
  /** 빈도를 뺀 난이도 (수준 + 길이). 실제 난이도 = b − 빈도 계수 × fz */
  b: number
  fz: number
  ks: string[]
  y: number
  wt: number
  /** 단어에서 나온 관찰이면 그 단어 (같은 표제어끼리 무게를 나누려고) */
  w?: Word
}

export interface ClusterStat {
  key: string
  label: string
  n: number
  /** 실제로 맞힌·안 비율 */
  acc: number
  /** 예상보다 더 아는 정도 (+ 강함, − 약함) */
  delta: number
}

export interface SlotStat {
  key: 'morning' | 'lunch' | 'evening' | 'other'
  label: string
  sessions: number
  /** 한 판에 푸는 카드 수 (가운데값) */
  medianCards: number
  acc: number
}

export interface LearnerModel {
  ready: boolean
  /** 관찰 수 (가중치 합) */
  n: number
  theta: number
  /** 12/12: 내 기록에 맞춘 빈도 계수 (기록이 적으면 출발값 FREQ_COEF) */
  freqCoef?: number
  /** 12/12: 스스로 「안다」고 한 단어가 나중 확인을 통과한 비율 (확인한 수 · 통과한 수 · 출발값과 섞은 비율) */
  checkPass?: { n: number; ok: number; rate: number }
  /** 수준별로 「알 확률」 (그 수준 보통 단어) */
  levelP: Partial<Record<Level, number>>
  clusters: ClusterStat[]
  delta: Record<string, number>
  slots: SlotStat[]
  /** 한 판에서 이쯤부터 정답률이 떨어진다 (카드 수). 모르면 null */
  fatigueAt: number | null
  /** 한 판 위치별 정답률 (10장씩) */
  fatigueCurve: { from: number; acc: number; n: number }[]
  skills: { skill: string; acc: number; n: number }[]
  confusions: { lemma: string; typed: string; at: number }[]
  answers: number
}

/** 이 단어를 내가 알 확률 */
export function knowProb(m: Pick<LearnerModel, 'theta' | 'delta' | 'freqCoef'>, w: Word): number {
  const ks = clustersOf(w)
  const d = ks.length ? ks.reduce((s, k) => s + (m.delta[k] ?? 0), 0) / ks.length : 0
  return sig(m.theta + d - wordDifficulty(w, m.freqCoef ?? FREQ_COEF))
}

const SLOT_KO = { morning: '출근길', lunch: '점심', evening: '퇴근길', other: '그 밖의 시간' } as const

export async function buildModel(settings: Settings): Promise<LearnerModel> {
  const [words, logs, placements] = await Promise.all([
    allWords(),
    allLogs(),
    getKV<PlacementResult[]>('placements', []),
  ])
  const m = fitModel(words, logs, placements, settings)
  // 앱을 다시 켰을 때 답 기록을 다 읽지 않게 결과를 남긴다. 근거의 표시는 셈에 쓴 것으로 만든다 (못 남겨도 다음에 다시 셀 뿐이다)
  await setKV<ModelSnap>(SNAP_KEY, { sig: signature(words, `${logs.at(-1)?.id ?? 0}/${logs.length}`, placements, settings), m }).catch(() => {})
  return m
}

/*
 * 실력 모델의 결과 남기기 (12/28). 답이 수만 줄 쌓이면 앱을 켤 때 이 셈 때문에 홈이 몇 초 늦게 떴다.
 * 셈의 근거(답 기록, 고른 것, 거르기, 재기, 내 수준, 예전 점수, 단어 자료)가 그대로면 지난 결과가 곧 지금 결과다
 */
const SNAP_KEY = 'modelSnap'
/** fitModel 의 셈을 바꾸면 올린다 */
const MODEL_REV = 1
interface ModelSnap {
  sig: string
  m: LearnerModel
}

/** 근거의 표시. fitModel 이 읽는 단어 칸이 늘면 여기에도 더한다 */
function signature(words: Word[], logs: string, placements: PlacementResult[], settings: Settings): string {
  let h = 0x811c9dc5
  const add = (s: string) => {
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  }
  for (const w of words) {
    const d = w.decision
    add(`${w.id},${w.lemma},${w.loan ? w.loan.same : ''},${w.level ?? ''},${w.pos},${w.fz ?? ''},${w.sem ?? ''},${w.tags?.join('.') ?? ''},${d ? `${d.kind}${d.via ?? ''}${d.check?.ok ?? ''}${d.recheck?.ok ?? ''}` : ''},${w.screened ? `${w.screened.ok}${!!w.screened.bulk}` : ''};`)
  }
  return JSON.stringify([MODEL_REV, words.length, h >>> 0, logs, placements.length, placements.at(-1) ?? null, settings.myGrade ?? null, scoreEstimate(settings.testScores)])
}

/** 지난번에 남긴 결과. 근거가 하나라도 달라졌으면 null */
async function savedModel(settings: Settings): Promise<LearnerModel | null> {
  const snap = await getKV<ModelSnap | null>(SNAP_KEY, null)
  if (!snap?.m) return null
  const [words, mark, placements] = await Promise.all([allWords(), logsMark(), getKV<PlacementResult[]>('placements', [])])
  return snap.sig === signature(words, mark, placements, settings) ? snap.m : null
}

/** 홈이 다 뜬 뒤 한가할 때: 근거가 달라졌으면 다시 세어 남긴다. 다음에 켤 때 기다리지 않는다 */
export async function keepModel(settings: Settings): Promise<void> {
  if (!(await savedModel(settings))) await buildModel(settings)
}

/** 셈만 하는 부분 (DB 를 읽지 않는다 — 시험은 여기에 붙는다, src/srs/model.test.ts) */
export function fitModel(words: Word[], logs: LogRow[], placements: PlacementResult[], settings: Settings): LearnerModel {
  const byId = new Map(words.map((w) => [w.id, w]))
  const obs: Obs[] = []
  const ofWord = (w: Word, y: number, wt: number): Obs => ({ b: baseDifficulty(w), fz: w.fz ?? 0, ks: clustersOf(w), y, wt, w })

  // 12/12: 스스로 채점한 「안다」는 후하기 쉽다. 나중 확인 카드를 통과한 비율을 재서, 아직 확인 안 한 「안다」는 1 이 아니라 그 비율로 센다
  // (한꺼번에 뺀 단어의 확인은 뺀다 — 그건 내가 하나하나 「안다」고 한 게 아니다)
  const checked = words.filter((w) => w.decision?.kind === 'known' && w.decision.check && !w.screened?.bulk)
  const checkedOk = checked.filter((w) => w.decision!.check!.ok).length
  const checkRate = (checkedOk + CHECK_PRIOR * CHECK_PRIOR_N) / (checked.length + CHECK_PRIOR_N)

  // 고른 것 (알아요 / 외울게요)
  for (const w of words) {
    // 거르기에서 「틀렸어요·모름」 (아직 안 배움): 모르는 단어로 센다
    if (!w.decision && w.screened?.ok === false) obs.push(ofWord(w, 0, 1))
    if (!w.decision) continue
    // 빠른 거르기로 한꺼번에 뺀 단어는 하나하나 본 게 아니다: 확인 카드를 보기 전엔 관찰에서 뺀다 (12/10 P3).
    // 그 정보는 표본 답(하나씩 남음)과 어휘량 재기에 이미 들어 있다. 수백 개가 관찰 하나씩이 되면 θ 가 부푼다
    if (w.screened?.bulk && !w.decision.check) continue
    // 안다고 했는데 확인에서 틀렸으면 모르는 단어로 센다
    const y = w.decision.kind === 'known' ? (w.decision.check?.ok === false || w.decision.recheck?.ok === false ? 0 : w.decision.check ? 1 : checkRate) : 0
    obs.push(ofWord(w, y, w.decision.check ? 1.2 : w.decision.via === 'check' ? 1 : 0.7))
  }
  // 뜻 카드 첫 답: 고른 것(decision)이 없는 단어만 (12/9 B1)
  //  - 「외울게요」 단어의 첫 뜻 답은 몇 분 전에 뜻을 본 바퀴 끝 떠올리기라, 넣으면 「원래 알던 것」으로 잘못 센다
  //  - 「알아요」 단어의 첫 뜻 답은 곧 확인(decision.check)이라 위에서 이미 셌다
  const firstMeaning = new Map<string, LogRow>()
  const sorted = [...logs].sort((a, b) => a.at - b.at)
  for (const l of sorted) if (l.skill === 'meaning' && !firstMeaning.has(l.wordId)) firstMeaning.set(l.wordId, l)
  for (const [wid, l] of firstMeaning) {
    const w = byId.get(wid)
    if (w && !w.decision) obs.push(ofWord(w, l.correct ? 1 : 0, 0.8))
  }
  // 같은 표제어(품사만 다른 줄, account#n·account#v)는 한 단어처럼: 관찰 무게를 그 묶음의 단어 수로 나눈다 (12/9 D3)
  const lexWords = new Map<string, Set<string>>()
  for (const o of obs) if (o.w) (lexWords.get(o.w.lemma) ?? lexWords.set(o.w.lemma, new Set()).get(o.w.lemma)!).add(o.w.id)
  for (const o of obs) if (o.w) o.wt /= lexWords.get(o.w.lemma)!.size
  // 어휘량 재기 (가장 최근 한 번): 수준별 비율
  const last = placements.at(-1)
  if (last) for (const [lv, r] of Object.entries(last.levels) as [Level, number][]) obs.push({ b: LEVEL_B[lv], fz: 0, ks: [], y: r, wt: 6 })
  // 예전 시험 점수 (DET·TOEIC): 수준별 아는 비율을 출발값으로 (오래된 점수일수록 가볍게) — 12/7
  const est = scoreEstimate(settings.testScores)
  if (est) for (const [lv, r] of Object.entries(levelRatesOf(est.words)) as [Level, number][]) obs.push({ b: LEVEL_B[lv], fz: 0, ks: [], y: r, wt: 3 * est.weight })

  // 사전값: 직접 정한 내 수준 > 어휘량 재기 시작 수준 > B1
  const lv0 = (settings.myGrade && studyLevelOfGrade(settings.myGrade)) || last?.startLevel || 'B1'
  const theta0 = LEVEL_B[lv0] + 0.3
  let theta = theta0
  let delta: Record<string, number> = {}
  // 빈도 계수 (12/12): 빈도가 있는 단어 관찰이 충분할 때만 내 기록에 맞춘다 (출발값 쪽으로 당김). 모자라면 출발값 그대로
  let coef = FREQ_COEF
  const fitCoef = obs.reduce((s, o) => s + (o.fz ? o.wt : 0), 0) >= FREQ_FIT_MIN
  const dOf = (o: Obs) => (o.ks.length ? o.ks.reduce((s, k) => s + (delta[k] ?? 0), 0) / o.ks.length : 0)
  const pOf = (o: Obs) => sig(theta + dOf(o) - (o.b - coef * o.fz))
  for (let round = 0; round < 3; round++) {
    // θ: 뉴턴법 몇 번
    for (let it = 0; it < 8; it++) {
      let g = -(theta - theta0) / 1.5 ** 2
      let h = -1 / 1.5 ** 2
      for (const o of obs) {
        const p = pOf(o)
        g += o.wt * (o.y - p)
        h -= o.wt * p * (1 - p)
      }
      theta -= g / h
    }
    // 빈도 계수: 같은 뉴턴법 (흔한 단어를 예상보다 더 맞히면 계수가 커진다)
    if (fitCoef)
      for (let it = 0; it < 6; it++) {
        let g = -(coef - FREQ_COEF) / FREQ_PRIOR_SD ** 2
        let h = -1 / FREQ_PRIOR_SD ** 2
        for (const o of obs) {
          if (!o.fz) continue
          const p = pOf(o)
          g += o.wt * (o.y - p) * o.fz
          h -= o.wt * p * (1 - p) * o.fz * o.fz
        }
        coef = Math.max(0, Math.min(FREQ_COEF_MAX, coef - g / h))
      }
    // 묶음 보정: 남은 차이를 묶음마다 모아 줄여서 (기록 적으면 0 쪽으로)
    const num: Record<string, number> = {}
    const den: Record<string, number> = {}
    for (const o of obs) {
      const p = pOf(o)
      for (const k of o.ks) {
        num[k] = (num[k] ?? 0) + (o.wt * (o.y - p)) / o.ks.length
        den[k] = (den[k] ?? 0) + (o.wt * p * (1 - p)) / o.ks.length
      }
    }
    const next: Record<string, number> = {}
    for (const k of Object.keys(num)) next[k] = Math.max(-1.5, Math.min(1.5, (delta[k] ?? 0) + num[k] / (den[k] + 3)))
    delta = next
  }

  // 묶음 통계
  const agg: Record<string, { n: number; y: number }> = {}
  for (const o of obs) for (const k of o.ks) {
    agg[k] = agg[k] ?? { n: 0, y: 0 }
    agg[k].n += 1
    agg[k].y += o.y
  }
  const clusters: ClusterStat[] = Object.entries(agg)
    .filter(([, a]) => a.n >= 5)
    .map(([key, a]) => ({ key, label: clusterLabel(key), n: a.n, acc: a.y / a.n, delta: delta[key] ?? 0 }))
    .sort((a, b) => a.delta - b.delta)

  // ---- 학습 패턴 (답 기록) ----
  // 판 나누기는 판 번호(sess)로, 없는 옛 기록만 20분 틈으로 (12/10 M3: pace.ts 와 같은 규칙)
  const sessions = sessionsOf(logs)
  const median = (xs: number[]) => {
    const s = [...xs].sort((a, b) => a - b)
    return s.length ? s[Math.floor(s.length / 2)] : 0
  }
  const slots: SlotStat[] = (['morning', 'lunch', 'evening', 'other'] as const).map((key) => {
    const ss = sessions.filter((s) => (slotOfTime(s[0].at) ?? 'other') === key)
    const all = ss.flat()
    return { key, label: SLOT_KO[key], sessions: ss.length, medianCards: median(ss.map((s) => s.length)), acc: all.length ? all.filter((l) => l.correct).length / all.length : 0 }
  })
  // 지치는 지점: 15장 넘는 판에서 10장씩 정답률
  const buckets: { c: number; n: number }[] = []
  for (const s of sessions.filter((x) => x.length >= 15))
    s.forEach((l, i) => {
      const b = Math.floor(i / 10)
      buckets[b] = buckets[b] ?? { c: 0, n: 0 }
      buckets[b].n++
      if (l.correct) buckets[b].c++
    })
  const fatigueCurve = buckets.map((b, i) => ({ from: i * 10 + 1, acc: b ? b.c / b.n : 0, n: b?.n ?? 0 })).filter((b) => b.n > 0)
  let fatigueAt: number | null = null
  const first = fatigueCurve[0]
  if (first && first.n >= 20)
    for (const b of fatigueCurve.slice(1))
      if (b.n >= 20 && b.acc < first.acc - 0.12) {
        fatigueAt = b.from - 1
        break
      }
  // 카드 종류별
  const skills = ['meaning', 'spelling', 'listening', 'sense']
    .map((skill) => {
      const ls = logs.filter((l) => l.skill === skill)
      return { skill, n: ls.length, acc: ls.length ? ls.filter((l) => l.correct).length / ls.length : 0 }
    })
    .filter((s) => s.n > 0)
  // 헷갈린 철자 (최근 것부터)
  const confusions = sorted
    .filter((l) => !l.correct && l.typed)
    .slice(-30)
    .reverse()
    .map((l) => {
      const w = byId.get(l.wordId)
      // 빈칸이 바뀐 꼴(preferred)이었으면 그 꼴과 견준다 (12/27)
      return { lemma: w ? (l.skill === 'spelling' ? spellAnswer(w, l.typed!, l.ex) : w.lemma) : '', typed: l.typed!, at: l.at }
    })
    .filter((c) => c.lemma && c.typed.toLowerCase() !== c.lemma.toLowerCase())
    .slice(0, 8)

  const n = obs.reduce((s, o) => s + o.wt, 0)
  const levelP: Partial<Record<Level, number>> = {}
  for (const lv of Object.keys(LEVEL_B) as Level[]) levelP[lv] = sig(theta - LEVEL_B[lv])
  return { ready: n >= 30, n: Math.round(n), theta, freqCoef: coef, checkPass: { n: checked.length, ok: checkedOk, rate: checkRate }, levelP, clusters, delta, slots, fatigueAt, fatigueCurve, skills, confusions, answers: logs.length }
}

/** 몇 분 동안은 다시 셈하지 않는다 (학습을 시작할 때마다 부르므로) */
let cache: { at: number; key: string; m: LearnerModel } | null = null
/** 재기·거르기·학습을 막 끝내 근거가 바뀌었을 때 (Duet T1: 끝 화면의 순위 변화가 5분 묵은 모델로 셈해져 새 결과가 안 보였다) */
export function invalidateModel(): void {
  cache = null
}
export async function learnerModel(settings: Settings, fresh = false): Promise<LearnerModel> {
  // 내 수준이나 시험 점수를 바꾸면 바로 다시 셈한다 (12/28 Duet Q13: 5분 동안 옛 값으로 단어를 골랐다)
  const key = JSON.stringify([settings.myGrade ?? null, settings.testScores ?? null])
  if (!fresh && cache?.key === key && Date.now() - cache.at < 5 * 60_000) return cache.m
  const m = (fresh ? null : await savedModel(settings)) ?? (await buildModel(settings))
  cache = { at: Date.now(), key, m }
  return m
}

/** 알 확률이 이 이상이면 「이미 알 듯한 단어」 */
export const LIKELY_KNOWN = 0.9

/**
 * 새 단어 순서 맞추기 (기록이 충분할 때만): 원래 순서(수준 차례)를 지키되
 * ① 알 확률 45~90%(조금 어려운 단어) → ② 45% 아래(너무 어려움) → ③ 90% 넘음(이미 알 듯) 순서로.
 * 같은 칸 안에서는 약한 묶음 단어를 먼저.
 * goal: 목표 수준. 목표 밖 단어는 목표 단어가 다 나온 뒤에 (12/22: B2 의 ① 칸이 떨어지는 12일째쯤부터 C1(② 칸)보다
 * moon, sky 같은 A2·B1 단어(① 칸)가 먼저 나왔다 — 빠른 거르기를 안 한 수준이면 하루 몇백 개씩)
 */
export function adaptOrder(m: LearnerModel, pool: Word[], goal: Level[] = []): Word[] {
  if (!m.ready) return pool
  const weak = new Set(m.clusters.filter((c) => c.delta < -0.3).map((c) => c.key))
  const rank = (w: Word) => {
    if (w.source === 'user') return -1
    const p = knowProb(m, w)
    const band = p > LIKELY_KNOWN ? 2 : p >= 0.45 ? 0 : 1
    const off = goal.length > 0 && !(w.level && goal.includes(w.level)) ? 1 : 0
    const isWeak = clustersOf(w).some((k) => weak.has(k))
    return off * 6 + band * 2 + (isWeak ? 0 : 1)
  }
  return pool
    .map((w, i) => ({ w, i, r: rank(w) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.w)
}
