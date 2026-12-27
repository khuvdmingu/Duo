import { db, getKV } from '@/db/db'
import { DEFAULT_SETTINGS, type CardRow, type Level, type Settings, type Word } from '@/data/types'
import { Rating, reviveCard, State } from './scheduler'

/*
 * 「원래 앎」 단어 졸업 (12/9 B3, 사용자 결정)
 * 거르기·「알아요」로 뺀 단어는 며칠 뒤 뜻 카드로 한 번 확인한다. 예전엔 확인을 맞혀도 새 카드의 첫 답이라
 * 4~5일 뒤 다시 나오고 그 뒤로도 복습 줄에 계속 섰다(A1~B1 만 2,581개). 철자·듣기 카드도 다음 날 함께 열렸다.
 * - 확인을 맞히면 다음 확인을 33일 뒤로 민다(FSRS 가 더 멀리 잡았으면 그대로). 안정도도 33일로 올려서
 *   그때 또 맞히면 FSRS 가 훨씬 멀리 보낸다(알았음 약 216일 · 바로 앎 365일 · 겨우 86일). 틀리면 지금처럼 배우는 단어로.
 * - 「원래 앎」인 동안은 철자·듣기 카드를 열지 않는다. 확인에서 틀려 배우는 단어가 되면 그때부터 연다.
 *   단 목표 수준(B2·C1)의 외래어(concept 「컨셉」)는 확인을 맞히면 연다 (12/9 사용자 결정): 뜻은 이미 알아도
 *   영어 철자·발음을 틀리기 쉽고(aesthetic ↔ 에스테틱) DET 빈칸 채우기·듣고 쓰기에서 걸린다.
 */

export const GRADUATE_DAYS = 33
const DAY = 86_400_000

/** 단어 id 로 고정된 0..n-1 (확인 날짜를 흩을 때, 같은 단어는 늘 같은 값) */
export function spreadOf(id: string, n: number): number {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0
  return Math.abs(h) % n
}
/** 졸업 뒤 다음 확인까지 날 수: 33±3일 (12/10 결정 ⑩ R9: 정확히 33일이면 하루에 몇백 장이 몰렸다) */
export const graduateDaysOf = (wordId: string): number => GRADUATE_DAYS - 3 + spreadOf(wordId, 7)
/**
 * 「알아요」 단어의 확인까지 날 수 (3차 A2): base(거르기 7일 · 학습 중 「알아요」 3일) + 대기 50장마다 하루 + 단어 id 로 고정한 0~3일, 길어도 28일.
 * 대기 = 이미 기다리는 확인 카드 수(이번에 만든 것 포함). 50장씩 시작 날을 하루씩 미루고 나흘에 흩으니 하루 50장 안팎이 된다.
 * 예전엔 7~10일로만 흩어 하루 1,000개를 거르면 나흘에 250장씩 몰렸다. (인계 문서의 「0~대기÷50 일」 폭 식은 한날 몰아 만들면
 * 앞쪽 날에 겹쳐 쌓여 이 식으로 바꿨다.) 학습 중 「알아요」는 대기가 50장 밑이면 예전처럼 딱 3일
 */
export function checkDaysOf(wordId: string, pending = 0, base = 7): number {
  const shift = Math.floor(pending / 50)
  const width = base >= 7 || shift > 0 ? 3 : 0
  return Math.min(28, base + shift + spreadOf(wordId, width + 1))
}
/** 시험 전 당기기 창 (일) — 3차 A3 사용자 결정 ② */
export const GOAL_PULL_DAYS = 21
/**
 * 창의 마지막 며칠은 당기는 날로 쓰지 않는다 (12/25 결정 「가」): 한 단어는 하루에 카드 한 장이라, 당긴 날에 같은 단어의 뜻 카드가
 * 먼저 나오면 빈칸이나 듣기 카드는 다음 날로 밀린다. 시험 당일에 걸린 카드는 밀릴 날이 없어 시험 전에 못 봤다 (가상 학습자 시험에서 세 번).
 * 그래서 앞 18일에만 흩고 마지막 3일은 밀린 카드가 나오는 날로 둔다 (앞 18일의 당긴 카드는 하루에 약 17% 는다)
 */
