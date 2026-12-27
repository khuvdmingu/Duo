import 'fake-indexeddb/auto'
import { writeFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

/*
 * 여러 날 흐름 점검 (12/24): 가상 학습자를 36일 굴리면서 줄 세우기(buildQueue), 채점(applyReview), 거르기, 목표 숫자,
 * 목표 예상이 서로 어긋나지 않는지 본다. 함수 하나씩 보는 시험은 따로 있고, 여기서는 날이 넘어가며 쌓이는 상태만 본다.
 * - 하루: 홈이 세는 대로 세고(restEasyChecks → dueCounts → newWordBudget), 시작 창이 권하는 수로 아침과 저녁에 한 판씩,
 *   밤에는 남은 복습만 끝까지 푼다. 판 안에서는 학습 화면처럼 소개 → 바퀴 끝 떠올리기 → 「한 번 더」(againAt)를 따른다.
 * - 학습자: 수준마다 정해 둔 확률로 단어를 원래 알고, 아는 단어는 「알아요」로 빼며, 복습은 뜻 90%, 빈칸과 듣기 82% 쯤 맞힌다.
 * - 시계는 Date 만 가짜로 돌리고(fake-indexeddb 는 진짜 타이머를 쓴다), 앱 안의 섞기(Math.random)와 카드의 무작위 id(crypto.randomUUID)도
 *   씨앗으로 돌려 늘 같은 결과가 나온다.
 * 날마다의 기록을 보려면 FLOW_LOG 에 파일 경로를 준다: FLOW_LOG=flow.txt vitest run src/srs/flow.db.test.ts
 * 다른 학습자로 굴릴 때 (아래 상수 참고. 이때는 줄과 채점의 규칙만 보고, 기록 파일에 목표 예상과 실제를 나란히 적는다):
 *   FLOW_SEED=3 (다른 사람), FLOW_CAP_MIN=3 (하루 3분만 공부), FLOW_MEMORY=fsrs (밀린 카드를 FSRS 대로 잊음),
 *   FLOW_INTRO_SEC=12 (새 단어 소개에 12초), FLOW_REVIEW_MODE=reviewFirst (복습 위주 설정)
 * 12/24 에 이것으로 본 것: 잰 속도(pace.ts 의 답 하나 초)가 새 단어 소개 시간만큼 길게 잡혀 「이대로면」이 실제보다 낮게 나온다
 *   (FLOW_MEMORY=fsrs FLOW_INTRO_SEC=12 FLOW_CAP_MIN=3 → 10일째 예상 38%, 실제 63%).
 * 12/25 에 이어진 두 답 사이 시간의 가운데값으로 재게 고쳤다: 같은 학습자에서 잰 속도 8초(학습자의 실제 답 시간), 10일째 예상 57%, 실제 63%
 */
vi.mock('@/native/widget', () => ({ readWidgetAnswers: async () => [], dropWidgetAnswers: async () => {} }))

import { db, setKV } from '@/db/db'
import type { CardRow, Level, Word } from '@/data/types'
import { applyFastBulk, buildFastScreening } from '@/features/check/yesno'
import { slotsLeftToday } from '@/lib/slots'
import { startOfToday } from '@/lib/utils'
import { computeGoalForecast } from './forecast'
import { checkDaysOf, goalEndOf, GOAL_PULL_DAYS, pulledDue } from './graduate'
import { studyPace } from './pace'
import { computeGoal, dailyNewTarget } from './progress'
import { Rating, recallAt, reviveCard, schedulerFor, type Grade } from './scheduler'
import { applyReview, buildQueue, checkCardSec, dueCounts, getSettings, introduceWord, introducedToday, lexOf, MAX_REVIEWS, newWordBudget, pendingChecks, restEasyChecks, reviewCap, type QueueItem } from './session'
import { word } from './testkit'

const DAY = 86_400_000
const START = new Date('2026-12-01T09:00:00').getTime()
const GOAL_DATE = '2026-12-31' // 30일 뒤: 시험 전 3주 당기기(10일째부터)와 목표 날짜가 지난 뒤까지 본다
const DAYS = 36
const DAILY_NEW = 6
/** 이 날 목표 예상을 계산해 두고, 목표 날의 실제 값과 견준다 */
const FORECAST_DAY = 10
/** 다른 학습자로 굴려 보기: FLOW_SEED=3 (기본 0. 기대값은 0 에 맞춰 두었다) */
const SEED = Number(process.env.FLOW_SEED ?? 0)
/**
 * 하루 공부 시간을 정해 둔 학습자로 굴려 보기: FLOW_CAP_MIN=4 (기본 0 = 그날 몫을 다 한다).
 * 그날 쓴 시간이 이 분을 넘으면 판 도중에도 그만둔다. 목표 예상의 「이대로면」을 실제와 견줄 때 쓴다 (기록은 FLOW_LOG 로)
 */
const CAP_MIN = Number(process.env.FLOW_CAP_MIN ?? 0)
/** FLOW_MEMORY=fsrs: 복습 카드를 FSRS 가 예측한 확률로 맞힌다 (밀린 카드는 그만큼 더 잊는다). 기본은 고정 확률 */
const FSRS_MEMORY = process.env.FLOW_MEMORY === 'fsrs'
/** FLOW_INTRO_SEC=12: 새 단어 소개 한 장에 쓰는 초 (기본 5). FLOW_REVIEW_MODE=reviewFirst: 설정의 복습 비율 */
const INTRO_SEC = Number(process.env.FLOW_INTRO_SEC ?? 5)
const REVIEW_MODE = process.env.FLOW_REVIEW_MODE as 'normal' | 'custom' | 'reviewOnly' | 'reviewFirst' | undefined
/** 아래 기대값(답 수, 밀린 날 수 등)을 맞춰 둔 기본 학습자인가. 다른 학습자는 줄과 채점의 규칙만 본다 */
const DEFAULT_LEARNER = SEED === 0 && CAP_MIN === 0 && !FSRS_MEMORY && INTRO_SEC === 5 && !REVIEW_MODE

/** 씨앗이 같으면 늘 같은 수가 나오는 난수 */
function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 수준마다 단어를 원래 알 확률 */
const KNOW_P: Record<Level, number> = { A1: 0.98, A2: 0.93, B1: 0.8, B2: 0.5, C1: 0.3 }

type Review = Extract<QueueItem, { kind: 'review' }>

describe('여러 날 흐름: 가상 학습자 36일', () => {
  const rand = rng(20261224 + SEED)
  const knows = new Map<string, boolean>()
  const problems: string[] = []
  const note = (day: number, msg: string) => problems.push(`${day}일째: ${msg}`)
  const tally = { cards: 0, again: 0, checkOk: 0, checkMiss: 0, pulled: 0, shortRounds: 0, undrained: 0 }
  let now = START
  const tick = (ms: number) => {
    now += ms
    vi.setSystemTime(now)
  }
  /** 오늘 공부에 쓴 시간 (판 안에서 흐른 시간만) */
  let spent = 0
  const study = (ms: number) => {
    spent += ms
    tick(ms)
  }
  const capped = () => CAP_MIN > 0 && spent >= CAP_MIN * 60_000

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(now)
    vi.spyOn(Math, 'random').mockImplementation(rng(1224 + SEED))
    // ts-fsrs 가 새 카드에 붙이는 무작위 id 도 차례대로: 간격 흔들기(fuzz)의 씨앗이 이 id 라서, 그대로 두면 돌릴 때마다 복습일이 하루씩 달라진다
    let uuid = 0
    vi.spyOn(globalThis.crypto, 'randomUUID').mockImplementation(() => `00000000-0000-4000-8000-${String(++uuid).padStart(12, '0')}`)
    await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear(), db.batches.clear()])
    const ws: Word[] = []
    // 이름은 서로 철자가 멀게 (비슷한 철자는 같은 판에 안 내는 규칙 confusable 에 걸리지 않게): 씨앗 난수로 만든 아홉 글자
    const letters = 'abcdefghijklmnopqrstuvwxyz'
    const name = () => Array.from({ length: 9 }, () => letters[Math.floor(rand() * 26)]).join('')
    const add = (level: Level, n: number) => {
      for (let i = 0; i < n; i++) ws.push(word({ lemma: name(), level, fz: Math.round(rand() * 100) / 100 }))
    }
    add('A1', 40)
    add('A2', 20)
    add('B1', 20)
    add('B2', 70)
    add('C1', 50)
    // 같은 표제어의 다른 품사 줄 (형제 미루기가 표제어로 묶는다)
    for (let i = 0; i < 8; i++) {
      const lemma = name()
      ws.push(word({ id: `${lemma}#n`, lemma, pos: 'n', level: 'B2' }))
      ws.push(word({ id: `${lemma}#v`, lemma, pos: 'v', level: 'B2' }))
    }
    for (const w of ws) knows.set(w.id, rand() < KNOW_P[w.level as Level])
    await db.words.bulkPut(ws)
    await setKV('settings', { dailyNewMode: 'fixed', dailyNew: DAILY_NEW, goalDate: GOAL_DATE, roundSize: 10, ...(REVIEW_MODE ? { reviewMode: REVIEW_MODE } : {}) })
  })

  afterAll(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  /** 줄 하나를 학습 화면처럼 끝까지 푼다. 돌려주는 값: 답한 카드 수, 새로 배운 수, 「알아요」 수 */
  async function play(day: number, sess: number, queue: QueueItem[]): Promise<{ cards: number; learned: number; known: number }> {
    const out = { cards: 0, learned: 0, known: 0 }
    const recall: Review[] = []
    let pending: number | null = null
    let guard = 0
    while (queue.length && guard++ < 5000) {
      // 하루 시간을 다 썼으면 판 도중에 나간다 (남은 새 단어는 안 배운 채, 남은 복습은 밀린 채로 남는다)
      if (capped()) break
      const idx = queue.findIndex((q) => q.kind !== 'review' || q.notBefore <= now)
      // 조금 뒤에 다시 낼 카드만 남으면 판을 끝낸다 (학습 화면은 채점 없는 「한 번 더」로 돌린다, onlyEarly)
      if (idx < 0) break
      const item = queue.splice(idx, 1)[0]
      if (item.kind === 'recall') {
        queue.unshift(...recall.splice(0))
        continue
      }
      if (item.kind === 'intro') {
        const fresh = await db.words.get(item.word.id)
        if (fresh?.status !== 'new') note(day, `새 단어 줄에 이미 배운 단어 ${item.word.id} (${fresh?.status})`)
        const sure = knows.get(item.word.id) ? rand() < 0.95 : rand() < 0.08
        if (sure) {
          pending ??= await pendingChecks()
          await introduceWord(item.word, { asKnown: true, checkInDays: checkDaysOf(item.word.id, pending++, 3), via: 'intro' })
          out.known++
        } else {
          const meaning = await introduceWord(item.word, { via: 'intro' })
          recall.push({ kind: 'review', card: meaning, word: item.word, notBefore: 0, recall: true })
          out.learned++
        }
        study(INTRO_SEC * 1000)
        continue
      }
      // 복습 카드: 채점 직전 상태 확인
      const stored = await db.cards.get(item.card.id)
      if (!stored) {
        note(day, `줄에 있는 카드가 DB 에 없음 ${item.card.id}`)
        continue
      }
      if (stored.unlocked !== 1) note(day, `잠긴 카드가 줄에 섰음 ${item.card.id}`)
      const w = (await db.words.get(item.card.wordId))!
      /** 「알아요」로 뺀 단어의 확인 카드 */
      const check = item.card.skill === 'meaning' && item.card.fsrs.reps === 0 && w.status === 'known'
      const truly = knows.get(w.id)!
      const fixed = item.card.skill === 'meaning' ? 0.9 : 0.82
      const remembered = FSRS_MEMORY ? recallAt(await schedulerFor(item.card.skill), reviveCard(item.card.fsrs), now) : fixed
      const p = check || item.card.grad ? (truly ? 0.97 : 0.25) : item.card.fsrs.reps === 0 ? (item.card.skill === 'meaning' ? 0.6 : 0.75) : remembered
      const correct = rand() < p
      const r = rand()
      const grade: Grade = !correct ? Rating.Again : r < 0.12 ? Rating.Hard : r < 0.85 ? Rating.Good : Rating.Easy
      const logsBefore = await db.logs.count()
      const res = await applyReview(item.card, grade, correct, 4000, new Date(now), undefined, undefined, undefined, { fmt: 'card', sess })
      out.cards++
      if (!correct) tally.again++
      const after = (await db.cards.get(item.card.id))!
      if (after.due !== res.card.due) note(day, `돌려준 카드와 저장된 카드의 복습일이 다름 ${item.card.id}`)
      if ((await db.logs.count()) !== logsBefore + 1) note(day, `답 기록이 한 줄 늘지 않음 ${item.card.id}`)
      if (after.due <= now) note(day, `답한 뒤 복습일이 지금보다 앞 ${item.card.id} (${Math.round((after.due - now) / 1000)}초)`)
      if (new Date(after.fsrs.dueAt).getTime() !== after.due) note(day, `복습일 두 칸이 다름 ${item.card.id}`)
      const w2 = (await db.words.get(item.card.wordId))!
      if (check) {
        if (correct) tally.checkOk++
        else tally.checkMiss++
        if (!w2.decision?.check) note(day, `확인 카드를 답했는데 확인 기록이 없음 ${w.id}`)
        if (!correct && w2.status !== 'learning') note(day, `확인에서 틀렸는데 배우는 단어가 안 됨 ${w.id} (${w2.status})`)
        if (correct && grade >= Rating.Good && !(after.grad && (after.due - now) / DAY >= 29.5)) note(day, `확인을 맞혔는데 한 달 뒤로 안 감 ${w.id} (${((after.due - now) / DAY).toFixed(1)}일)`)
      }
      if (w2.status === 'known' && !w2.loan) {
        const open = (await db.cards.where('wordId').equals(w.id).toArray()).filter((c) => c.unlocked === 1 && c.skill !== 'meaning' && c.skill !== 'sense' && !c.openedBy)
        if (open.length) note(day, `「원래 앎」 단어의 빈칸, 듣기 카드가 열림 ${w.id}`)
      }
      if (res.againAt) queue.push({ ...item, card: res.card, notBefore: res.againAt })
      study(8000)
    }
    if (guard >= 5000) note(day, '한 판이 끝나지 않음 (5000번 넘게 돎)')
    tally.cards += out.cards
    return out
  }

  it('날마다 줄을 세우고 답해도 규칙이 어긋나지 않는다', async () => {
    // 첫날: A1 을 빠른 거르기로 한꺼번에 뺀다 (표본을 다 맞힘).
    // 거르기 화면처럼 표본은 답할 때마다 「알아요」로 저장하고, 끝에 나머지를 한꺼번에 뺀다
    const sample = await buildFastScreening(['A1'])
    for (const [i, item] of sample.entries()) {
      await introduceWord(item.word!, { asKnown: true, checkInDays: checkDaysOf(item.word!.id, i, 7), via: 'check' })
      await db.words.update(item.word!.id, { screened: { at: now, ok: true, ms: 1500 } })
    }
    const bulk = await applyFastBulk(sample.map((item) => ({ item, yes: true, ms: 1500 })), ['A1'], { kind: 'scores', label: '시험 점수' })
    expect(bulk[0].passed).toBe(true)

    const goalEnd = goalEndOf(GOAL_DATE)!
    const perDay: string[] = []
    const pulledLog: string[] = []
    let forecastLine = ''
    let forecastFull = NaN
    let actual = NaN
    let maxOverdue = 0
    /** 시간을 정해 둔 학습자: 날마다 쓴 분과 몇 날의 「이대로면」 */
    const minutes: number[] = []
    const cappedForecasts: string[] = []
    for (let day = 0; day < DAYS; day++) {
      now = START + day * DAY
      vi.setSystemTime(now)
      spent = 0
      const s = await getSettings()
      const today = startOfToday(new Date(now))
      if (day === FORECAST_DAY) {
        const f = await computeGoalForecast(s, now)
        forecastFull = f.full.pct
        forecastLine = `${day}일째 예상: 이대로면 ${(f.limited.pct * 100).toFixed(1)}% (하루 ${f.availMin}분), 다 하면 ${(f.full.pct * 100).toFixed(1)}% (평균 ${f.full.avgMinutes.toFixed(1)}분, 많은 날 ${f.full.peakMinutes.toFixed(1)}분), 눈금 ${f.scale?.map((p) => `${p.min}분 ${Math.round(p.pct * 100)}%`).join(' / ')}, 잰 속도 답 ${(await studyPace(now)).reviewSec}초, 새 단어 ${(await studyPace(now)).newWordSec}초`
        // 눈금은 시간이 늘어도 줄지 않는다
        for (let i = 1; i < (f.scale?.length ?? 0); i++) if (f.scale![i].pct < f.scale![i - 1].pct) note(day, '목표 예상 눈금이 시간이 늘 때 내려감')
      } else if (!DEFAULT_LEARNER && [5, 15, 20, 25].includes(day)) {
        const f = await computeGoalForecast(s, now)
        cappedForecasts.push(`${day}일째 이대로면 ${(f.limited.pct * 100).toFixed(1)}% (하루 ${f.availMin}분, 새 단어 ${f.limited.newWords}개, 밀린 복습 ${f.limited.backlog}장), 다 하면 ${(f.full.pct * 100).toFixed(1)}%, 잰 속도 답 ${(await studyPace(now)).reviewSec}초`)
      }
      // 홈이 한 번 읽어 두는 값
      const target = (await dailyNewTarget(s)).value
      const pace = await studyPace(now)
      const checkSec = await checkCardSec()
      let cards = 0
      let learned = 0
      let known = 0
      let firstDue = -1
      let sess = day * 100
      /** 마지막으로 줄을 세운 시각, 그때 풀 것이 없었나 */
      let lastBuild = now
      let drained = false
      /** 한 판: 홈이 세는 대로 세고, 시작 창이 권하는 수(또는 복습만)로 줄을 세워 푼다. 풀 것이 없으면 false */
      const round = async (reviewOnly: boolean): Promise<boolean> => {
        lastBuild = now
        await restEasyChecks(now)
        const counts = await dueCounts(now)
        const before = await introducedToday()
        const budget = newWordBudget(target, counts.due, before, pace, { n: counts.checks, sec: checkSec })
        if (budget > Math.max(0, target - before)) note(day, `권하는 새 단어(${budget})가 남은 하루 몫(${target - before})보다 많음`)
        const n = reviewOnly ? 0 : Math.ceil(budget / slotsLeftToday(new Date(now)))
        if (firstDue < 0) firstDue = counts.due
        const queue = await buildQueue(now, { newCount: n })
        const reviews = queue.filter((q): q is Review => q.kind === 'review')
        const intros = queue.filter((q) => q.kind === 'intro')
        if (!reviews.length && !intros.length) return false
        // 줄의 규칙
        const ids = reviews.map((q) => q.card.id)
        if (new Set(ids).size !== ids.length) note(day, '같은 카드가 줄에 두 번')
        const wordIds = reviews.map((q) => q.card.wordId)
        if (new Set(wordIds).size !== wordIds.length) note(day, '한 단어의 카드가 줄에 두 장')
        const lex = new Map<string, Review[]>()
        for (const q of reviews) lex.set(lexOf(q.card.wordId), [...(lex.get(lexOf(q.card.wordId)) ?? []), q])
        for (const [k, qs] of lex) if (qs.filter((q) => q.card.fsrs.state !== 1 && q.card.fsrs.state !== 3).length > 1) note(day, `같은 표제어의 카드가 줄에 두 장 ${k}`)
        for (const q of reviews) {
          if (q.word.status === 'suspended') note(day, `뺀 단어가 줄에 섰음 ${q.word.id}`)
          if (q.card.due > now) {
            // 복습일이 안 된 카드는 시험 전 3주 당기기로 나온 것뿐이어야 한다
            if (pulledDue(q.card, GOAL_DATE, now) === null) note(day, `복습일이 안 된 카드가 줄에 섰음 ${q.card.id}`)
            tally.pulled++
          }
        }
        const introLex = intros.map((q) => (q.kind === 'intro' ? q.word.lemma : ''))
        if (new Set(introLex).size !== introLex.length) note(day, '같은 표제어의 새 단어가 한 판에 둘')
        if (intros.length > n) note(day, `새 단어가 고른 수를 넘음: 줄 ${intros.length}, 고른 수 ${n}`)
        // 시작 창이 말한 복습 장수와 줄의 복습 장수가 같아야 한다.
        // 남은 새 단어가 고른 수보다 적을 때만 다르다 (복습 상한을 실제로 나온 새 단어 수로 다시 잡는다. 단어를 다 배운 뒤에만 생긴다)
        const capOf = (k: number) => {
          const cap = reviewCap(k, s)
          return Math.min(MAX_REVIEWS, cap === null ? counts.due : Math.min(counts.due, cap))
        }
        if (intros.length < n && capOf(intros.length) !== capOf(n)) tally.shortRounds++
        if (reviews.length !== capOf(intros.length < n ? intros.length : n)) note(day, `시작 창의 복습 ${capOf(n)}장과 줄의 복습 ${reviews.length}장이 다름 (새 단어 ${n} → ${intros.length})`)
        const got = await play(day, sess++, queue)
        cards += got.cards
        learned += got.learned
        known += got.known
        return true
      }
      // 아침과 저녁에 한 판씩, 밤에 남은 복습만 끝까지
      for (const [h, m] of [[9, 0], [18, 30]]) {
        now = today + (h * 60 + m) * 60_000
        vi.setSystemTime(now)
        if (!capped()) await round(false)
      }
      for (let i = 0; i < 10 && !capped(); i++) {
        tick(20 * 60_000)
        if (!(await round(true))) {
          drained = true
          break
        }
      }
      if (!drained) tally.undrained++
      minutes.push(spent / 60_000)
      if ((await introducedToday()) > DAILY_NEW) note(day, `오늘 새로 배운 단어가 하루 몫을 넘음 ${await introducedToday()}`)
      // 하루를 마친 뒤 남은 카드(밀린 것, 당겨 낼 날이 된 것)는 오늘 같은 표제어를 본 카드(형제 미루기)여야 한다
      const seenLex = new Set((await db.logs.where('at').aboveOrEqual(today).toArray()).map((l) => lexOf(l.wordId)))
      const allCards = await db.cards.toArray()
      const left = allCards.filter((c) => c.unlocked === 1 && c.due <= lastBuild)
      const pulledLeft = allCards.filter((c) => c.unlocked === 1 && c.due > lastBuild && (pulledDue(c, GOAL_DATE, lastBuild) ?? Infinity) <= lastBuild)
      for (const c of pulledLeft) pulledLog.push(`${day}일째 ${c.id} 당긴 날부터 ${Math.round((lastBuild - pulledDue(c, GOAL_DATE, lastBuild)!) / DAY)}일째 못 냄`)
      for (const c of drained ? [...left, ...pulledLeft] : []) {
        if (!seenLex.has(lexOf(c.wordId))) note(day, `오늘 안 본 표제어의 카드가 남음 ${c.id} (복습일 ${((lastBuild - c.due) / DAY).toFixed(1)}일 전, 복습 ${c.fsrs.reps}번)`)
      }
      for (const c of left) maxOverdue = Math.max(maxOverdue, (lastBuild - c.due) / DAY)
      // 단어와 카드의 짝
      const byWord = new Map<string, CardRow[]>()
      for (const c of allCards) byWord.set(c.wordId, [...(byWord.get(c.wordId) ?? []), c])
      for (const w of await db.words.toArray()) {
        const cs = byWord.get(w.id) ?? []
        if (w.status === 'new' && cs.length) note(day, `안 배운 단어에 카드가 있음 ${w.id}`)
        if (w.status === 'learning' && !cs.some((c) => c.skill === 'meaning')) note(day, `배우는 단어에 뜻 카드가 없음 ${w.id}`)
      }
      // 목표 숫자
      const g = await computeGoal(s)
      if (g.known !== g.screenedKnown + g.learnedKnown) note(day, `아는 단어(${g.known})가 원래 앎(${g.screenedKnown}) + 익힘(${g.learnedKnown})과 다름`)
      if (g.total !== g.screenedKnown + g.learnedKnown + g.learning + g.untouched) note(day, `목표 단어 합이 안 맞음: ${g.total} / ${g.screenedKnown}+${g.learnedKnown}+${g.learning}+${g.untouched}`)
      if (g.pending > g.screenedKnown) note(day, '확인 전 단어가 원래 앎보다 많음')
      if (today === goalEnd + 1 - DAY) actual = g.known / g.total
      perDay.push(`${String(day).padStart(2)}일 첫 복습 ${String(firstDue).padStart(3)} 답 ${String(cards).padStart(3)} 새로 ${String(learned).padStart(2)} 알아요 ${String(known).padStart(2)} 남은 카드 ${String(left.length).padStart(2)} | 목표 ${g.known}/${g.target} 확인 전 ${g.pending} 배우는 중 ${g.learning} 하루 필요 ${g.neededPerDay}`)
    }
    // 시험 전 3주 당기기: 목표 날짜가 지난 지금, 목표 뒤로 넘어가 있던 빈칸, 듣기 카드는 3주 창 안에 한 번은 봤어야 한다
    const windowStart = goalEnd + 1 - GOAL_PULL_DAYS * DAY
    const unseen = (await db.cards.toArray()).filter((c) => {
      if (c.unlocked !== 1 || (c.skill !== 'spelling' && c.skill !== 'listening')) return false
      const last = c.fsrs.lastReviewAt ? new Date(c.fsrs.lastReviewAt).getTime() : 0
      const openedAt = c.fsrs.reps === 0 ? c.due : 0
      return last < windowStart && c.due > goalEnd && openedAt < windowStart
    })
    /** 목표 예상이 굴린 날들 (계산한 다음 날부터 목표 날까지) */
    const span = minutes.slice(FORECAST_DAY + 1, Math.round((goalEnd + 1 - startOfToday(new Date(START))) / DAY))
    if (process.env.FLOW_LOG) {
      writeFileSync(
        process.env.FLOW_LOG,
        [
          perDay.join('\n'),
          `${forecastLine}\n${cappedForecasts.join('\n')}\n목표 날 실제 ${(actual * 100).toFixed(1)}%`,
          `하루 공부 시간 ${CAP_MIN > 0 ? `${CAP_MIN}분까지` : '제한 없음'}, 쓴 시간 평균 ${(minutes.reduce((a, x) => a + x, 0) / minutes.length).toFixed(1)}분, 가장 긴 날 ${Math.max(...minutes).toFixed(1)}분, 예상한 기간(${FORECAST_DAY + 1}일째부터 목표 날까지) 평균 ${(span.reduce((a, x) => a + x, 0) / span.length).toFixed(1)}분, 가장 긴 날 ${Math.max(...span).toFixed(1)}분`,
          `답 ${tally.cards}번(틀림 ${tally.again}), 확인 카드 맞힘 ${tally.checkOk} 틀림 ${tally.checkMiss}, 당겨 낸 카드 ${tally.pulled}장, 새 단어가 모자란 판 ${tally.shortRounds}, 밤에 다 못 푼 날 ${tally.undrained}`,
          `가장 오래 밀린 카드 ${maxOverdue.toFixed(1)}일, 시험 전 3주에 못 본 빈칸과 듣기 카드 ${unseen.length}장 ${unseen.map((c) => c.id).join(' ')}`,
          `당긴 날에 못 낸 기록\n${pulledLog.join('\n')}`,
          `어긋난 곳 ${problems.length}건\n${problems.join('\n')}`,
        ].join('\n\n'),
      )
    }
    expect(problems).toEqual([])
    // 다른 학습자(씨앗, 시간 제한, FSRS 기억 등)는 줄과 채점의 규칙만 본다 (아래 숫자는 기본 학습자에 맞춘 것)
    if (!DEFAULT_LEARNER) return
    // 시험이 실제로 여러 길을 지났는지: 복습, 확인 카드(맞힘과 틀림), 시험 전 당기기
    expect(tally.cards).toBeGreaterThan(600)
    expect(tally.checkOk).toBeGreaterThan(20)
    expect(tally.checkMiss).toBeGreaterThan(0)
    expect(tally.pulled).toBeGreaterThan(10)
    expect(tally.undrained).toBeLessThanOrEqual(1)
    // 형제 미루기로 며칠 밀리는 것은 있어도 한 주를 넘지 않는다
    expect(maxOverdue).toBeLessThan(7)
    // 12/24 점검에서 본 틈(당긴 날이 창의 끝이면 같은 단어의 다른 카드에 밀려 시험 전에 못 봄)은 12/25 에 마지막 3일을 비워 막았다
    // (graduate.ts GOAL_PULL_SPARE). 기본 학습자와 FLOW_SEED 1~8 에서 0장
    expect(unseen.length).toBe(0)
    // 하루 몫을 다 하는 학습자라 「하루 몫을 다 하면」 예상이 실제와 10%p 안에서 맞아야 한다
    expect(Math.abs(forecastFull - actual)).toBeLessThan(0.1)
  }, 120_000)
})
