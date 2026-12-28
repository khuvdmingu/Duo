import 'fake-indexeddb/auto'
import { beforeEach, expect, it, vi } from 'vitest'
import type { CardRow, Word } from '@/data/types'
import { db, getKV } from '@/db/db'
import { composeReady } from '@/features/compose/round'
import { buildPhase, getListenPrefs } from '@/features/listen/listenPlan'
import { emptyState, planSession, type SoundState } from '@/features/sound/ladder'
import { buildRound, LOG_KEY, saveRating } from '@/features/translate/round'
import { word } from '@/srs/testkit'
import { loadRiddle, saveRiddle } from './riddle'

/* 12/28 밤 검토: 오래 쓰거나 배운 단어가 적을 때 낼 것이 바닥나는 곳 */
vi.mock('@/native/widget', async (o) => ({ ...(await o<object>()), patchWidget: async () => {} }))
const DAY = 86_400_000
const NAMES = ['abandon', 'borrow', 'carry', 'deliver', 'explain', 'follow', 'gather', 'handle', 'improve', 'judge', 'kick', 'listen']
const put = async (n: number, o: Partial<Word> = {}, due = Date.now() + 90 * DAY) => {
  const ws = NAMES.slice(0, n).map((lemma, i) =>
    word({ id: `${lemma}#v`, lemma, pos: 'v', status: 'learning', introducedAt: i + 1, ko: `뜻${i}`, def: 'to do a thing', examples: [{ en: `They [${lemma}] the plan.`, ko: '문장' }, { en: `We [${lemma}] it today.`, ko: '문장' }], collocations: [{ en: `[${lemma}] a plan`, ko: '' }], ...o }),
  )
  await db.words.bulkPut(ws)
  await db.cards.bulkPut(ws.map((w) => ({ id: `${w.id}|meaning`, wordId: w.id, skill: 'meaning', unlocked: 1, due, fsrs: { reps: 3, lapses: 2, stability: 20 } }) as CardRow))
  return ws
}
beforeEach(async () => {
  await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear()])
})

it('하루 한 단어: 낼 단어가 열둘뿐이어도 날마다 나오고, 사흘 안에는 겹치지 않는다', async () => {
  await put(12, {}, Date.now() + 900 * DAY)
  const ids: string[] = []
  for (let i = 0; i < 40; i++) {
    const r = await loadRiddle(new Date(Date.now() + i * DAY))
    expect(r, `${i}일째`).not.toBeNull()
    ids.push(r!.word.id)
    await saveRiddle({ ...r!.state, end: 'solved' })
  }
  for (let i = 1; i < ids.length; i++) expect(ids.slice(Math.max(0, i - 3), i)).not.toContain(ids[i])
})

it('귀 훈련: 모두 익혀도 셋씩 다시 본다', () => {
  const c = (last: number) => ({ level: 3 as const, recent: [], mastered: true, last })
  const s = { ...emptyState(), c: { rl: c(4), fp: c(1), vb: c(2), ths: c(3) } } as unknown as SoundState
  expect(planSession(s, ['rl', 'fp', 'vb', 'ths'])).toEqual(['fp', 'vb', 'ths'])
})

it('듣기: 학습에서 뺀 단어와 미룬 단어는 읽지 않는다', async () => {
  const ws = await put(12, {}, Date.now() - DAY)
  for (const w of ws.slice(0, 6)) await db.words.update(w.id, { status: 'suspended' })
  await db.words.update(ws[6].id, { snoozeUntil: Date.now() + DAY })
  for (const src of ['recent', 'due', 'hard'] as const) {
    const p = await buildPhase(src, await getListenPrefs())
    expect(new Set(p.phase.ids)).toEqual(new Set(ws.slice(7).map((w) => w.id)))
  }
})

it('문장 만들기는 서른 단어를 익히기 전에는 권하지 않는다', async () => {
  await put(12)
  expect(await composeReady()).toBe(false)
})

it('해석 연습: 배운 단어가 많이 든 문장만 되풀이하지 않고 고루 낸다', async () => {
  // 앞의 열두 단어는 문장마다 배운 단어가 넷씩 들어 있어 점수가 높다
  const ids = Array.from({ length: 48 }, (_, i) => `word${String.fromCharCode(97 + (i % 26), 97 + Math.floor(i / 26))}`)
  const ws = ids.map((lemma, i) =>
    word({ id: `${lemma}#v`, lemma, pos: 'v', status: 'learning', ko: '뜻', examples: Array.from({ length: i < 12 ? 10 : 2 }, (_, k) => ({ en: `They [${lemma}] ${i < 12 ? ids.slice(12, 15).join(' ') : 'it'} ${'very '.repeat(k)}well.`, ko: '문장' })) }),
  )
  await db.words.bulkPut(ws)
  await db.cards.bulkPut(ws.map((w) => ({ id: `${w.id}|meaning`, wordId: w.id, skill: 'meaning', unlocked: 1, due: Date.now() + DAY, fsrs: { reps: 3, lapses: 0, stability: 20 } }) as CardRow))
  const seen = new Set<string>()
  for (let r = 0; r < 6; r++)
    for (const q of (await buildRound()).qs) {
      seen.add(q.word.id)
      await saveRating(q.key, 'all')
    }
  expect((await getKV<unknown[]>(LOG_KEY, [])).length).toBe(60)
  expect(seen.size).toBeGreaterThan(20)
})
