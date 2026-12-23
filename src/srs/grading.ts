import { Rating, type Grade } from './scheduler'
import type { CardRow, LogRow, Skill } from '@/data/types'

/**
 * 자동 채점: 정답 여부 + 걸린 시간.
 * DET는 시간 제한이 있어서, 맞혀도 느리면 덜 익은 단어로 본다.
 */
const THRESHOLDS: Record<Exclude<Skill, 'meaning' | 'sense'>, { fast: number; slow: number }> = {
  spelling: { fast: 4_000, slow: 12_000 }, // Fill in the Blanks 제한 20초
  listening: { fast: 6_000, slow: 15_000 },
}

export function gradeTyped(skill: Exclude<Skill, 'meaning' | 'sense'>, correct: boolean, ms: number): Grade {
  if (!correct) return Rating.Again
  const t = THRESHOLDS[skill]
  if (ms <= t.fast) return Rating.Easy
  if (ms > t.slow) return Rating.Hard
  return Rating.Good
}

/**
 * 푸는 도중 접거나 펴서 시계가 멈췄던 답 (12/24): 빨라도 「알았음」까지만.
 * 멈춘 사이에도 머릿속으로는 떠올릴 수 있어서, 잰 시간만 보고 「바로 앎」을 주면 다음 복습이 너무 멀어진다.
 * 느린 쪽은 그대로 둔다: 멈춘 시간은 이미 빠져 있어 접고 펴느라 「겨우」가 되지는 않는다
 */
export const capBroken = (grade: Grade, broke: boolean): Grade => (broke && grade === Rating.Easy ? Rating.Good : grade)

export type SelfAnswer = 'again' | 'hard' | 'good'

/**
 * 뜻 카드: 스스로 채점. 뜻 보기까지 2.5초 안이고 "알았음"이면 Easy.
 * strict (12/9 C5, 내 기록에서 Easy 뒤 다음 복습 정답률이 목표보다 눈에 띄게 낮을 때 켜지고 한 번 켜지면 유지 — easyStrictNow):
 * 1.5초 안일 때만 Easy. 넘기기에 익숙해지면 2.5초는 쉽게 나오고, Easy 는 간격을 크게 늘려 섣불리 붙으면 다음 복습에서 잊는다.
 * 첫 두 번의 답(reps 0·1)은 strict 와 상관없이 applyReview 의 capFirstGrade 가 Good 으로 낮춘다 (12/10 P1).
 */
export function gradeSelf(answer: SelfAnswer, revealMs: number, strict?: { reps: number }): Grade {
  if (answer === 'again') return Rating.Again
  if (answer === 'hard') return Rating.Hard
  if (strict) return strict.reps >= 2 && revealMs <= 1_500 ? Rating.Easy : Rating.Good
  return revealMs <= 2_500 ? Rating.Easy : Rating.Good
}

/**
 * 첫 답 상한 (12/10 P1, 사용자 결정 ①): 뜻·다른 뜻 카드는 복습 0·1번째 답, 빈칸·듣기 카드는 첫 답이 빨라도 「알았음」까지만.
 * 새 단어를 본 몇 분 뒤 떠올리기는 2.5초 안에 쉽게 넘겨져, 「바로 앎」이면 다음 복습이 54일 뒤(빈칸·듣기는 140일 뒤)가 됐다.
 * 모든 꼴(뒤집기·슬라이더·고르기·쓰기·듣기)에 같이 걸리도록 applyReview 가 부른다.
 */
export function capFirstGrade(skill: Skill, reps: number, grade: Grade): Grade {
  if (grade !== Rating.Easy) return grade
  const first = skill === 'meaning' || skill === 'sense' ? reps < 2 : reps < 1
  return first ? Rating.Good : grade
}

/**
 * 첫 답 「바로 앎」의 크기 (12/10 P1 · 결정 ① 뒷부분을 폰 숫자로 정하려고, 리포트 한 줄):
 * first = 뜻 카드 첫 답 수 · easy = 그중 「바로 앎」(낮춰 넣은 답 포함) ·
 * far = 첫 답이 「바로 앎」이라 한 달 넘게 뒤로 가 있는 뜻 카드 (복습 1번 · 잊은 적 없음 · 「알아요」 단어 빼고)
 */
