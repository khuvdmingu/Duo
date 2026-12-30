import { db, getKV, setKV } from '@/db/db'
import { autoBackup } from '@/backup/backup'
import type { CardRow, Decision, LogRow, PlacementResult, PosAsked, Word } from '@/data/types'
import { countComposeLog, dropComposeDays } from '@/features/compose/round'
import { goalLevels, graduateCard, keepsSkillsLocked } from './graduate'
import { Rating, reviveCard, schedulerFor, type Grade } from './scheduler'
import type { MeaningMix } from './meaningMix'
import { senseKey } from './pos'
import { forgetDeep } from './depth'
import { UNLOCK_STABILITY, failedCheckAt } from './session'
import { isSnoozed } from './snooze'
import { addDays, keptDay, type DayMap } from './streak'

/*
 * 공부 기록 되돌리기: 고른 날짜(from~to, 둘 다 포함)에 한 공부를 없던 일로 한다.
 * - 그 기간에 처음 배우거나 「아는 단어」로 뺀 단어 → 다시 「새 단어」로 (카드·답 기록 모두 지움)
 * - 전에 배우던 단어 → 그 기간 답 기록만 지우고, 남은 기록으로 복습 간격(FSRS)을 처음부터 다시 셈
 * - 출석·연속 학습·어휘량 재기·등급 기록·지문 기록에서도 그 기간을 지운다
 * - 그 기간의 빠른 거르기 기록(db.batches)도 지운다 — 뺀 단어는 위에서 새 단어로 돌아갔고, 「통과 못 함」·「되돌림」 기록이 남으면
 *   그 수준의 빠른 거르기를 계속 막는다 (fastAllowed). 그 전에 만든 기록을 이 기간에 되돌린 것은 그대로 둔다 (단어를 다시 빼 줄 수는 없다)
 * - 문장 만들기: 그 기간의 기록 줄을 지우고 약점 수·하루 판 수를 남은 기록에 맞춘다 (compose/round.ts dropComposeDays)
 * 지우기 전에 자동 백업을 하나 만든다 (설정 「학습 기록 백업」에서 되살릴 수 있음).
 */
// 다시 잠그는 기준은 여는 기준과 같게 (12/14 A3: 여기만 옛 값 1일이었다 — 지금 규칙은 session.ts 의 4일)
const UNLOCK_REPS = 1

export interface ResetPlan {
  from: string
  to: string
  /** 지울 답 기록 */
  logs: number
  /** 다시 새 단어가 되는 단어 (그 기간에 처음 배움) */
  newAgain: number
  /** 다시 새 단어가 되는 단어 (그 기간에 「아는 단어」로 뺌) */
  knownAgain: number
  /** 복습 간격을 다시 셀 카드 (전에 배우던 단어) */
  replay: number
  /** 지울 하루 기록 (출석·연속 학습 칸) */
  days: number
  /** 지울 빠른 거르기 기록 (그 기간에 한 것: 적용 중·통과 못 함·되돌림 모두) */
  batches: number
  /** 지울 문장 만들기 기록 줄 */
  compose: number
}

const startOf = (day: string) => new Date(`${day}T00:00:00`).getTime()
/** 다음 날 0시. 서머타임이 바뀌는 날은 23시간이나 25시간이라 24시간을 더하지 않는다 (12/27) */
const endOf = (day: string) => startOf(addDaysKey(day, 1))

