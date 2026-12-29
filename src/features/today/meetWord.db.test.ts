import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/db'
import type { CardRow, Word } from '@/data/types'
import { introduceWord } from '@/srs/session'
import { getDays } from '@/srs/streak'
import { word } from '@/srs/testkit'
import { dayKey } from '@/srs/streak'
import type { TodayItem } from './todayData'
import { guessPos, markMet, meet, saveMet, undoMet } from './meetWord'

const DAY = 86_400_000
const from = { en: 'The show premiered to wide acclaim in London.', enKo: '그 공연은 런던에서 큰 호평 속에 초연했다.' }
const acclaim = { w: 'acclaim', ko: '호평' }
const newToday = async () => (await getDays())[dayKey()]?.newWords ?? 0
const meaning = (id: string) => db.cards.get(`${id}|meaning`) as Promise<CardRow>

beforeEach(async () => {
  await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear()])
})

describe('오늘의 역사 단어: 품사 어림과 예문 표시', () => {
  it('뜻과 철자로 품사를 어림한다', () => {
    const p = (w: string, ko: string) => guessPos({ w, ko })
    expect(p('premiere', '초연하다')).toBe('v')
    expect(p('premiere', '최초 공개 상영')).toBe('n')
    expect(p('officially', '공식적으로')).toBe('adv')
    expect(p('privately', '민간에서')).toBe('adv')
    expect(p('colonial', '식민지의')).toBe('adj')
    expect(p('dystopian', '암울한 미래 사회의')).toBe('adj')
    expect(p('aboard', '~에 탑승해')).toBe('adv')
    expect(p('summit', '정상 회의')).toBe('n')
    expect(p('maze', '미로')).toBe('n')
    expect(p('take off', '이륙하다')).toBe('phr')
  })
  it('두 낱말 표현은 앞 낱말이 바뀌어도 찾고, 못 찾으면 문장을 그대로 둔다', () => {
    expect(markMet('Sets were tuned in to watch.', 'tune in')).toBe('Sets were [tuned in] to watch.')
    expect(markMet('It won wide acclaim.', 'acclaim')).toBe('It won wide [acclaim].')
    expect(markMet('Luna 2 struck the Moon.', 'strike')).toBe('Luna 2 struck the Moon.')
  })
  it('실제 자료 1년치: 단어마다 뜻이 있고, 한 이야기 안에 같은 단어가 두 번 없다', () => {
    for (let m = 1; m <= 12; m++) {
      const days = JSON.parse(readFileSync(path.resolve(__dirname, `../../../public/today/${String(m).padStart(2, '0')}.json`), 'utf8')) as Record<string, Record<string, TodayItem>>
      for (const d of Object.values(days))
        for (const it of Object.values(d)) {
          expect(it.w.every((x) => x.w.trim() && x.ko.trim()), it.en).toBe(true)
          expect(new Set(it.w.map((x) => x.w)).size, it.en).toBe(it.w.length)
        }
    }
  })
})

describe('오늘의 역사 단어: 담기와 되돌리기', () => {
  it('단어장에 없는 단어는 만난 문장을 예문으로 새로 넣고, 되돌리면 흔적이 없다', async () => {
    expect(await meet(acclaim)).toMatchObject({ word: null, know: 'out' })
    const u = await saveMet(acclaim, from)
    expect(u.how).toBe('intro')
    expect(await db.words.get('acclaim#n')).toMatchObject({
      ko: '호평',
      source: 'user',
      level: null,
      status: 'learning',
      decision: { kind: 'learn', via: 'today' },
      examples: [{ en: 'The show premiered to wide [acclaim] in London.', ko: from.enKo, user: true }],
    })
    expect((await meet(acclaim)).know).toBe('learning')
    expect(await newToday()).toBe(1)

    await undoMet(u)
    expect(await db.words.count()).toBe(0)
    expect(await db.cards.count()).toBe(0)
    expect(await newToday()).toBe(0)
  })

  it('안 배운 단어는 새 단어로 담고, 같은 철자면 뜻에 맞는 품사를 고른다', async () => {
    await db.words.bulkPut([word({ lemma: 'feature', pos: 'n', ko: '특징' }), word({ lemma: 'feature', pos: 'v', ko: '특별히 포함하다', snoozeUntil: Date.now() + 9 * DAY })])
    const x = { w: 'feature', ko: '출연시키다' }
    const u = await saveMet(x, from)
    expect((await db.words.get('feature#n'))?.status).toBe('new')
    const v = await db.words.get('feature#v')
    expect(v).toMatchObject({ status: 'learning', ko: '특별히 포함하다' })
    expect(v?.snoozeUntil).toBeUndefined()
    await undoMet(u)
    expect(await db.words.get('feature#v')).toMatchObject({ status: 'new', snoozeUntil: expect.any(Number) })
  })

  it('안다고 해 둔 단어는 처음부터 다시 외우고, 되돌리면 아는 단어로 돌아간다', async () => {
    const w = word({ lemma: 'acclaim', pos: 'n' })
    await db.words.put(w)
    await introduceWord(w, { asKnown: true, checkInDays: 7, via: 'check' })
    const before = await db.words.get(w.id)
    expect((await meet(acclaim)).know).toBe('original-pending')
    const u = await saveMet(acclaim, from)
    expect(await db.words.get(w.id)).toMatchObject({ status: 'learning', decision: { kind: 'learn', via: 'today' } })
    expect((await meaning(w.id)).due).toBeLessThanOrEqual(Date.now())
    await undoMet(u)
    expect(await db.words.get(w.id)).toEqual(before)
    expect((await meaning(w.id)).due).toBeGreaterThan(Date.now() + 6 * DAY)
  })

  /** 여러 번 맞혀 20일 뒤로 밀린 단어 */
  async function learned(p: Partial<Word> = {}) {
    const w = word({ lemma: 'acclaim', pos: 'n' })
    await db.words.put(w)
    await introduceWord(w, { via: 'intro' })
    const c = await meaning(w.id)
    const due = Date.now() + 20 * DAY
    await db.cards.put({ ...c, due, fsrs: { ...c.fsrs, reps: 5, stability: 20, dueAt: new Date(due) } })
    await db.words.update(w.id, p)
    return w.id
  }

  it('배우던 단어는 쌓인 기억을 남긴 채 오늘 복습으로 당기고, 새 단어로 세지 않는다', async () => {
    const id = await learned()
    expect(await meet(acclaim)).toMatchObject({ know: 'learned', dueNow: false })
    const u = await saveMet(acclaim, from)
    expect(u.how).toBe('pull')
    expect((await meaning(id)).fsrs).toMatchObject({ reps: 5, stability: 20 })
    expect(await meet(acclaim)).toMatchObject({ know: 'learned', dueNow: true })
    expect(await newToday()).toBe(0)
    await undoMet(u)
    expect((await meaning(id)).due).toBeGreaterThan(Date.now() + 19 * DAY)
  })

  it('빼 둔 단어도 기억을 남긴 채 돌아온다', async () => {
    const id = await learned({ status: 'suspended', suspendedFrom: 'learning' })
    expect((await meet(acclaim)).know).toBe('suspended')
    const u = await saveMet(acclaim, from)
    expect((await db.words.get(id))?.status).toBe('learning')
    expect((await db.words.get(id))?.suspendedFrom).toBeUndefined()
    expect((await meaning(id)).fsrs.reps).toBe(5)
    await undoMet(u)
    expect(await db.words.get(id)).toMatchObject({ status: 'suspended', suspendedFrom: 'learning' })
  })
})
