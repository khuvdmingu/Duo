import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { CardRow, FilterBatch, LogRow, Word } from '@/data/types'

/*
 * 백업 왕복 + 폰 기록 옮기기 시험 (12/9 B3). 브라우저 대신 fake-indexeddb 로 진짜 Dexie 를 돌린다.
 * 웹 자동 백업(별도 IndexedDB duo-vocab-backups)을 쓰도록 Capacitor 는 「웹」으로 흉내 낸다.
 */
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false }, registerPlugin: () => ({}) }))
vi.mock('@capacitor/filesystem', () => ({ Directory: {}, Encoding: {}, Filesystem: {} }))
vi.mock('@capacitor/share', () => ({ Share: {} }))

const DAY = 86_400_000
const T = new Date('2026-12-09T09:00:00+09:00')

const { db, getKV, setKV } = await import('@/db/db')
const { autoBackup, DEVICE_KEYS, restore, snapshot, validate } = await import('./backup')
const { runDataMigrations } = await import('@/db/migrate')
const { appWordMap, brokenWord, hydrateWords } = await import('@/data/load')
const { migrateGraduates, GRADUATE_DAYS, graduateDaysOf } = await import('@/srs/graduate')
const { applyReview, introduceWord, reviveOrphans, UNLOCK_STABILITY } = await import('@/srs/session')
const { Rating, reviveCard, schedulerPromise } = await import('@/srs/scheduler')

const w = (id: string, p: Partial<Word>): Word => ({ id, lemma: id.split('#')[0], pos: 'n', level: 'A2', ko: '뜻', examples: [], source: 'oxford', status: 'new', priority: 1, addedAt: 0, ...p })

async function cardsAfter(grades: [number, Date][]) {
  const s = await schedulerPromise
  let c = s.newCard({ now: grades[0]?.[1] ?? T })
  for (const [g, at] of grades) c = s.review({ card: c, grade: g as typeof Rating.Good, now: at }).card
  return c
}
const row = (wordId: string, skill: CardRow['skill'], fsrs: CardRow['fsrs'], unlocked: 0 | 1): CardRow => ({ id: `${wordId}|${skill}`, wordId, skill, unlocked, due: fsrs.dueAt.getTime(), fsrs })

/** 웹 자동 백업 저장소에서 이름이 prefix 로 시작하는 것 */
async function webBackups(prefix: string) {
  const b = new Dexie('duo-vocab-backups')
  b.version(1).stores({ snaps: 'id, at' })
  const out = (await b.table('snaps').toArray()).filter((s: { id: string }) => s.id.startsWith(prefix)) as { id: string; data: string }[]
  b.close()
  return out
}