async function collect(from: string, to: string) {
  const start = startOf(from)
  const end = endOf(to)
  const inRange = (t?: number) => t !== undefined && t >= start && t < end
  const logsIn = await db.logs.where('at').between(start, end, true, false).toArray()
  // 그 기간에 처음 배웠거나 아는 단어로 뺀 단어 중, 그 전엔 답한 적이 없는 단어 → 통째로 새 단어로
  const touched = await db.words.filter((w) => inRange(w.introducedAt) || inRange(w.decision?.at) || inRange(w.screened?.at)).toArray()
  const revert: { id: string; known: boolean; out: boolean }[] = []
  for (const w of touched) {
    // 그 전에 「알아요」로 뺐고 이 기간에는 확인에서 틀리기만 한 단어: 새 단어가 아니라 확인을 기다리는 단어로 돌린다 (12/27)
    if (failedCheckAt(w) && !inRange(w.decision?.at) && !inRange(w.screened?.at)) continue
    const before = await db.logs.where('wordId').equals(w.id).and((l) => l.at < start).count()
    if (!before) revert.push({ id: w.id, known: w.status === 'known' || w.decision?.kind === 'known', out: w.status === 'suspended' })
  }
  const revertIds = new Set(revert.map((r) => r.id))
  const replayCards = [...new Set(logsIn.filter((l) => !revertIds.has(l.wordId)).map((l) => l.cardId))]
  const days = Object.keys(await getKV<DayMap>('days', {})).filter((k) => k >= from && k <= to)
  const batches = await db.batches.where('at').between(start, end, true, false).primaryKeys()
  return { start, end, inRange, logsIn, revert, revertIds, replayCards, days, batches }
}

/** 되돌리면 무엇이 바뀌는지 (아직 바꾸지 않음) */
export async function planReset(from: string, to: string): Promise<ResetPlan> {
  const c = await collect(from, to)
  // 새 단어로 돌아가는 단어는 그 뒤에 한 답까지 모두 지운다 (12/25: 그 수가 빠져 실제보다 적게 알렸다)
  const reverted = c.revertIds.size ? await db.logs.where('wordId').anyOf([...c.revertIds]).count() : 0
  return {
    from,
    to,
    logs: c.logsIn.filter((l) => !c.revertIds.has(l.wordId)).length + reverted,
    newAgain: c.revert.filter((r) => !r.known && !r.out).length,
    knownAgain: c.revert.filter((r) => r.known && !r.out).length,
    replay: c.replayCards.length,
    days: c.days.length,
    batches: c.batches.length,
    compose: await countComposeLog(from, to),
  }
}

interface Replayed {
  card: CardRow
  /** 남은 기록으로 다시 본 「알아요」 확인과 재확인 */
  check?: Mark
  recheck?: Mark
}
type Mark = NonNullable<Decision['check']>

/**
 * 남은 답 기록으로 카드 하나의 복습 간격을 처음부터 다시 셈.
 * 「알아요」로 뺀 단어의 뜻 카드는 채점할 때(session.ts applyReview)와 같은 졸업 규칙을 따른다
 * (12/27: 졸업이 빠져 33일 뒤 확인이 5일 뒤로 바뀌었고, 졸업 표시는 남아 다시 졸업하지도 못했다)
 */
async function replayCard(old: CardRow, logs: LogRow[], w?: Word): Promise<Replayed> {
  const { grad: _g, spelled: _s, ...bare } = old
  const sched = await schedulerFor(old.skill)
  if (!logs.length) {
    const fresh = sched.newCard({ now: new Date() })
    return { card: { ...bare, fsrs: fresh, due: fresh.dueAt.getTime() } }
  }
  const knownFrom = old.skill === 'meaning' && w?.decision?.kind === 'known' ? w.decision.at : Infinity
  let card: CardRow = { ...bare, fsrs: sched.newCard({ now: new Date(logs[0].at) }) }
  let check: Mark | undefined
  let recheck: Mark | undefined
  for (const l of logs) {
    const now = new Date(l.at)
    const ok = l.rating !== Rating.Again
    const before = reviveCard(card.fsrs)
    const f = sched.review({ card: before, grade: l.rating as Grade, now }).card
    const { grad, ...rest } = card
    card = { ...rest, fsrs: f, due: f.dueAt.getTime() }
    // 확인을 기다리거나 졸업해 있는 동안만 (한 번 틀리면 배우는 단어가 된다)
    if (l.at < knownFrom || check?.ok === false || recheck?.ok === false) continue
    if (grad) {
      recheck = { at: l.at, ok }
      if (!ok) {
        const fresh = sched.review({ card: sched.newCard({ now, cardId: old.id }), grade: Rating.Again, now }).card
        card = { ...card, fsrs: { ...fresh, lapses: before.lapses + 1 }, due: fresh.dueAt.getTime() }
      }
    } else if (ok && !recheck && l.rating >= Rating.Good && !l.hint) card = graduateCard(card, now)
    // 「10문제」 확인은 볼 때마다 확인 결과를 새로 적는다 (DecisionsScreen)
    if (!grad && (!check || l.fmt === 'check')) check = { at: l.at, ok }
    // 통과한 뒤 졸업 전에 틀린 것도 applyReview 처럼 적고, 그 뒤로는 배우는 단어로 센다 (12/28)
    else if (!grad && !ok) recheck = { at: l.at, ok }
  }
  if (old.skill === 'spelling' && logs.some((l) => l.correct)) card = { ...card, spelled: 1 }
  return { card, check, recheck }
}

