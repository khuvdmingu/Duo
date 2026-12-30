import { getKV, setKV } from '@/db/db'
import type { Word } from '@/data/types'
import { learnerModel } from '@/srs/model'
import { studyPace } from '@/srs/pace'
import { dailyNewTarget } from '@/srs/progress'
import { labOn } from './lab'
import { composeReady } from '@/features/compose/round'
import { buildMeaningRound } from '@/features/study/ConfuseScreen'
import { dayKey } from '@/srs/streak'
import { chooseRiddle, riddleToday } from './riddle'
import { checkCardSec, dueCounts, getSettings, introducedToday, newWordBudget, newWordPool, pickFrom, studyStartLevel } from '@/srs/session'

/*
 * 도파민 모드 「다음 판 고르기」 (12/24). 근거: 리서치/Duo-재미UX/근거검증-2026-12-23.md
 * - 스스로 고른 것은 더 하고 싶고 조금 더 잘 기억한다 (Patall 2008, Murty 2015, Ding 2021). 근거 세기는 중간
 * - 고른 다음에 상을 주면 그 효과가 줄어든다 (Patall 2008) → 상, 점수, 재화 없음
 * - 고를 것은 셋만. 판이 끝난 뒤에만 묻고, 「홈으로」가 늘 같은 크기로 옆에 있다
 * - 새 단어는 오늘 몫과 오늘 시간이 남았을 때만 (홈의 권장 수와 같은 계산). 늦은 밤이나 많이 틀린 판 뒤에도 권하지 않는다
 * - 새 단어 묶음은 넓은 주제(일과 돈, 자연과 환경)로만 묶는다. 뜻이 서로 비슷한 말끼리 묶으면 헷갈려서(Tinkham 1993),
 *   같은 의미 묶음은 두 개까지, 비슷한 철자는 따로 두는 평소 규칙(pickFrom)을 그대로 지난다
 */
export const NEXT_NEW = 10
/** 새 단어가 이보다 적게 남았으면 묶음으로 내지 않는다 */
export const NEXT_MIN = 5
/** 한 판에 같이 내는 복습 */
export const NEXT_REVIEWS = 10
/** 우선순위 앞쪽에서만 고른다: 주제에 맞추느라 뒤쪽 단어가 먼저 나오지 않게 */
export const POOL_HEAD = 300

export const NEXT_TOPICS: Record<string, { emoji: string; name: string }> = {
  campus: { emoji: '🎓', name: '학교와 공부' },
  work: { emoji: '💼', name: '일과 돈' },
  science: { emoji: '🔬', name: '과학과 기술' },
  health: { emoji: '🩺', name: '몸과 건강' },
  society: { emoji: '⚖️', name: '사회와 법' },
  nature: { emoji: '🌿', name: '자연과 환경' },
  daily: { emoji: '🏠', name: '일상' },
  culture: { emoji: '🎬', name: '문화와 여가' },
  feeling: { emoji: '💗', name: '감정과 성격' },
  thinking: { emoji: '💭', name: '생각과 말' },
  change: { emoji: '📈', name: '변화와 정도' },
  relation: { emoji: '🔗', name: '관계와 비교' },
}

export type LightGo = 'reading' | 'confuse' | 'confuse-meaning' | 'compose' | 'sound' | 'radio' | 'riddle'
/** 새 단어도 복습도 없을 때 채우는 가벼운 코너 */
export const LIGHT: Record<LightGo, { emoji: string; title: string; sub: string; sound?: boolean }> = {
  reading: { emoji: '📖', title: '재미있는 지문 한 편', sub: '배운 단어가 나오는 짧은 글이에요' },
  confuse: { emoji: '👀', title: '헷갈리는 철자', sub: '비슷하게 생긴 단어를 구별해요' },
  'confuse-meaning': { emoji: '🧠', title: '비슷한 뜻', sub: '문장에 맞는 단어를 골라요' },
  compose: { emoji: '✍️', title: '문장 만들기', sub: '한글 뜻을 보고 영어로 써요' },
  sound: { emoji: '👂', title: '귀 훈련', sub: '비슷한 소리를 듣고 골라요', sound: true },
  radio: { emoji: '📻', title: '라디오 한 편', sub: '단어 이야기를 듣기만 해요', sound: true },
  riddle: { emoji: '🔍', title: '하루 한 단어', sub: '단서를 보고 오늘의 단어를 맞혀요' },
}

export type NextChoice =
  | { kind: 'review'; reviews: number }
  | { kind: 'new'; topic: string; ids: string[]; sample: string[]; reviews: number }
  | { kind: 'go'; to: LightGo }

/** 고른 다음 판: 새 단어는 화면에 보여 준 바로 그 단어들 */
export interface NextPlan {
  newIds: string[]
  maxReviews: number
}
export const planOf = (c: Exclude<NextChoice, { kind: 'go' }>): NextPlan => (c.kind === 'review' ? { newIds: [], maxReviews: c.reviews } : { newIds: c.ids, maxReviews: c.reviews })