export const GOAL_PULL_SPARE = 3

/**
 * 빈칸·듣기 카드가 시험 전에 한 번은 나오게 (12/11 3차 A3, 사용자 결정 ② — 12/10 의 「21일 상한」 대신):
 * 다음 복습이 목표 날짜 뒤로 넘어가는데 시험 전 3주 안에 아직 안 본 카드는 그 3주의 앞 18일 가운데 하루(카드 id 로 고정해 흩음)부터 낸다.
 * 마지막 3일은 흩는 날에서 뺀다 (GOAL_PULL_SPARE).
 * 저장된 복습일은 그대로 두고 고를 때만 쓴다 — 목표 날짜를 바꿔도, 이미 멀리 잡힌 카드에도 걸리고, 목표 날짜가 지나면 아무 일도 안 한다.
 * 3주 안에 한 번 보면 다시 당기지 않는다(그 뒤 FSRS 간격이 시험을 넘어도 그대로).
 * 돌려주는 값: 당겨 낼 날의 0시(ms). 당길 카드가 아니면 null
 */
export function pulledDue(
  card: { id: string; skill: string; due: number; fsrs: { lastReviewAt: Date | string | null } },
  goalDate: string | undefined,
  now: number,
): number | null {
  if (!goalDate || (card.skill !== 'spelling' && card.skill !== 'listening')) return null
  const goalDay = new Date(`${goalDate}T00:00:00`).getTime()
  const goalEnd = goalDay + DAY - 1
  if (!Number.isFinite(goalDay) || now > goalEnd || card.due <= goalEnd) return null
  const windowStart = goalDay - (GOAL_PULL_DAYS - 1) * DAY
  const last = card.fsrs.lastReviewAt ? new Date(card.fsrs.lastReviewAt).getTime() : 0
  if (last >= windowStart) return null
  return windowStart + spreadOf(card.id, GOAL_PULL_DAYS - GOAL_PULL_SPARE) * DAY
}

/** 목표 날짜 끝(그날 23:59:59.999, ms). 날짜가 없거나 이상하면 null */
export function goalEndOf(goalDate: string | undefined): number | null {
  if (!goalDate) return null
  const t = new Date(`${goalDate}T00:00:00`).getTime()
  return Number.isFinite(t) ? t + DAY - 1 : null
}

/** 하나씩 거르기 「맞았어요」 단어의 확인까지 날 수: 7~10일 (12/10 결정 ⑩), 대기가 많으면 더 넓게 (3차 A2) */
export const screenCheckDaysOf = (wordId: string, pending = 0): number => checkDaysOf(wordId, pending, 7)

/** 철자·듣기 카드를 열지 않는 단어: 「원래 앎」(알아요·거르기로 뺐고 아직 확인에서 안 틀림). 목표 수준 외래어는 예외 */
export const keepsSkillsLocked = (w: Pick<Word, 'status' | 'loan' | 'level'> | undefined, goal: Level[] = []): boolean =>
  w?.status === 'known' && !(w.loan && w.level && goal.includes(w.level))

/** 지금 설정의 목표 수준 (트랜잭션 밖에서 읽는다) */
export async function goalLevels(): Promise<Level[]> {
  return (await getKV<Partial<Settings>>('settings', {})).goalLevels ?? DEFAULT_SETTINGS.goalLevels
}

/**
 * 확인을 맞힌 뜻 카드를 졸업시킨다: 다음 복습은 from 에서 33±3일 뒤(더 멀면 그대로), 안정도는 33일 이상.
 * grad 표시를 남긴다 — 재확인에서 틀리면 부풀린 안정도를 되돌리려고 (session.ts applyReview, 12/10 결정 ⑩).
 * 안정도가 이미 33일을 넘어 올려 주지 않은 카드에는 표시하지 않는다 (12/27: 오래 배운 단어까지 틀렸을 때 실제 기억을 버렸다).
 * 딱 33일이면 예전에 올려 준 카드라 표시를 단다
 */