describe('Dexie v3 → v4: 자동 백업을 먼저 하고 「원래 앎」 확인 통과 카드를 옮긴다', () => {
  const checkAt = new Date(T.getTime() - 3 * DAY)
  let oldDueA = 0

  beforeAll(async () => {
    // 예전 앱(v3)이 만든 DB
    const old = new Dexie('duo-vocab')
    old.version(1).stores({ words: 'id, lemma, status, priority, level, source, introducedAt', cards: 'id, wordId, skill, due, unlocked', logs: '++id, at, cardId, wordId', kv: 'key' })
    old.version(2).stores({ words: 'id, lemma, status, priority, level, source, introducedAt, pos, *tags' })
    old.version(3).stores({ batches: 'id, at, level, state' })
    await old.open()
    const known = { kind: 'known' as const, at: checkAt.getTime() - 3 * DAY, via: 'check' as const }
    const passed = await cardsAfter([[Rating.Good, checkAt]])
    oldDueA = passed.dueAt.getTime()
    const fresh = (await schedulerPromise).newCard({ now: checkAt })
    await old.table('words').bulkPut([
      w('apple#n', { status: 'known', decision: { ...known, check: { at: checkAt.getTime(), ok: true } } }), // 확인 통과
      w('bread#n', { status: 'known', decision: known }), // 확인 전
      w('cloud#n', { status: 'learning', decision: { kind: 'learn', at: 0, via: 'intro' } }), // 배우는 단어
      w('drum#n', { status: 'known', decision: { ...known, check: { at: checkAt.getTime(), ok: true } } }), // 철자를 이미 풀어 봄
      // 12/10 F3: 빠른 거르기로 카드 없이 뺐다가 확인 퀴즈에서 틀려 「배우는 중」이 된 미아 · 확인을 맞혔는데 카드 없는 단어
      w('eel#n', { status: 'learning', introducedAt: checkAt.getTime(), decision: { ...known, check: { at: checkAt.getTime(), ok: false } }, screened: { at: 1, ok: true, bulk: 'fb-1-A1' } }),
      w('fig#n', { status: 'known', decision: { ...known, check: { at: checkAt.getTime(), ok: true } }, screened: { at: 1, ok: true, bulk: 'fb-1-A1' } }),
    ])
    await old.table('cards').bulkPut([
      row('apple#n', 'meaning', passed, 1),
      row('apple#n', 'spelling', { ...fresh, dueAt: new Date(checkAt.getTime() + DAY) }, 1),
      row('apple#n', 'listening', { ...fresh, dueAt: new Date(checkAt.getTime() + DAY) }, 1),
      row('bread#n', 'meaning', { ...fresh, dueAt: new Date(T.getTime() + 2 * DAY) }, 1),
      row('bread#n', 'spelling', fresh, 0),
      row('cloud#n', 'meaning', await cardsAfter([[Rating.Good, checkAt]]), 1),
      row('cloud#n', 'spelling', fresh, 1),
      row('drum#n', 'meaning', await cardsAfter([[Rating.Good, checkAt]]), 1),
      row('drum#n', 'spelling', await cardsAfter([[Rating.Good, checkAt]]), 1),
    ])
    await old.table('logs').bulkAdd([{ cardId: 'apple#n|meaning', wordId: 'apple#n', skill: 'meaning', at: checkAt.getTime(), rating: 3, correct: true, ms: 2000 } satisfies LogRow])
    await old.table('kv').put({ key: 'settings', value: { dailyNew: 50 } })
    await old.table('batches').put({ id: 'fb-1-A1', at: 1, level: 'A1', source: 'placement', sourceLabel: '어휘량 재기', asked: 20, ok: 19, passed: true, words: 800, state: 'applied' } satisfies FilterBatch)
    old.close()
  })

  it('v4 로 열면 옮기기가 걸리고, 돌리면 백업부터 남긴 뒤 옮긴다', async () => {
    // v3 에서 v5 로 한 번에: 두 단계가 다 걸린다 (판 5 = 12/10 F3 미아 되살리기 + 안 쓰는 색인 빼기)
    expect(await getKV<string[]>('pendingMigrations', [])).toEqual(['b3-graduate', 'f3-orphans'])
    expect(db.verno).toBe(5)
    expect(db.words.schema.indexes.map((i) => i.name).sort()).toEqual(['introducedAt', 'lemma', 'pos', 'source', 'status'])
    expect(await runDataMigrations()).toBe(2)

    const card = (id: string) => db.cards.get(id) as Promise<CardRow>
    // 확인 통과: 마지막 복습(확인)에서 33일 뒤, 안정도 33일 이상
    const a = await card('apple#n|meaning')
    expect(a.due).toBe(checkAt.getTime() + graduateDaysOf('apple#n') * DAY) // 33±3일 (12/10 결정 ⑩)
    expect(reviveCard(a.fsrs).dueAt.getTime()).toBe(a.due)
    expect(a.fsrs.stability).toBeGreaterThanOrEqual(GRADUATE_DAYS)
    // 열렸지만 안 푼 철자·듣기는 다시 잠금
    expect((await card('apple#n|spelling')).unlocked).toBe(0)
    expect((await card('apple#n|listening')).unlocked).toBe(0)
    // 확인 전·배우는 단어·이미 풀어 본 카드는 그대로
    expect((await card('bread#n|meaning')).due).toBe(T.getTime() + 2 * DAY)
    expect((await card('cloud#n|spelling')).unlocked).toBe(1)
    expect((await card('drum#n|spelling')).unlocked).toBe(1)
    // F3: 미아는 카드가 생겨 바로 복습에 나오고(철자·듣기는 잠김), 확인을 맞힌 카드 없는 단어는 확인한 날 + 33일에 재확인
    expect((await card('eel#n|meaning')).unlocked).toBe(1)
    expect((await card('eel#n|meaning')).due).toBeLessThanOrEqual(Date.now())
    expect((await card('eel#n|spelling')).unlocked).toBe(0)
    const fig = (await card('fig#n|meaning')).due
    expect(fig).toBeGreaterThanOrEqual(checkAt.getTime() + graduateDaysOf('fig#n') * DAY) // 지난 날이면 지금(곧 복습)
    expect(fig).toBeLessThanOrEqual(Math.max(Date.now(), checkAt.getTime() + graduateDaysOf('fig#n') * DAY))
    expect((await db.words.get('eel#n'))!.status).toBe('learning')

    // 옮기기 전에 백업이 남았고, 그 백업에는 옮기기 전 복습일이 들어 있다
    const snaps = await webBackups('duo-before-migrate-')
    expect(snaps).toHaveLength(1)
    const saved = validate(JSON.parse(snaps[0].data))
    expect(saved.cards.find((c) => c.id === 'apple#n|meaning')!.due).toBe(oldDueA)
    expect(saved.batches).toHaveLength(1)

    // 다 돌렸으면 다시 안 돌고, 단계 자체도 두 번 돌려도 같다
    expect(await getKV<string[]>('pendingMigrations', [])).toEqual([])
    expect(await runDataMigrations()).toBe(0)
    expect(await migrateGraduates()).toEqual({ graduated: 0, relocked: 0, opened: 0 })
    expect((await getKV<{ name: string; result: Record<string, number> }[]>('migrationLog', []))[0]).toMatchObject({ name: 'b3-graduate', result: { graduated: 2, relocked: 2 } })
    expect((await getKV<{ name: string; result: Record<string, number> }[]>('migrationLog', []))[1]).toMatchObject({ name: 'f3-orphans', result: { learning: 1, recheck: 1 } })
    expect(await reviveOrphans()).toEqual({ learning: 0, recheck: 0 })
  })

  it('백업 왕복: 내보낸 파일로 되돌리면 단어·카드·기록·거르기 기록·설정이 그대로다', async () => {
    await db.logs.add({ cardId: 'apple#n|meaning', wordId: 'apple#n', skill: 'meaning', at: T.getTime(), rating: 3, correct: true, ms: 1800, r: 0.93, s: 33, fmt: 'card', ex: 'e0', sess: T.getTime() })
    // 앱 단어 파일 내용이 든 실제 단어도 하나 (줄여 담고 다시 채우는지)
    const app = (await appWordMap()).get('orange#n')!
    await db.words.put({ ...hydrateWords([{ id: 'orange#n', source: 'oxford', status: 'learning', priority: 3, addedAt: 1, introducedAt: 5 }], new Map([['orange#n', app]]))[0], mnemonic: '오렌지' })
    const wordsBefore = await db.words.toArray()
    const before = await snapshot()
    expect(before.slim).toBe(true)
    const orange = before.words.find((w) => w.id === 'orange#n')!
    expect(orange.ko).toBeUndefined() // 앱 파일과 같은 뜻은 백업에 안 담는다
    expect(orange.mnemonic).toBe('오렌지')
    const file = validate(JSON.parse(JSON.stringify(before)))
    // 되돌리기 전에 조금 바꿔 둔다 (되돌리면 사라져야 함)
    await db.words.update('bread#n', { status: 'learning' })
    await db.batches.clear()
    await restore(file)

    const after = await snapshot()
    const plain = (x: unknown) => JSON.parse(JSON.stringify(x))
    expect(plain(after.words)).toEqual(plain(before.words))
    // 폰 DB 의 단어도 (다시 채운 내용까지) 되돌리기 전과 똑같다
    const byId = (ws: unknown[]) => plain(ws).sort((a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id))
    expect(byId(await db.words.toArray())).toEqual(byId(wordsBefore))
    expect((await db.words.get('orange#n'))!.ko).toBe(app.senses![0].ko)
    expect(plain(after.cards)).toEqual(plain(before.cards))
    expect(plain(after.logs)).toEqual(plain(before.logs))
    expect(after.batches).toHaveLength(1)
    const kvOf = (b: typeof before) => plain(b.kv.filter((k) => !['lastRestoreAt', 'pendingMigrations', 'lastAutoBackupAt'].includes(k.key)))
    expect(kvOf(after)).toEqual(kvOf(before))
    // 날짜는 Date 로 되살아난다
    expect((await db.cards.get('apple#n|meaning'))!.fsrs.dueAt).toBeInstanceOf(Date)
    // 되돌린 뒤엔 옮기기가 다시 걸리고(옛 백업 대비), 돌려도 바뀌는 게 없다
    expect(await getKV<string[]>('pendingMigrations', [])).toEqual(['b3-graduate', 'f3-orphans'])
    expect(await migrateGraduates()).toEqual({ graduated: 0, relocked: 0, opened: 0 })
    // 되돌리기 전 상태도 따로 남았다
    expect(await webBackups('duo-before-restore-')).toHaveLength(1)
  })

  it('12/9 전 백업(판 2, 단어 내용 통째로)도 그대로 되돌린다', async () => {
    const full = await db.words.toArray()
    const cur = await snapshot()
    const v2 = { ...JSON.parse(JSON.stringify(cur)), version: 2, slim: undefined, words: JSON.parse(JSON.stringify(full)) }
    delete v2.slim
    await db.words.clear()
    await restore(validate(v2))
    const plain = (x: unknown) => JSON.parse(JSON.stringify(x))
    const byId = (ws: unknown[]) => plain(ws).sort((a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id))
    expect(byId(await db.words.toArray())).toEqual(byId(full))
  })

  it('옛 백업(옮기기 전)을 되돌리면 지금 규칙으로 다시 옮긴다', async () => {
    const [snap] = await webBackups('duo-before-migrate-')
    await restore(validate(JSON.parse(snap.data)))
    expect((await db.cards.get('apple#n|meaning'))!.due).toBe(oldDueA)
    await runDataMigrations()
    expect((await db.cards.get('apple#n|meaning'))!.due).toBe(checkAt.getTime() + graduateDaysOf('apple#n') * DAY)
    expect((await db.cards.get('apple#n|spelling'))!.unlocked).toBe(0)
  })

  it('앱 단어 파일에서 빠진 단어가 든 줄인 백업은 그 단어·카드만 빼고 되돌린다 (공부 기록은 남김, 12/9)', async () => {
    const cur = JSON.parse(JSON.stringify(await snapshot()))
    expect(cur.slim).toBe(true)
    // 다음 판 앱에서 id 가 빠지거나 바뀐 단어 흉내: 내용 칸이 빠진 채로 담긴 단어 + 그 카드 + 기록
    cur.words.push({ id: 'zzgone#n', source: 'oxford', status: 'learning', priority: 1, addedAt: 1 })
    cur.cards.push({ ...cur.cards[0], id: 'zzgone#n|meaning', wordId: 'zzgone#n' })
    cur.logs.push({ cardId: 'zzgone#n|meaning', wordId: 'zzgone#n', skill: 'meaning', at: T.getTime(), rating: 3, correct: true, ms: 1500 })
    const n = cur.words.length
    expect(await restore(validate(cur))).toEqual({ dropped: 1, fixed: 0 })
    expect(await db.words.get('zzgone#n')).toBeUndefined()
    expect(await db.cards.where('wordId').equals('zzgone#n').count()).toBe(0)
    expect(await db.logs.where('wordId').equals('zzgone#n').count()).toBe(1)
    expect(await db.words.count()).toBe(n - 1)
    // 남은 단어는 모두 내용이 채워졌다
    expect((await db.words.toArray()).filter(brokenWord)).toHaveLength(0)
    // 빠진 단어가 없으면 0
    expect(await restore(validate(JSON.parse(JSON.stringify(await snapshot()))))).toEqual({ dropped: 0, fixed: 0 })
  })

  it('지금 상태를 먼저 백업하지 못하면 아무것도 지우지 않고 멈춘다 (12/10 K4)', async () => {
    const file = validate(JSON.parse(JSON.stringify(await snapshot())))
    await db.words.update('bread#n', { status: 'learning' })
    const logs = await db.logs.count()
    // 백업 파일을 글로 바꾸는 순간 실패하게 (저장 공간이 없을 때처럼)
    const orig = JSON.stringify
    const spy = vi.spyOn(JSON, 'stringify').mockImplementation(((v: unknown, ...rest: never[]) => {
      if (v && typeof v === 'object' && 'app' in v && 'logs' in v) throw new Error('저장 공간 없음')
      return orig(v, ...rest)
    }) as typeof JSON.stringify)
    try {
      await expect(restore(file)).rejects.toThrow('복원을 멈췄어요')
    } finally {
      spy.mockRestore()
    }
    expect((await db.words.get('bread#n'))!.status).toBe('learning')
    expect(await db.logs.count()).toBe(logs)
    await restore(file)
    expect((await db.words.get('bread#n'))!.status).not.toBe('learning')
  })
})

