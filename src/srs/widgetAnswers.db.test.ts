import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/* 위젯에서 누른 답이 앱으로 넘어오는 길 (12/27): 넣은 뒤에만 위젯 목록에서 뺀다 */
const widget = vi.hoisted(() => ({ list: [] as { id: string; known: boolean; at: number }[], drop: true }))
vi.mock('@/native/widget', () => ({
  readWidgetAnswers: async () => [...widget.list],
  dropWidgetAnswers: async (xs: { id: string; at: number }[]) => {
    if (widget.drop) widget.list = widget.list.filter((a) => !xs.some((x) => x.id === a.id && x.at === a.at))
  },
}))

import { db } from '@/db/db'
import { startOfToday } from '@/lib/utils'
import { Rating } from './scheduler'
import { applyReview, introduceWord } from './session'
import { snoozeWord } from './snooze'
import { word } from './testkit'
import { pullWidgetAnswers } from './widgetAnswers'

const DAY = 86_400_000
const now = new Date('2026-12-27T18:00:00')
const today0 = startOfToday(now)
const due = async (id: string) => (await db.cards.get(`${id}|meaning`))!.due

/** 어제 맞혀서 며칠 뒤에 나올 단어 */
async function learned(id: string) {
  const w = word({ id })
  await db.words.put(w)
  await introduceWord(w, { now: new Date(now.getTime() - 9 * DAY) })
  for (const d of [9, 5]) await applyReview((await db.cards.get(`${id}|meaning`))!, Rating.Good, true, 1000, new Date(now.getTime() - d * DAY))
  expect(await due(id)).toBeGreaterThan(today0)
}

beforeEach(async () => {
  await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear()])
  widget.list = []
  widget.drop = true
})

describe('pullWidgetAnswers', () => {
  it('「몰랐어」를 오늘 복습 앞으로 당긴 뒤 위젯 목록에서 뺀다', async () => {
    await learned('river#n')
    widget.list = [{ id: 'river#n', known: false, at: now.getTime() - 1000 }, { id: 'gone#n', known: true, at: now.getTime() }]
    expect(await pullWidgetAnswers(now)).toBe(1)
    expect(await due('river#n')).toBe(today0)
    expect(widget.list).toEqual([])
  })
  it('아직 안 배운 단어의 「몰랐어」는 새 단어 차례의 맨 앞으로 (12/28)', async () => {
    await db.words.bulkPut([word({ id: 'first#n', status: 'new', priority: 1 }), word({ id: 'later#n', status: 'new', priority: 9000 }), word({ id: 'yes#n', status: 'new', priority: 50 })])
    widget.list = [{ id: 'later#n', known: false, at: now.getTime() - 1000 }, { id: 'yes#n', known: true, at: now.getTime() }]
    expect(await pullWidgetAnswers(now)).toBe(1)
    expect((await db.words.toArray()).sort((a, b) => a.priority - b.priority).map((w) => w.id)).toEqual(['later#n', 'first#n', 'yes#n'])
    expect(await db.cards.count()).toBe(0)
  })
  it('저장에 실패하면 답을 남겨 두었다가 다음에 넣는다', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await learned('stone#n')
    widget.list = [{ id: 'stone#n', known: false, at: now.getTime() - 1000 }]
    const spy = vi.spyOn(db.cards, 'put').mockRejectedValueOnce(new Error('QuotaExceeded'))
    expect(await pullWidgetAnswers(now)).toBe(0)
    spy.mockRestore()
    expect(widget.list).toHaveLength(1)
    expect(await pullWidgetAnswers(now)).toBe(1)
    expect(widget.list).toEqual([])
  })
  it('넣은 뒤 빼기 전에 꺼져서 한 번 더 넣어도, 그 사이에 복습한 단어를 다시 당기지 않는다', async () => {
    await learned('cloud#n')
    widget.drop = false
    widget.list = [{ id: 'cloud#n', known: false, at: now.getTime() - 60_000 }]
    expect(await pullWidgetAnswers(now)).toBe(1)
    expect(await pullWidgetAnswers(now)).toBe(0)
    await applyReview((await db.cards.get('cloud#n|meaning'))!, Rating.Good, true, 1000, now)
    const after = await due('cloud#n')
    expect(after).toBeGreaterThan(now.getTime())
    expect(await pullWidgetAnswers(new Date(now.getTime() + 60_000))).toBe(0)
    expect(await due('cloud#n')).toBe(after)
  })
  it('「당분간 안 보기」로 미룬 단어는 「몰랐어」를 눌러도 정한 날까지 그대로 (12/28)', async () => {
    await learned('river#n')
    await snoozeWord('river#n', now.getTime() + 90 * DAY)
    const was = await due('river#n')
    widget.list = [{ id: 'river#n', known: false, at: now.getTime() - 1000 }]
    expect(await pullWidgetAnswers(now)).toBe(0)
    expect(await due('river#n')).toBe(was)
    expect(widget.list).toEqual([])
  })
})