export function graduateCard(c: CardRow, from: Date): CardRow {
  const fsrs = reviveCard(c.fsrs)
  const due = Math.max(fsrs.dueAt.getTime(), from.getTime() + graduateDaysOf(c.wordId) * DAY)
  const real = fsrs.stability > GRADUATE_DAYS
  if (due === fsrs.dueAt.getTime() && fsrs.stability >= GRADUATE_DAYS) return c.grad || real ? c : { ...c, grad: from.getTime() }
  const dueAt = new Date(due)
  return {
    ...c,
    due,
    ...(real ? {} : { grad: from.getTime() }),
    fsrs: { ...fsrs, stability: Math.max(fsrs.stability, GRADUATE_DAYS), state: State.Review, dueAt, scheduledDays: Math.round((due - from.getTime()) / DAY) },
  }
}

/**
 * 이미 쌓인 기록 옮기기 (Dexie v4, src/db/migrate.ts 가 자동 백업 뒤에 부른다). 몇 번 돌려도 결과가 같다.
 * - 확인을 「알았음」 이상으로 맞힌 「원래 앎」 단어의 뜻 카드: 마지막 복습(없으면 확인한 때)에서 33일 뒤로
 * - 「원래 앎」 단어의 철자·듣기 카드 중 열렸지만 한 번도 안 푼 것: 다시 잠금
 * - 단 목표 수준 외래어는 확인을 맞혔으면 철자·듣기를 연다(잠겨 있으면 내일부터), 확인 전이면 그대로 둔다
 */
export async function migrateGraduates(now = new Date()): Promise<{ graduated: number; relocked: number; opened: number }> {
  const goal = await goalLevels()
  const tomorrow = new Date(now)
  tomorrow.setHours(0, 0, 0, 0)
  tomorrow.setDate(tomorrow.getDate() + 1)
  return db.transaction('rw', db.words, db.cards, db.logs, async () => {
    const known = await db.words.where('status').equals('known').toArray()
    if (!known.length) return { graduated: 0, relocked: 0, opened: 0 }
    const byWord = new Map<string, CardRow[]>()
    for (const c of await db.cards.where('wordId').anyOf(known.map((w) => w.id)).toArray()) (byWord.get(c.wordId) ?? byWord.set(c.wordId, []).get(c.wordId)!).push(c)
    const changed: CardRow[] = []
    let graduated = 0
    let relocked = 0
    let opened = 0
    for (const w of known) {
      const locked = keepsSkillsLocked(w, goal)
      for (const c of byWord.get(w.id) ?? []) {
        if (c.skill === 'meaning') {
          const check = w.decision?.check
          // 재확인까지 본 단어는 건너뛴다 (12/14 A8): 복원할 때마다 재확인 통과로 뗀 졸업 표시가 다시 붙었다
          if (!check?.ok || w.decision?.recheck || c.fsrs.reps === 0 || c.fsrs.lapses > 0) continue
          // 「겨우」나 힌트, 4지선다로 맞힌 확인은 졸업시키지 않는다 (session.ts applyReview, 12/10 결정 ⑩).
          // 12/27: 여기서는 가리지 않아서, 백업을 되돌릴 때마다 그런 카드가 33일 뒤로 밀렸다
          if (!c.grad && (await db.logs.where('cardId').equals(c.id).and((l) => l.at === check.at && (l.rating < Rating.Good || !!l.hint)).count())) continue
          const last = c.fsrs.lastReviewAt ? new Date(c.fsrs.lastReviewAt) : new Date(check.at)
          const g = graduateCard(c, last)
          if (g !== c) {
            changed.push(g)
            graduated++
          }
        } else if (c.skill === 'spelling' || c.skill === 'listening') {
          // 「철자만 틀림」으로 직접 연 카드는 그대로 둔다 (12/10 S2)
          if (locked && c.unlocked === 1 && c.fsrs.reps === 0 && c.openedBy !== 'miss') {
            changed.push({ ...c, unlocked: 0 })
            relocked++
          } else if (!locked && c.unlocked === 0 && w.decision?.check?.ok) {
            changed.push({ ...c, unlocked: 1, due: tomorrow.getTime(), fsrs: { ...reviveCard(c.fsrs), dueAt: tomorrow } })
            opened++
          }
        }
      }
    }
    if (changed.length) await db.cards.bulkPut(changed)
    return { graduated, relocked, opened }
  })
}