describe('이 폰에만 맞는 칸과 빈 기록 (12/25)', () => {
  it('복원해도 이 폰의 파일 목록, 권한, 백업 상태는 지금 값이 남고 나머지는 백업의 값으로 바뀐다', async () => {
    const [music, memes, ...rest] = DEVICE_KEYS
    await setKV(music, ['예전 곡'])
    await setKV(memes, ['예전 짤'])
    for (const k of rest) await setKV(k, 'old')
    await setKV('bestStreak', 3)
    const file = validate(JSON.parse(JSON.stringify(await snapshot())))
    expect(file.kv.map((k) => k.key)).toEqual(expect.arrayContaining([...DEVICE_KEYS]))
    // 백업한 뒤: 곡을 더 넣고, 짤 목록 칸은 없어지고, 최고 기록이 바뀌었다
    await setKV(music, ['예전 곡', '새 곡'])
    await db.kv.delete(memes)
    for (const k of rest) await setKV(k, 'now')
    await setKV('bestStreak', 9)
    await restore(file)
    expect(await getKV(music, null)).toEqual(['예전 곡', '새 곡'])
    expect(await db.kv.get(memes)).toBeUndefined()
    // 복원 직전 백업이 성공해서 자동 백업 두 칸은 방금 값으로 바뀐다
    for (const k of rest.filter((k) => !k.startsWith('lastAutoBackup'))) expect(await getKV(k, null)).toBe('now')
    expect(await getKV<number>('lastAutoBackupAt', 0)).toBeGreaterThan(Date.now() - 60_000)
    expect(await db.kv.get('lastAutoBackupError')).toBeUndefined()
    expect(await getKV('bestStreak', 0)).toBe(3)
  })

  it('학습 기록이 없어도 「지금 저장」과 직전 백업은 쓰고, 저절로 하는 백업은 건너뛴다', async () => {
    await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.delete('lastAutoBackupAt')])
    expect(await autoBackup('session')).toBe(true)
    expect(await db.kv.get('lastAutoBackupAt')).toBeUndefined()
    expect(await autoBackup('manual')).toBe(true)
    expect(await db.kv.get('lastAutoBackupAt')).toBeDefined()
    expect(await autoBackup('before-reset')).toBe(true)
    expect(await webBackups('duo-before-reset-')).toHaveLength(1)
  })
})

