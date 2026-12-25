import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/*
 * 12/12 위젯 ▶ 를 앱 없이: 홈이 다음 듣기 판을 미리 만들어 재생 서비스에 파일로 넘겨 둔다 (prepareForWidget).
 * - 판이 없으면 새 판을 만들어(듣기 화면이 여는 판과 같다) 넘긴다
 * - 같은 판·자리·설정이면 다시 넘기지 않는다
 * - 서비스가 읽는 중이면 건드리지 않는다
 */
const native = vi.hoisted(() => ({ alive: false, prepared: [] as { session: string; index: number; items: unknown[] }[] }))
vi.mock('@/native/listenPlayer', () => ({
  nativeListen: () => true,
  playerState: async () => ({ session: '', index: 0, total: 0, playing: native.alive, ended: false, mark: '', alive: native.alive }),
  playerPrepare: async (o: { session: string; index: number; items: unknown[] }) => {
    native.prepared.push(o)
  },
}))

const { db, setKV } = await import('@/db/db')
const { appWordsForTest } = await import('@/features/compose/testdata')
const { LISTEN_DEFAULT, buildPhase, getPhase, prepareForWidget, savePhase, sessionOf } = await import('./listenPlan')

beforeEach(async () => {
  await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear()])
  native.alive = false
  native.prepared = []
  const all = appWordsForTest().slice(0, 300)
  const now = Date.now()
  await db.words.bulkPut(all.map((w, i) => (i < 80 ? { ...w, status: 'learning' as const, introducedAt: now - i * 60_000 } : { ...w, status: 'new' as const })))
})

describe('판 이름 (sessionOf)', () => {
  it('만든 때가 없는 옛 판은 예전 이름 그대로', () => {
    expect(sessionOf({ day: '2026-12-12', src: 'recent', minutes: 15, ids: ['a', 'b'], idx: 1, main: 2, at: 1 })).toBe('2026-12-12:recent:2:a')
  })

  it('단어가 같은 새 판도 이름이 다르고, 듣는 동안에는 안 바뀐다', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000)
    try {
      const a = (await buildPhase('recent', LISTEN_DEFAULT)).phase
      now.mockReturnValue(1_800_000_060_000)
      const b = (await buildPhase('recent', LISTEN_DEFAULT)).phase
      expect(b.ids).toEqual(a.ids)
      expect(sessionOf(b)).not.toBe(sessionOf(a))
      expect(sessionOf(b).slice(0, 10)).toBe(b.day)
      now.mockReturnValue(1_800_000_120_000)
      await savePhase({ ...b, idx: 3 })
      expect(sessionOf((await getPhase())!)).toBe(sessionOf(b))
    } finally {
      now.mockRestore()
    }
  })
})

describe('위젯 ▶ 를 앱 없이 — 다음 듣기 판 미리 넘기기', () => {
  it('판이 없으면 새 판을 만들어 넘기고, 같은 판이면 다시 안 넘긴다', async () => {
    await prepareForWidget()
    const ph = await getPhase()
    expect(ph?.ids.length).toBeGreaterThan(0)
    expect(native.prepared).toHaveLength(1)
    expect(native.prepared[0].session).toBe(sessionOf(ph!))
    expect(native.prepared[0].index).toBe(0)
    expect(native.prepared[0].items).toHaveLength(ph!.ids.length)

    await prepareForWidget()
    expect(native.prepared).toHaveLength(1)
    expect((await getPhase())?.ids).toEqual(ph!.ids)
  })

  it('듣던 자리가 바뀌면 그 자리로 다시 넘긴다', async () => {
    await prepareForWidget()
    const ph = (await getPhase())!
    await setKV('listenPhase', { ...ph, idx: 3 })
    await prepareForWidget()
    expect(native.prepared).toHaveLength(2)
    expect(native.prepared[1].index).toBe(3)
    expect(native.prepared[1].session).toBe(sessionOf(ph))
  })

  it('서비스가 읽는 중이면 아무것도 안 한다', async () => {
    native.alive = true
    await prepareForWidget()
    expect(native.prepared).toHaveLength(0)
    expect(await getPhase()).toBeNull()
  })
})
