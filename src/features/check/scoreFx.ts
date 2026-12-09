import type { Level } from '@/data/types'
import { LEVELS } from '@/data/types'
import type { Rank } from '@/srs/rank'
import type { YesNoAnswer } from './yesno'

/*
 * 거르기·어휘량 재기 결과의 점수 연출 (12/9): 오르내림 종류, 응원 한마디, 숫자로 보기에 쓰는 계산.
 * 화면은 ScoreReveal.tsx. 여기는 계산만 (시험: scoreFx.test.ts)
 */

export type ScoreMood = 'first' | 'tierUp' | 'bigUp' | 'up' | 'same' | 'down' | 'bigDown' | 'tierDown'
/** 이만큼(단어) 넘게 움직이면 「크게」 */
export const BIG_MOVE = 30

export function moodOf(before: Rank | null, after: Rank): ScoreMood {
  if (!before?.measured) return 'first'
  if (after.tier.from > before.tier.from) return 'tierUp'
  if (after.tier.from < before.tier.from) return 'tierDown'
  const d = after.words - before.words
  if (d >= BIG_MOVE) return 'bigUp'
  if (d > 0) return 'up'
  if (d === 0) return 'same'
  if (d > -BIG_MOVE) return 'down'
  return 'bigDown'
}

export const isUp = (m: ScoreMood) => m === 'tierUp' || m === 'bigUp' || m === 'up' || m === 'first'
export const isDown = (m: ScoreMood) => m === 'tierDown' || m === 'bigDown' || m === 'down'

/** 95% 범위의 반폭 (단어) */
export const halfWidth = (r: Rank) => Math.round((r.high - r.low) / 2)

type Kind = 'placement' | 'screening' | 'study'
const pick = <T,>(xs: T[], seed: number) => xs[Math.abs(Math.floor(seed)) % xs.length]

/** 「실버로」 · 「새싹으로」: 마지막 글자 받침에 맞춘 (으)로 (ㄹ 받침은 「로」) */
export function ro(word: string): string {
  const c = word.charCodeAt(word.length - 1) - 0xac00
  if (c < 0 || c > 11171) return `${word}(으)로`
  const jong = c % 28
  return word + (jong === 0 || jong === 8 ? '로' : '으로')
}

/**
 * 응원: 캐릭터 머리 위 짧은 말(say) + 아래 한 줄(line).
 * - 거르기에서 내려가면: 실력이 준 게 아니라 추정이 실제 기록으로 바뀐 것 → 외울 단어를 찾았다고 말해 준다
 * - 재기에서 범위 안으로 내려가면: 재기 한 번의 흔들림일 수 있다고 말해 준다
 */
export function cheerOf(mood: ScoreMood, before: Rank | null, after: Rank, kind: Kind, seed = Date.now(), knownRate?: number): { say: string; line: string } {
  const d = before ? Math.abs(after.words - before.words) : 0
  const tier = after.tier.name
  // 학습·복습 끝 (12/9): 복습으로 기억이 단단해지면 오르고, 틀리면 그 단어 기억 확률이 내려가서 조금 내린다
  if (kind === 'study') {
    switch (mood) {
      case 'first':
        return { say: '첫 기록!', line: '오늘 공부까지 넣은 첫 점수예요. 내일부터 오르는 게 보여요' }
      case 'tierUp':
        return { say: '해냈다!', line: `${ro(tier)} 올라섰어요! 오늘 공부가 등급을 넘겼어요` }
      case 'bigUp':
        return { say: '쑥 올랐다!', line: pick([`+${d}단어! 오늘 공부가 점수로 확 보여요`, '복습한 만큼 기억이 단단해졌어요'], seed) }
      case 'up':
        return { say: '올랐어요', line: pick([`+${d}단어, 오늘도 한 칸 쌓았어요`, '외운 게 점수로 남았어요', '복습할수록 잊을 확률이 줄어요'], seed) }
      case 'same':
        return { say: '그대로예요', line: pick(['오늘 기억을 지켜 냈어요. 복습은 안 까먹는 공부예요', '점수는 그대로, 기억은 더 오래가요'], seed) }
      case 'down':
      case 'bigDown':
        return { say: '살짝 내려갔어요', line: pick(['헷갈린 단어가 있어서 조금 내려갔어요. 곧 다시 나와서 금방 돌아와요', '틀린 단어를 찾은 판이에요. 다음 복습에서 되찾아요'], seed) }
      case 'tierDown':
        return { say: '한 칸 내려왔어요', line: `${ro(tier)} 내려왔지만 틀린 단어가 곧 다시 나와요. 몇 판이면 돌아가요` }
    }
  }
  // 거르기에서 거의 다 알았는데 내려감: 「알아요」 단어는 확인 카드를 맞히기 전까지 조금 낮춰 세서 그렇다 (외울 단어를 찾은 게 아님)
  if (kind === 'screening' && isDown(mood) && (knownRate ?? 0) >= 0.8)
    return {
      say: mood === 'tierDown' ? '한 칸 내려왔어요' : '살짝 내려갔어요',
      line: '거의 다 알았는데 내려간 건, 확인 전 단어는 조금 낮춰 계산해서예요. 일주일 뒤 확인 카드를 맞히면 다시 올라가요',
    }
  const narrowed = before?.measured ? halfWidth(before) - halfWidth(after) : 0
  const inRange = d <= halfWidth(after)
  switch (mood) {
    case 'first':
      return { say: '첫 기록!', line: pick(['여기가 출발선이에요. 이제 올라갈 일만 남았어요', '첫 점수가 나왔어요. 거르고 외울수록 이 숫자가 움직여요'], seed) }
    case 'tierUp':
      return { say: '해냈다!', line: pick([`${ro(tier)} 올라섰어요! 오늘 한 거 자랑해도 돼요`, '한 칸 올라갔어요. 이 기세 그대로 가요'], seed) }
    case 'bigUp':
      return {
        say: '쑥 올랐다!',
        line:
          kind === 'screening'
            ? pick([`+${d}단어! 생각보다 훨씬 많이 알고 있었네요`, '아는 걸 확인한 만큼 점수가 올라갔어요', `+${d}단어. 이미 아는 단어가 이렇게 많았어요`], seed)
            : pick([`+${d}단어! 지난번보다 확실히 늘었어요`, '배운 게 점수로 보이기 시작했어요'], seed),
      }
    case 'up':
      return { say: '올랐어요', line: pick([`+${d}단어, 한 걸음씩 쌓이고 있어요`, '작아 보여도 이게 쌓이면 한 등급이에요', '꾸준히 오르는 중이에요'], seed) }
    case 'same':
      return { say: '그대로예요', line: narrowed >= 5 ? `점수는 그대로지만 범위가 ±${narrowed}단어 좁아졌어요. 더 정확해진 거예요` : pick(['흔들리지 않는 실력이에요', '오늘은 다지는 날. 내일 또 올라가요'], seed) }
    case 'down':
    case 'bigDown':
      if (kind === 'placement' && inRange) return { say: '살짝 흔들렸어요', line: '재기 한 번은 조금씩 흔들려요. 범위 안이라 걱정 안 해도 돼요' }
      return {
        say: mood === 'down' ? '살짝 내려갔어요' : '괜찮아요!',
        line:
          kind === 'screening'
            ? pick(['외울 단어를 제대로 찾았어요. 이제 그 단어부터 배우면 돼요', '실력이 준 게 아니라 추정이 더 정확해진 거예요', '모르는 걸 찾은 게 오히려 이득이에요'], seed)
            : pick(['몇 판 복습하면 금방 돌아가요', '숫자보다 어디를 외울지 아는 게 더 중요해요'], seed),
      }
    case 'tierDown':
      return { say: '한 칸 내려왔어요', line: kind === 'screening' ? `${ro(tier)} 내려왔지만 외울 단어가 정확해졌어요. 다시 올라가요` : `${ro(tier)} 내려왔어요. 복습 몇 판이면 돌아가요` }
  }
}