describe('backupsToPrune — 폰 자동 백업 정리 (12/10 K5)', () => {
  it('날마다 백업은 14개, 직전 백업은 종류와 상관없이 최근 5개만 남긴다', async () => {
    const { backupsToPrune } = await import('./backup')
    const autos = Array.from({ length: 16 }, (_, i) => `duo-auto-2026-12-${String(i + 1).padStart(2, '0')}.json`)
    const befores = [
      'duo-before-migrate-2026-12-01-0900.json',
      'duo-before-restore-2026-12-02-0900.json',
      'duo-before-reset-2026-12-03-0900.json',
      'duo-before-migrate-2026-12-04-0900.json',
      'duo-before-restore-2026-12-05-0900.json',
      'duo-before-restore-2026-12-05-2100.json',
      'duo-before-migrate-2026-12-06-0900.json',
    ]
    const gone = backupsToPrune([...autos, ...befores, 'my-export.json'])
    expect(gone.filter((n) => n.startsWith('duo-auto-'))).toEqual(['duo-auto-2026-12-02.json', 'duo-auto-2026-12-01.json'])
    expect(gone.filter((n) => n.startsWith('duo-before-')).sort()).toEqual(['duo-before-migrate-2026-12-01-0900.json', 'duo-before-restore-2026-12-02-0900.json'])
    expect(gone).not.toContain('my-export.json')
  })
})

