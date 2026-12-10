import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/db'
import { pickNewWords } from './session'
import { word, settings } from './testkit'
import { computeGoalForecast, lastGoalForecast } from './forecast'

/* 새 단어 고르기 (DB 를 읽는 함수라 fake-indexeddb 로) */

beforeEach(async () => {
  await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear()])
})

describe('computeGoalForecast — 폰 상태에서 목표 예보', () => {
  it('목표 단어·하루 목표로 두 번 굴려 남겨 둔다', async () => {
    await db.kv.clear()
    await db.words.bulkPut([
      ...Array.from({ length: 30 }, (_, i) => word({ id: `goal${i}#n`, lemma: `goalword${i}`, level: 'B2', status: 'new' })),
      ...Array.from({ length: 10 }, (_, i) => word({ id: `known${i}#n`, lemma: `knownword${i}`, level: 'C1', status: 'known' })),
      word({ id: 'easy#n', lemma: 'easy', level: 'A1', status: 'new' }), // 목표 수준 밖
    ])
    const s = settings({ goalDate: '2027-01-31', dailyNewMode: 'fixed', dailyNew: 10 })
    const f = await computeGoalForecast(s, new Date('2026-12-09T09:00:00+09:00').getTime())
    expect(f.limited.total).toBe(40)
    expect(f.full.newWords).toBe(30) // 목표 단어만큼만
    expect(f.full.known).toBeGreaterThanOrEqual(10) // 원래 앎 10개는 그대로
    expect(f.full.pct).toBeGreaterThan(0.8)
    expect((await lastGoalForecast())?.dailyNew).toBe(10)
    // 공부 기록이 3일 밑이면 하루 시간은 기본값 45분이라 「최근 2주 평균」이라고 쓰지 않는다 (12/10 통합 세션 화면 확인)
    expect(f.minBasis).toBeUndefined()
    expect(f.availMin).toBe(45)
  }, 60_000)
})

describe('pickNewWords — D3: 같은 표제어는 같은 날 새 단어로 같이 안 낸다', () => {
  it('account#n 을 고르면 account#v 는 건너뛴다', async () => {
    await db.words.bulkPut([
      word({ id: 'account#n', lemma: 'account', priority: 1 }),
      word({ id: 'account#v', lemma: 'account', pos: 'v', priority: 2 }),
      word({ id: 'harbor#n', lemma: 'harbor', priority: 3 }),
    ])
    expect((await pickNewWords(3, 'normal', ['B2'], 'B2')).map((w) => w.id)).toEqual(['account#n', 'harbor#n'])
  })

  it('오늘 앞 판에서 account#n 을 냈으면 account#v 는 내일', async () => {
    await db.words.bulkPut([
      word({ id: 'account#n', lemma: 'account', status: 'learning', introducedAt: Date.now() }),
      word({ id: 'account#v', lemma: 'account', pos: 'v', priority: 1 }),
      word({ id: 'harbor#n', lemma: 'harbor', priority: 2 }),
    ])
    expect((await pickNewWords(3, 'normal', ['B2'], 'B2')).map((w) => w.id)).toEqual(['harbor#n'])
  })
})

describe('목표 예상 셋째 줄 — 목표 단어 거르기를 먼저 끝내면 (3차 A1)', () => {
  it('안 거른 목표 단어의 아는 몫을 넣으면 「이대로면」보다 높고, 다 거른 상태면 두 줄이 같다', async () => {
    const { setKV } = await import('@/db/db')
    await db.kv.clear()
    // 목표 단어 1,200개 모두 안 거름 (하루 10개로는 다 못 배울 만큼). 실력 모델이 아직 없으니 어휘량 재기의 수준 비율(B2 70%)을 쓴다
    await db.words.bulkPut(Array.from({ length: 1200 }, (_, i) => word({ id: `gs${i}#n`, lemma: `goalscreen${i}`, level: 'B2', status: 'new' })))
    await setKV('placements', [{ at: 1, levels: { A1: 1, A2: 1, B1: 0.9, B2: 0.7, C1: 0.4 }, falseAlarm: 0, startLevel: 'B2', estimatedWords: null }])
    const s = settings({ goalDate: '2027-01-31', dailyNewMode: 'fixed', dailyNew: 10, goalLevels: ['B2'] })
    const now = new Date('2026-12-10T09:00:00+09:00').getTime()
    const f = await computeGoalForecast(s, now)
    expect(f.unscreened).toBe(1200)
    expect(f.likelyKnown).toBe(840)
    expect(f.screenMin).toBeGreaterThan(0)
    expect(f.screenFirst!.pct).toBeGreaterThan(f.limited.pct)
    // 다 거른 뒤라면(안 거른 목표 단어 없음) 셋째 줄은 「이대로면」과 같다
    await db.words.bulkPut((await db.words.toArray()).map((w) => ({ ...w, screened: { at: 1, ok: false } })))
    const g = await computeGoalForecast(s, now)
    expect(g.unscreened).toBe(0)
    expect(g.screenFirst).toEqual(g.limited)
  }, 60_000)
})