export function firstEasyStats(
  logs: Pick<LogRow, 'cardId' | 'skill' | 'at' | 'rating' | 'capped'>[],
  cards: (Pick<CardRow, 'id' | 'wordId' | 'skill' | 'due'> & { fsrs: { reps: number; lapses: number } })[],
  knownIds: Set<string>,
  now = Date.now(),
): { first: number; easy: number; far: number } {
  const firstLog = new Map<string, (typeof logs)[number]>()
  for (const l of logs) if (l.skill === 'meaning') {
    const f = firstLog.get(l.cardId)
    if (!f || l.at < f.at) firstLog.set(l.cardId, l)
  }
  const easyFirst = (l?: (typeof logs)[number]) => !!l && (l.rating === Rating.Easy || !!l.capped)
  let easy = 0
  for (const l of firstLog.values()) if (easyFirst(l)) easy++
  const far = cards.filter(
    (c) => c.skill === 'meaning' && c.fsrs.reps === 1 && c.fsrs.lapses === 0 && c.due > now + 30 * 86_400_000 && !knownIds.has(c.wordId) && firstLog.get(c.id)?.rating === Rating.Easy,
  ).length
  return { first: firstLog.size, easy, far }
}

export interface FollowUp {
  n: number
  acc: number
}

/** Easy 판정을 조일지: Easy 뒤 다음 복습을 30번 넘게 봤고 정답률이 85% 밑 (목표 90%) */
export const EASY_MIN_N = 30
export const EASY_MIN_ACC = 0.85

/**
 * 뜻 카드의 「바로 앎(Easy)」·「알았음(Good)」 뒤 다음 복습 정답률 (12/9 C5).
 * 같은 카드의 다음 답 중 12시간 넘게 뒤의 것(같은 판 다시 보기 말고 진짜 다음 복습)만 센다.
 * 12/10: 뒤집기 카드(fmt card, 그 전 기록은 꼴이 없음)만 센다 — 「빈칸으로」 모드의 쓰기 답은 「바로 앎」 기준이 다르다.
 */
export function easyCheck(logs: Pick<LogRow, 'cardId' | 'skill' | 'at' | 'rating' | 'correct' | 'fmt'>[]): { easy: FollowUp; good: FollowUp; strict: boolean } {
  const by = new Map<string, typeof logs>()
  for (const l of logs) if (l.skill === 'meaning' && (l.fmt === undefined || l.fmt === 'card')) (by.get(l.cardId) ?? by.set(l.cardId, []).get(l.cardId)!).push(l)
  const tally = { [Rating.Easy]: { n: 0, ok: 0 }, [Rating.Good]: { n: 0, ok: 0 } } as Record<number, { n: number; ok: number }>
  for (const ls of by.values()) {
    ls.sort((a, b) => a.at - b.at)
    for (let i = 0; i < ls.length - 1; i++) {
      const t = tally[ls[i].rating]
      if (!t) continue
      const next = ls.slice(i + 1).find((x) => x.at - ls[i].at >= 12 * 3_600_000)
      if (!next) continue
      t.n++
      if (next.correct) t.ok++
    }
  }
  const f = (t: { n: number; ok: number }): FollowUp => ({ n: t.n, acc: t.n ? t.ok / t.n : 0 })
  const easy = f(tally[Rating.Easy])
  return { easy, good: f(tally[Rating.Good]), strict: easy.n >= EASY_MIN_N && easy.acc < EASY_MIN_ACC }
}

/** 예측 기억률 구간 */
export const RECALL_BANDS: { label: string; lo: number; hi: number }[] = [
  { label: '0.8 밑', lo: 0, hi: 0.8 },
  { label: '0.8~0.9', lo: 0.8, hi: 0.9 },
  { label: '0.9 위', lo: 0.9, hi: Infinity },
]

/**
 * 예측 기억률 대 실제 (12/10 M2): 답하기 직전 예측(r)이 있는 답 중 같은 카드의 앞 답에서 12시간 넘게 지난 것만, 힌트 없이.
 * 같은 판에서 몇 분 뒤 다시 본 답은 예측도 실제도 100% 가까이라 섞이면 둘 다 그쪽으로 끌린다.
 * all 은 앞 답을 찾을 전체 기록 (recent 보다 넓어도 된다).
 */