describe('backupsToPrune — 그날 첫 「복원 직전」은 남긴다 (Duet B1)', () => {
  it('하루에 여러 번 되돌려도 그날 맨 처음 상태는 지우지 않는다', async () => {
    const { backupsToPrune } = await import('./backup')
    const befores = ['090000', '091000', '092000', '093000', '094000', '095000', '100000'].map((t) => `duo-before-restore-2026-12-20-${t}.json`)
    const gone = backupsToPrune(befores)
    expect(gone).not.toContain('duo-before-restore-2026-12-20-090000.json')
    expect(gone).toEqual(['duo-before-restore-2026-12-20-091000.json'])
  })
})

describe('backupWhen — 자동 백업 목록 최신순 (Duet B2)', () => {
  it('이름에서 날짜-시각만 뽑고, 분 단위 옛 이름과 초 단위 새 이름이 섞여도 시간순', async () => {
    const { backupWhen } = await import('./backup')
    expect(backupWhen('duo-auto-2026-12-19.json')).toBe('2026-12-19')
    expect(backupWhen('duo-before-restore-2026-12-19-153012.json')).toBe('2026-12-19-153012')
    const names = ['duo-before-reset-2026-12-01-0900.json', 'duo-auto-2026-12-19.json', 'duo-before-restore-2026-12-19-093000.json', 'duo-before-restore-2026-12-19-0915.json']
    expect([...names].sort((a, b) => backupWhen(b).localeCompare(backupWhen(a)))).toEqual([
      'duo-before-restore-2026-12-19-093000.json',
      'duo-before-restore-2026-12-19-0915.json',
      'duo-auto-2026-12-19.json',
      'duo-before-reset-2026-12-01-0900.json',
    ])
  })
})

