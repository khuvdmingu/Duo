import 'fake-indexeddb/auto'
import { beforeEach, expect, it, vi } from 'vitest'

vi.mock('@/backup/backup', () => ({ autoBackup: vi.fn(async () => true) }))
vi.mock('@/srs/graduate', () => ({ migrateGraduates: vi.fn(async () => ({ graduated: 1 })) }))
const revive = vi.fn(async () => ({ learning: 0 }))
vi.mock('@/srs/session', () => ({ reviveOrphans: () => revive() }))

const { db, getKV, setKV } = await import('./db')
const { runDataMigrations } = await import('./migrate')
const { autoBackup } = await import('@/backup/backup')

beforeEach(async () => {
  await db.kv.clear()
  vi.mocked(autoBackup).mockClear()
})

it('한 단계가 계속 실패해도 직전 백업은 단계마다 한 번만 만들고, 끝낸 단계의 기록은 남긴다 (Duet Q10)', async () => {
  await setKV('pendingMigrations', ['b3-graduate', 'f3-orphans'])
  revive.mockRejectedValue(new Error('x'))
  for (let i = 0; i < 6; i++) await runDataMigrations().catch(() => {})
  expect(autoBackup).toHaveBeenCalledTimes(2) // 두 단계가 남았을 때, 한 단계가 남았을 때
  expect((await getKV<{ name: string }[]>('migrationLog', [])).map((x) => x.name)).toEqual(['b3-graduate'])
  revive.mockResolvedValue({ learning: 0 })
  expect(await runDataMigrations()).toBe(1)
  expect(await getKV('pendingMigrations', null)).toEqual([])
})