/** 다시 센 결과에 맞춰 「알아요」 단어의 확인 기록과 상태를 고친다. 그 기간 밖에서 적은 확인은 답 기록이 없어도 남긴다 */
function redecide(w: Word, r: Replayed, inRange: (t?: number) => boolean): Partial<Word> {
  const d = w.decision
  if (d?.kind !== 'known') return {}
  const keep = (m?: Mark) => (m && !inRange(m.at) ? m : undefined)
  const { check: c0, recheck: r0, ...base } = d
  const check = r.check ?? keep(c0)
  const recheck = r.recheck ?? keep(r0)
  const decision: Decision = { ...base, ...(check ? { check } : {}), ...(recheck ? { recheck } : {}) }
  // 그 기간에 확인에서 틀려 배우는 단어가 됐던 것: 남은 기록에도 틀린 답이 있으면 그때로, 없으면 다시 아는 단어로
  if (w.status !== 'learning' || !failedCheckAt(w) || !inRange(w.introducedAt)) return { decision }
  const failed = [check, recheck].find((m) => m?.ok === false)
  return failed ? { decision, introducedAt: failed.at } : { decision, status: 'known', introducedAt: undefined }
}

/** 가장 길게 이어진 연속 학습 일수 (streakOf 와 같은 기준으로: 실험실 「연속 기록 다시 짜기」로 이어진 날도 든다, 12/25) */
function longestRun(days: DayMap): number {
  const done = Object.keys(days).filter((k) => keptDay(days[k])).sort()
  let best = 0
  let run = 0
  let prev: string | null = null
  for (const k of done) {
    run = prev && addDaysKey(prev, 1) === k ? run + 1 : 1
    best = Math.max(best, run)
    prev = k
  }
  return best
}
const addDaysKey = (k: string, n: number) => {
  const d = addDays(new Date(`${k}T00:00:00`), n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export async function applyReset(from: string, to: string): Promise<ResetPlan> {
  // 지우기 전에 지금 상태를 백업 (설정 「학습 기록 백업」 → 자동 백업에서 되살림)
  // 지금 상태를 못 남겼으면 지우지 않고 멈춘다 (12/14 A1: 복원은 12/10 K4 에 막았는데 여기는 실패해도 그대로 지웠다)
  if (!(await autoBackup('before-reset'))) throw new Error('지금 기록을 먼저 백업하지 못해서 되돌리기를 멈췄어요. 저장 공간을 확인하고 다시 해 주세요.')
  const plan = await planReset(from, to)
  const c = await collect(from, to)
  const goal = await goalLevels()

  // 단어, 카드, 기록과 하루 기록까지 한 거래로 (12/27: 카드만 되돌리고 앱이 꺼지면 연속 기록과 출석, 문장 만들기는 그대로 남아 서로 어긋났다)
  await db.transaction('rw', db.words, db.cards, db.logs, db.batches, db.kv, async () => {
    // 1) 그 기간에 처음 배우거나 뺀 단어: 카드·기록을 지우고 새 단어로
    for (const id of c.revertIds) {
      await db.cards.where('wordId').equals(id).delete()
      await db.logs.where('wordId').equals(id).delete()
      // 그 뒤에 「빼기」 한 단어는 뺀 채로 둔다 (12/28: 되돌리면 뺀 단어가 새 단어로 다시 나왔다). 다시 넣으면 새 단어가 된다
      const out = (await db.words.get(id))?.status === 'suspended'
      await db.words.update(id, { status: out ? 'suspended' : 'new', ...(out ? { suspendedFrom: 'new' as const } : {}), introducedAt: undefined, decision: undefined, screened: undefined, posAsk: undefined })
    }
    // 1-2) 그 기간에 물어본 「다른 품사」 기록 (12/23, srs/pos.ts): 지워서 그때가 되면 다시 묻게 한다
    // 모른다고 답해 만든 「다른 뜻」 카드도 같이 지운다 (12/24 QA: 카드가 남아, 지운 날에 만든 카드가 다음 날 그대로 나왔고
    // 카드가 있는 뜻은 다시 묻지도 않았다)
    const askedCards: string[] = []
    for (const w of await db.words.filter((x) => !!x.posAsk?.some((a) => c.inRange(a.at) || c.inRange(a.okAt))).toArray()) {
      const left: PosAsked[] = []
      for (const a of w.posAsk ?? []) {
        if (c.inRange(a.at)) {
          // 그 기간에 물은 것: 기록을 지운다. 몰라서 만든 카드는 지울 후보다.
          // 그 카드가 그사이 자리 잡아 ok 가 됐어도 같다 (okAt 이 있으면 물어서 만든 카드다, 12/25 검토: ok 면 건너뛰어 카드가 남았다)
          if (a.ok && a.okAt === undefined) continue
          const i = (w.moreSenses ?? []).findIndex((s) => senseKey(s.ko) === a.k)
          if (i >= 0) askedCards.push(`${w.id}|sense${i}`)
        } else if (c.inRange(a.okAt)) {
          // 그 전에 물었고 그 기간에 자리 잡은 것: 자리 잡은 것만 없던 일로 (카드는 아래에서 남은 기록으로 다시 센다)
          left.push({ k: a.k, at: a.at, ok: false })
        } else left.push(a)
      }
      await db.words.update(w.id, { posAsk: left.length ? left : undefined })
    }
    // 2) 전에 배우던 단어: 그 기간 기록만 지우고 간격을 다시 셈
    await db.logs.where('at').between(c.start, c.end, true, false).delete()
    // 그 기간 밖에서 복습한 적이 없는 카드만 지운다 (그 뒤에 복습했으면 아래에서 간격을 다시 센다)
    for (const id of askedCards) if (!(await db.logs.where('cardId').equals(id).count())) await db.cards.delete(id)
    const replayed = new Set<string>()
    for (const id of c.replayCards) {
      const card = await db.cards.get(id)
      if (!card) continue
      const logs = (await db.logs.where('cardId').equals(id).toArray()).sort((a, b) => a.at - b.at)
      const w = await db.words.get(card.wordId)
      const r = await replayCard(card, logs, w)
      // 「당분간 안 보기」로 미룬 단어는 그날까지 그대로 미룬다
      await db.cards.put(isSnoozed(w, Date.now()) && card.unlocked === 1 ? { ...r.card, due: Math.max(r.card.due, w!.snoozeUntil!) } : r.card)
      if (w && card.skill === 'meaning') await db.words.update(w.id, redecide(w, r, c.inRange))
      replayed.add(card.wordId)
    }
    // 3) 뜻 카드가 아직 덜 익었으면, 기록 없는 빈칸·듣기 카드는 다시 잠근다
    for (const wordId of replayed) {
      const cards = await db.cards.where('wordId').equals(wordId).toArray()
      const meaning = cards.find((x) => x.skill === 'meaning')
      // 다시 「아는 단어」가 된 것도 잠근다 (확인에서 틀려 열렸던 카드). 철자를 틀려 직접 연 카드(openedBy)는 그대로
      const shut = keepsSkillsLocked(await db.words.get(wordId), goal)
      if (!meaning || (!shut && meaning.fsrs.reps >= UNLOCK_REPS && meaning.fsrs.stability >= UNLOCK_STABILITY)) continue
      for (const x of cards.filter((x) => (x.skill === 'spelling' || x.skill === 'listening') && !(shut && x.openedBy))) {
        const has = await db.logs.where('cardId').equals(x.id).count()
        if (!has && x.unlocked) await db.cards.update(x.id, { unlocked: 0 })
      }
    }
    // 4) 그 기간의 빠른 거르기 기록 (뺀 단어는 1에서 새 단어로 돌아갔다)
    await db.batches.bulkDelete(c.batches)
    await resetDays(from, to, c)
  })
  return plan
}

/** 카드 밖의 기록(kv)을 되돌린다. applyReset 의 거래 안에서 부른다 */
async function resetDays(from: string, to: string, c: Awaited<ReturnType<typeof collect>>): Promise<void> {
  // 5) 하루 기록·출석·최고 연속
  const days = await getKV<DayMap>('days', {})
  // 앱을 열지 않고 이어진 날(비행기로 건너뜀, 쉬는 날 카드, 되살림)은 출석한 적이 없으니 출석 수에서 빼지 않는다 (12/28)
  const came = c.days.filter((k) => !((days[k].travel || days[k].frozen || days[k].repaired) && !days[k].cards && !days[k].newWords))
  for (const k of c.days) delete days[k]
  await setKV('days', days)
  await setKV('bestStreak', longestRun(days))
  const att = await getKV<{ count: number; last: string } | null>('attendance', null)
  if (att) {
    // 앱만 열고 공부하지 않은 날은 위에서 빼지 않았으니 마지막 출석도 그대로 둔다 (12/28: 되돌릴 때마다 오늘 출석이 한 번씩 더 올랐다)
    const left = Object.keys(days).filter((k) => k < from).sort()
    await setKV('attendance', { count: Math.max(0, att.count - came.length), last: came.includes(att.last) ? (left.at(-1) ?? '') : att.last })
  }
  // 5-2) 「다른 품사 한 번 묻기」의 하루 몫: 그 날이 기간에 들면 다시 채운다 (12/24 QA: 오늘 기록을 지워도 오늘은 더 묻지 않았다)
  const askDay = await getKV<{ day: string; n: number } | null>('posAskDay', null)
  if (askDay && askDay.day >= from && askDay.day <= to) await setKV('posAskDay', null)
  // 5-3) 나머지 뜻을 배우는 때가 그 기간에 열렸으면 닫는다: 되돌린 기록으로 다시 판정한다 (12/31, srs/depth.ts)
  if (c.inRange(await getKV<number>('deepOpenAt', 0))) await setKV('deepOpenAt', 0)
  forgetDeep()
  // 6) 어휘량 재기·등급·숙련도·지문 기록
  await setKV('placements', (await getKV<PlacementResult[]>('placements', [])).filter((p) => !c.inRange(p.at)))
  const byDay = <T extends { day: string }>(xs: T[]) => xs.filter((x) => x.day < from || x.day > to)
  await setKV('rankHistory', byDay(await getKV<{ day: string }[]>('rankHistory', [])))
  await setKV('stageHistory', byDay(await getKV<{ day: string }[]>('stageHistory', [])))
  const readings = await getKV<Record<string, { at: number }>>('readings', {})
  await setKV('readings', Object.fromEntries(Object.entries(readings).filter(([, v]) => !c.inRange(v.at))))
  // 6-2) 헷갈린 뜻 (srs/meaningMix.ts, 오답노트): 그 기간의 것과 새 단어로 돌아간 단어의 것 (12/25: 되돌린 뒤에도 오답노트에 남았다)
  // 「다시 걸러 볼까요?」를 넘긴 때의 확인 수: 되돌려서 확인 기록이 줄었으면 남은 수까지만 (12/28)
  const passed = await getKV<Record<string, number>>('bulkWatchDismiss', {})
  if (Object.keys(passed).length) {
    const left: Record<string, number> = {}
    for (const w of await db.words.toArray()) if (w.level && w.screened?.bulk && w.decision?.check) left[w.level] = (left[w.level] ?? 0) + 1
    await setKV('bulkWatchDismiss', Object.fromEntries(Object.entries(passed).map(([lv, n]) => [lv, Math.min(n, left[lv] ?? 0)])))
  }
  await setKV('meaningMix', (await getKV<MeaningMix[]>('meaningMix', [])).filter((m) => !c.inRange(m.at) && !c.revertIds.has(m.wordId)))
  // 7) 문장 만들기 기록·약점 수·하루 판 수
  await dropComposeDays(from, to)
}