describe('applyReview: 확인을 맞히면 졸업, 철자·듣기는 「원래 앎」인 동안 안 연다', () => {
  beforeAll(async () => {
    await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear()])
  })

  it('「알아요」 단어의 확인을 맞히면 33일 뒤, 철자·듣기는 잠긴 채', async () => {
    const word = w('eagle#n', {})
    await db.words.put(word)
    await introduceWord(word, { asKnown: true, checkInDays: 3, via: 'intro', now: T })
    const at = new Date(T.getTime() + 3 * DAY)
    const m = (await db.cards.get('eagle#n|meaning'))!
    const out = await applyReview({ ...m, fsrs: reviveCard(m.fsrs) }, Rating.Good, true, 3000, at)
    expect(out.card.due).toBe(at.getTime() + graduateDaysOf('eagle#n') * DAY)
    expect(out.againAt).toBeNull()
    expect(out.unlockedNow).toBe(false)
    expect((await db.cards.get('eagle#n|spelling'))!.unlocked).toBe(0)
    const after = (await db.words.get('eagle#n'))!
    expect(after.status).toBe('known')
    expect(after.decision?.check).toEqual({ at: at.getTime(), ok: true })
  })

  it('자꾸 잊는 단어(최근 30일에 뜻을 잊은 날이 4일째)는 빈칸·듣기를 쉬고, 다른 날 뜻을 맞혀 자리 잡으면 연다 (12/10 P5)', async () => {
    const word = w('fragile#adj', { status: 'learning', decision: { kind: 'learn', at: 0, via: 'intro' } })
    await db.words.put(word)
    const s = await schedulerPromise
    const at = new Date(T.getTime() + 20 * DAY)
    const base = s.review({ card: s.newCard({ now: T }), grade: Rating.Good, now: T }).card
    // 잊기 전 안정도가 커서 잊은 직후에도 4일을 넘는 단어 (예전엔 다음 답 한 번에 바로 다시 열렸다)
    const worn = { ...base, lapses: 3, stability: 30, dueAt: at, lastReviewAt: new Date(at.getTime() - 30 * DAY) }
    // 빈칸 카드는 복습한 적 있고 원래 복습일이 3주 뒤
    const spell = { ...s.review({ card: s.newCard({ now: T }), grade: Rating.Good, now: T }).card, dueAt: new Date(at.getTime() + 21 * DAY) }
    await db.cards.bulkPut([
      { id: 'fragile#adj|meaning', wordId: 'fragile#adj', skill: 'meaning', unlocked: 1, due: at.getTime(), fsrs: worn },
      { id: 'fragile#adj|spelling', wordId: 'fragile#adj', skill: 'spelling', unlocked: 1, due: at.getTime() + 21 * DAY, fsrs: spell },
      { id: 'fragile#adj|listening', wordId: 'fragile#adj', skill: 'listening', unlocked: 1, due: at.getTime(), fsrs: s.newCard({ now: T }) },
    ])
    // 최근 30일에 이미 사흘 잊었다
    await db.logs.bulkAdd([3, 9, 15].map((d) => ({ cardId: 'fragile#adj|meaning', wordId: 'fragile#adj', skill: 'meaning' as const, at: at.getTime() - d * DAY, rating: Rating.Again, correct: false, ms: 4000, r: 0.8 })))
    const m = (await db.cards.get('fragile#adj|meaning'))!
    const miss = await applyReview({ ...m, fsrs: reviveCard(m.fsrs) }, Rating.Again, false, 4000, at)
    expect(miss.leech).toBe(true)
    expect(miss.pausedSkills).toBe(true)
    const sp = (await db.cards.get('fragile#adj|spelling'))!
    expect(sp.unlocked).toBe(0)
    expect(sp.pausedAt).toBe(at.getTime())
    expect((await db.cards.get('fragile#adj|listening'))!.unlocked).toBe(0)
    // 같은 날 다시 맞혀도(안정도가 4일을 넘어도) 열지 않는다
    const sameDay = await applyReview(miss.card, Rating.Good, true, 3000, new Date(at.getTime() + 600_000))
    expect(sameDay.card.fsrs.stability).toBeGreaterThanOrEqual(4)
    expect(sameDay.unlockedNow).toBe(false)
    // 다음 날 맞히면 연다. 복습한 적 있는 빈칸 카드는 원래 복습일(3주 뒤)을 그대로
    const next = await applyReview(sameDay.card, Rating.Good, true, 3000, new Date(at.getTime() + DAY))
    expect(next.unlockedNow).toBe(true)
    expect(next.pausedSkills).toBe(false)
    expect(next.leech).toBe(false) // 맞힌 답에는 「자꾸 도망가는 단어」 상자를 안 띄운다 (12/10)
    const reopened = (await db.cards.get('fragile#adj|spelling'))!
    expect(reopened.unlocked).toBe(1)
    expect(reopened.pausedAt).toBeUndefined()
    expect(reopened.due).toBe(at.getTime() + 21 * DAY)
    expect((await db.cards.get('fragile#adj|listening'))!.due).toBe(new Date(at.getTime() + DAY).setHours(0, 0, 0, 0) + DAY)
  })

  it('잊은 날이 30일 안에 사흘뿐이면 쉬지 않는다 (예전 기준: 평생 4번)', async () => {
    const word = w('brittle#adj', { status: 'learning', decision: { kind: 'learn', at: 0, via: 'intro' } })
    await db.words.put(word)
    const s = await schedulerPromise
    const at = new Date(T.getTime() + 20 * DAY)
    const base = s.review({ card: s.newCard({ now: T }), grade: Rating.Good, now: T }).card
    await db.cards.bulkPut([
      { id: 'brittle#adj|meaning', wordId: 'brittle#adj', skill: 'meaning', unlocked: 1, due: at.getTime(), fsrs: { ...base, lapses: 9, stability: 6, dueAt: at, lastReviewAt: new Date(at.getTime() - 6 * DAY) } },
      { id: 'brittle#adj|spelling', wordId: 'brittle#adj', skill: 'spelling', unlocked: 1, due: at.getTime(), fsrs: s.newCard({ now: T }) },
    ])
    await db.logs.bulkAdd([5, 40, 60].map((d) => ({ cardId: 'brittle#adj|meaning', wordId: 'brittle#adj', skill: 'meaning' as const, at: at.getTime() - d * DAY, rating: Rating.Again, correct: false, ms: 4000, r: 0.8 })))
    const m = (await db.cards.get('brittle#adj|meaning'))!
    const out = await applyReview({ ...m, fsrs: reviveCard(m.fsrs) }, Rating.Again, false, 4000, at)
    expect(out.pausedSkills).toBe(false)
    expect(out.leech).toBe(true) // 연상 문장 상자는 평생 잊은 수로 (틀린 답일 때)
    expect((await db.cards.get('brittle#adj|spelling'))!.unlocked).toBe(1)
  })

  it('목표 수준 외래어는 「원래 앎」이어도 확인을 맞히면 철자·듣기를 연다 (12/9 사용자 결정)', async () => {
    const loan = { ko: '컨셉', same: true }
    const goalWord = w('concept#n', { level: 'B2', loan })
    const easyWord = w('pizza#n', { level: 'A1', loan: { ko: '피자', same: true } })
    for (const x of [goalWord, easyWord]) {
      await db.words.put(x)
      await introduceWord(x, { asKnown: true, checkInDays: 3, via: 'check', now: T })
    }
    const at = new Date(T.getTime() + 3 * DAY)
    const review = async (id: string) => {
      const m = (await db.cards.get(`${id}|meaning`))!
      return applyReview({ ...m, fsrs: reviveCard(m.fsrs) }, Rating.Good, true, 3000, at)
    }
    const a = await review('concept#n')
    expect(a.card.due).toBe(at.getTime() + graduateDaysOf('concept#n') * DAY) // 뜻 카드는 그대로 졸업
    expect(a.unlockedNow).toBe(true)
    expect((await db.cards.get('concept#n|spelling'))!.unlocked).toBe(1)
    // 목표 수준이 아닌 외래어(A1)는 예전처럼 잠근 채
    expect((await review('pizza#n')).unlockedNow).toBe(false)
    expect((await db.cards.get('pizza#n|spelling'))!.unlocked).toBe(0)
  })

  it('옮기기: 확인을 맞힌 목표 수준 외래어의 잠긴 철자·듣기는 내일부터 연다', async () => {
    const x = w('trend#n', { level: 'B2', status: 'known', loan: { ko: '트렌드', same: true }, decision: { kind: 'known', at: 0, via: 'check', check: { at: T.getTime(), ok: true } } })
    await db.words.put(x)
    const s = await schedulerPromise
    const passed = s.review({ card: s.newCard({ now: T }), grade: Rating.Good, now: T }).card
    await db.cards.bulkPut([
      { id: 'trend#n|meaning', wordId: 'trend#n', skill: 'meaning', unlocked: 1, due: passed.dueAt.getTime(), fsrs: passed },
      { id: 'trend#n|spelling', wordId: 'trend#n', skill: 'spelling', unlocked: 0, due: 0, fsrs: s.newCard({ now: T }) },
    ])
    const r = await migrateGraduates(T)
    expect(r.opened).toBe(1)
    const sp = (await db.cards.get('trend#n|spelling'))!
    expect(sp.unlocked).toBe(1)
    expect(sp.due).toBeGreaterThan(T.getTime())
    expect((await migrateGraduates(T)).opened).toBe(0) // 두 번 돌려도 같다
  })

  it('확인에서 틀리면 배우는 단어가 되고, 그 뒤 맞히면 철자·듣기가 열린다', async () => {
    const word = w('flute#n', {})
    await db.words.put(word)
    await introduceWord(word, { asKnown: true, checkInDays: 3, via: 'check', now: T })
    const at = new Date(T.getTime() + 3 * DAY)
    const m = (await db.cards.get('flute#n|meaning'))!
    const miss = await applyReview({ ...m, fsrs: reviveCard(m.fsrs) }, Rating.Again, false, 5000, at)
    expect((await db.words.get('flute#n'))!.status).toBe('learning')
    expect(miss.card.due - at.getTime()).toBeLessThan(DAY)
    // 이제 배우는 단어라, 뜻이 자리 잡으면(안정도 4일) 철자·듣기를 연다
    let card = miss.card
    let opened = false
    for (let i = 0; i < 6 && !opened; i++) {
      const out = await applyReview(card, Rating.Good, true, 3000, new Date(Math.max(card.due, at.getTime() + 600_000)))
      card = out.card
      opened = out.unlockedNow
      if (opened) expect(card.fsrs.stability).toBeGreaterThanOrEqual(UNLOCK_STABILITY)
    }
    expect(opened).toBe(true)
    expect((await db.cards.get('flute#n|spelling'))!.unlocked).toBe(1)
  })

  it('「외울게요」 단어는 뜻 안정도가 4일이 되면 다음 날 철자·듣기를 연다 (12/9 C1, 예전엔 한 번 맞힌 다음 날)', async () => {
    const word = w('grape#n', {})
    await db.words.put(word)
    const m = await introduceWord(word, { via: 'intro', now: T })
    // 바퀴 끝 떠올리기: 안정도 3.9일 → 아직 안 연다
    const first = await applyReview({ ...m, fsrs: reviveCard(m.fsrs) }, Rating.Good, true, 3000, new Date(T.getTime() + 600_000))
    expect(first.card.fsrs.stability).toBeLessThan(UNLOCK_STABILITY)
    expect(first.unlockedNow).toBe(false)
    // 다음 복습에서 맞히면 연다 (내일부터)
    const at = new Date(first.card.due)
    const second = await applyReview(first.card, Rating.Good, true, 3000, at)
    expect(second.card.fsrs.stability).toBeGreaterThanOrEqual(UNLOCK_STABILITY)
    expect(second.unlockedNow).toBe(true)
    const sp = (await db.cards.get('grape#n|spelling'))!
    expect(sp.unlocked).toBe(1)
    expect(sp.due).toBeGreaterThan(at.getTime())
  })

  it('철자·듣기 카드는 목표 기억률 0.8 이라 같은 답에도 뜻 카드보다 간격이 길다 (12/10 결정 ②)', async () => {
    const sp = (await db.cards.get('grape#n|spelling'))!
    const me = (await db.cards.get('grape#n|meaning'))!
    // 목표 날짜(기본 2027-01-31) 뒤에 견준다: 그 전에는 빈칸·듣기 간격을 21일까지만 둔다 (12/10 결정 ②)
    const at = new Date('2027-03-01T09:00:00')
    const base = { ...me.fsrs, dueAt: at } // 같은 기억 상태에서 견줌
    const a = await applyReview({ ...me, fsrs: reviveCard(base) }, Rating.Good, true, 3000, at)
    const b = await applyReview({ ...sp, fsrs: reviveCard(base) }, Rating.Good, true, 3000, at)
    expect(b.card.due).toBeGreaterThan(a.card.due)
  })
})