export function recallCalibration(
  recent: Pick<LogRow, 'cardId' | 'skill' | 'at' | 'correct' | 'r' | 'hint'>[],
  all: Pick<LogRow, 'cardId' | 'at'>[] = recent,
): { answers: typeof recent; bands: { label: string; n: number; pred: number; actual: number }[] } {
  const times = new Map<string, number[]>()
  for (const l of all) (times.get(l.cardId) ?? times.set(l.cardId, []).get(l.cardId)!).push(l.at)
  for (const t of times.values()) t.sort((a, b) => a - b)
  const prevAt = (l: { cardId: string; at: number }) => {
    let p = -Infinity
    for (const x of times.get(l.cardId) ?? []) {
      if (x >= l.at) break
      p = x
    }
    return p
  }
  const answers = recent.filter((l) => typeof l.r === 'number' && !l.hint && l.at - prevAt(l) > 12 * 3_600_000)
  const bands = RECALL_BANDS.map(({ label, lo, hi }) => {
    const xs = answers.filter((l) => l.r! >= lo && l.r! < hi)
    return { label, n: xs.length, pred: xs.length ? xs.reduce((a, l) => a + l.r!, 0) / xs.length : 0, actual: xs.length ? xs.filter((l) => l.correct).length / xs.length : 0 }
  })
  return { answers, bands }
}

/**
 * 슬라이더 채점: 0~100 "얼마나 잘 떠올렸나". FSRS 는 4단계만 받으므로 구간으로 나눈다.
 * 0~24 몰랐음(Again) · 25~54 겨우(Hard) · 55~84 알았음(Good) · 85~100 바로(Easy)
 */
export const SLIDER_ZONES = [
  { min: 0, label: '몰랐음', tone: 'var(--danger)' },
  { min: 25, label: '겨우 떠올림', tone: 'var(--warning)' },
  { min: 55, label: '알았음', tone: 'var(--success)' },
  { min: 85, label: '바로 앎', tone: 'var(--primary)' },
] as const

export function sliderZone(v: number): number {
  return v >= 85 ? 3 : v >= 55 ? 2 : v >= 25 ? 1 : 0
}

export function gradeSlider(v: number, revealMs = 0, strict?: { reps: number }): Grade {
  const g = [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy][sliderZone(v)] as Grade
  // 엄격 모드(C5)는 슬라이더에도 (Duet L8): 슬라이더 답도 easyCheck 에 들어가 엄격 모드를 켜는데, 정작 슬라이더엔 걸리지 않았다
  if (g === Rating.Easy && strict && !(strict.reps >= 2 && revealMs <= 1_500)) return Rating.Good
  return g
}

/** 앞뒤 문장부호·따옴표 (12/20 K3: 자판이 넣은 마침표 「abandon.」을 틀림으로, 문장 만들기 L4 에선 시제 틀림으로 채점하던 것). 낱말 안·끝의 ' 는 남긴다 */
const EDGE = /^[\s.,!?;:"“”()[\]]+|[\s.,!?;:"“”()[\]]+$/g

/** 철자 비교: 대소문자·앞뒤 공백·앞뒤 문장부호 무시, 영국식/미국식은 단어 데이터의 forms 로 허용 */
export function normalize(s: string): string {
  return s.trim().toLowerCase().replace(/[’']/g, "'").replace(EDGE, '')
}

/** 견줄 때만: 띄어쓰기, 하이픈을 지운다 (12/10 Q3: ice cream, T-shirt, Wi-Fi, per cent 를 icecream, tshirt, wifi, percent 로 써도 맞게) */
const compact = (s: string) => normalize(s).replace(/[\s\-‐–]/g, '')

/**
 * 쓰기 답 판정 (12/10 Q3, 순수 함수라 시험이 붙는다). 빈칸 카드는 앞 글자(prefix)를 보여 주고 나머지를 쓰게 한다.
 * 맞음: 나머지만, 단어 전체, 앞 글자 + 쓴 것이 다른 철자(forms)이거나, 쓴 것 자체가 다른 철자.
 * forms 는 부르는 쪽이 이 자리에서 받아 줄 것만 넘긴다 — wordForms.acceptAlts (12/20 K2: Word.forms 를 통째로 넘기면 다른 불규칙 꼴까지 맞음)
 */
export function acceptTyped(typed: string, target: string, forms: string[] = [], prefix = ''): boolean {
  // 빈 답만 막는다. 끝이 문장부호인 표제어(etc.)에서 힌트를 끝까지 열고 「.」만 쳐도 맞게 (12/20 K3 뒤: compact('.') 가 '' 라 틀리던 것)
  if (!typed.trim()) return false
  const n = compact(typed)
  const rest = target.slice(prefix.length)
  const alts = forms.map(compact)
  return n === compact(rest) || n === compact(target) || compact(prefix + typed) === compact(target) || alts.includes(compact(prefix + typed)) || (!!n && alts.includes(n))
}