/** 이번 거르기 한 판: 수준별 맞힌 수와 한 단어에 쓴 평균 시간 */
export interface SessionStats {
  byLevel: { level: Level; ok: number; n: number }[]
  /** 한 단어 평균 (ms, 30초 넘게 멈춘 건 30초로) */
  avgMs: number
}

export function sessionOf(answers: YesNoAnswer[]): SessionStats | undefined {
  const real = answers.filter((a) => a.item.real && a.item.word?.level)
  if (!real.length) return undefined
  const by = new Map<Level, { ok: number; n: number }>()
  for (const a of real) {
    const x = by.get(a.item.word!.level as Level) ?? { ok: 0, n: 0 }
    x.n++
    if (a.yes) x.ok++
    by.set(a.item.word!.level as Level, x)
  }
  return {
    byLevel: LEVELS.filter((l) => by.has(l)).map((level) => ({ level, ...by.get(level)! })),
    avgMs: Math.round(real.reduce((s, a) => s + Math.min(30_000, a.ms), 0) / real.length),
  }
}

/** 하루 기록(rankHistory) → 최근 30일 추세: 하루 몇 단어씩, 다음 등급까지 며칠 */
export interface Trend {
  points: { t: number; words: number }[]
  /** 하루 평균 변화 (단어, 최소제곱 기울기) */
  perDay: number
  /** 이 속도면 다음 등급까지 (일). 오르지 않거나 1년 넘으면 null */
  daysToNext: number | null
}

const DAY = 86_400_000
const dayMs = (day: string) => new Date(`${day}T00:00:00`).getTime()

export function trendOf(hist: { day: string; words: number }[], toNext: number, now = Date.now()): Trend | null {
  const points = hist.map((h) => ({ t: dayMs(h.day), words: h.words })).filter((p) => p.t >= now - 30 * DAY && Number.isFinite(p.t)).sort((a, b) => a.t - b.t)
  if (points.length < 3 || points.at(-1)!.t - points[0].t < 4 * DAY) return points.length >= 2 ? { points, perDay: 0, daysToNext: null } : null
  const n = points.length
  const mx = points.reduce((s, p) => s + p.t / DAY, 0) / n
  const my = points.reduce((s, p) => s + p.words, 0) / n
  let num = 0
  let den = 0
  for (const p of points) {
    num += (p.t / DAY - mx) * (p.words - my)
    den += (p.t / DAY - mx) ** 2
  }
  const perDay = den ? Math.round((num / den) * 10) / 10 : 0
  const days = perDay >= 0.5 && toNext > 0 ? Math.ceil(toNext / perDay) : null
  return { points, perDay, daysToNext: days !== null && days <= 365 ? days : null }
}