/** 새 단어를 권하지 않을 때: 늦은 밤이거나, 열 장 넘게 풀었는데 많이 틀린 판 */
export function isTired(o: { cards: number; correct: number; hour: number }): boolean {
  return o.hour >= 23 || o.hour < 5 || (o.cards >= 10 && o.correct / o.cards < 0.6)
}

type PickCtx = Parameters<typeof pickFrom>[2]
const topicKey = (w: Word) => (w.tags ?? []).find((t) => t in NEXT_TOPICS)

/** 주제마다 이번에 낼 수 있는 묶음. 단어마다 첫 주제 하나로만 세어서 두 묶음에 같은 단어가 없다 */
export function topicBundles(pool: readonly Word[], n: number, ctx: PickCtx): Map<string, Word[]> {
  const by = new Map<string, Word[]>()
  for (const w of pool.slice(0, POOL_HEAD)) {
    const k = topicKey(w)
    if (k) by.set(k, [...(by.get(k) ?? []), w])
  }
  const out = new Map<string, Word[]>()
  for (const [k, ws] of by) {
    const picked = pickFrom(ws, n, ctx)
    if (n >= NEXT_MIN && picked.length === n) out.set(k, picked)
  }
  return out
}

function shuffled<T>(xs: readonly T[], rnd: () => number): T[] {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** 셋 고르기: 복습이 남았으면 늘 첫째, 새 단어 묶음은 둘까지(최근에 보여 준 주제는 뒤로), 모자라면 가벼운 코너 */
export function chooseNext(o: { due: number; bundles: Map<string, Word[]>; light: readonly LightGo[]; recent: readonly string[]; rnd?: () => number }): NextChoice[] {
  const rnd = o.rnd ?? Math.random
  const reviews = Math.min(o.due, NEXT_REVIEWS)
  const out: NextChoice[] = reviews ? [{ kind: 'review', reviews }] : []
  const topics = shuffled([...o.bundles.keys()], rnd).sort((a, b) => Number(o.recent.includes(a)) - Number(o.recent.includes(b)))
  for (const topic of topics.slice(0, 2)) {
    const ws = o.bundles.get(topic)!
    out.push({ kind: 'new', topic, ids: ws.map((w) => w.id), sample: ws.slice(0, 3).map((w) => w.lemma), reviews })
  }
  for (const to of shuffled(o.light, rnd).slice(0, 3 - out.length)) out.push({ kind: 'go', to })
  return out
}

/** 판이 끝났을 때 한 번. headset 은 학습 화면이 마지막으로 본 이어폰 상태 */
export async function loadNext(o: { cards: number; correct: number; soundOff: boolean; headset: boolean | null }, now = new Date()): Promise<{ choices: NextChoice[]; tired: boolean }> {
  const s = await getSettings()
  const tired = isTired({ cards: o.cards, correct: o.correct, hour: now.getHours() })
  const [dc, already, target, pace, sec, recent] = await Promise.all([
    dueCounts(now.getTime(), o.headset),
    introducedToday(),
    dailyNewTarget(s),
    studyPace(now.getTime()),
    checkCardSec(),
    getKV<string[]>('nextTopics', []),
  ])
  let room = newWordBudget(target.value, dc.due - dc.deep, already, pace, { n: dc.checks, sec })
  if (tired || s.reviewMode === 'reviewOnly' || (s.reviewMode === 'reviewFirst' && dc.due > 0)) room = 0
  let bundles = new Map<string, Word[]>()
  if (room >= NEXT_MIN) {
    const model = s.adaptive !== false ? await learnerModel(s) : null
    const { pool, ctx } = await newWordPool(s.newDifficulty, s.goalLevels, await studyStartLevel(s), model)
    bundles = topicBundles(pool, Math.min(NEXT_NEW, room), { ...ctx, round: NEXT_NEW })
  }
  // 지금 할 수 없는 연습은 권하지 않는다 (12/28: 배운 단어가 적으면 「문장 만들기」를 눌러도 시작할 수 없었다)
  const today = labOn('riddle', s) ? await riddleToday(now) : 'solved'
  const can: Partial<Record<LightGo, boolean>> = {
    riddle: today === 'open' || (today === 'new' && !!(await chooseRiddle(dayKey(now), now))),
    compose: await composeReady(now.getTime()),
    'confuse-meaning': (await buildMeaningRound()).length > 0,
  }
  const light = (Object.keys(LIGHT) as LightGo[]).filter((k) => !(LIGHT[k].sound && o.soundOff) && can[k] !== false)
  const choices = chooseNext({ due: dc.due, bundles, light, recent })
  const shown = choices.flatMap((c) => (c.kind === 'new' ? [c.topic] : []))
  if (shown.length) await setKV('nextTopics', [...shown, ...recent].slice(0, 4))
  return { choices, tired }
}
