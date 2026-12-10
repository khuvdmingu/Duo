import { getKV, MIGRATIONS, setKV, type MigrationName } from './db'
import { autoBackup } from '@/backup/backup'
import { migrateGraduates } from '@/srs/graduate'
import { reviveOrphans } from '@/srs/session'

/*
 * 폰 기록 옮기기 (12/9): Dexie 버전을 올릴 때 upgrade 가 단계 이름을 KV pendingMigrations 에 걸어 두고,
 * 앱이 켜진 뒤 여기서 **자동 백업을 먼저 하고** 돌린다(백업이 안 되면 옮기지 않고 다음에 다시).
 * 단계는 몇 번 돌려도 결과가 같게 짠다 — 옛 백업을 되돌리면 모든 단계를 다시 건다(backup.ts restore).
 */

const STEPS: Record<MigrationName, () => Promise<Record<string, number>>> = {
  // B3: 확인을 맞힌 「원래 앎」 단어를 33일 뒤로, 열렸지만 안 푼 철자·듣기 카드는 다시 잠금
  'b3-graduate': migrateGraduates,
  // F3 (12/10): 카드 없이 「배우는 중」이 된 단어에 카드, 확인을 맞혔는데 카드 없는 단어에 33일 재확인 카드
  'f3-orphans': async () => reviveOrphans(),
}

export interface MigrationLog {
  name: MigrationName
  at: number
  result: Record<string, number>
}

/** 걸려 있는 옮기기를 돌린다. 돌린 단계 수를 돌려준다 */
export async function runDataMigrations(): Promise<number> {
  const pending = (await getKV<string[]>('pendingMigrations', [])).filter((n): n is MigrationName => (MIGRATIONS as readonly string[]).includes(n))
  if (!pending.length) return 0
  if (!(await autoBackup('before-migrate'))) return 0
  const log = await getKV<MigrationLog[]>('migrationLog', [])
  for (const name of pending) {
    const result = await STEPS[name]()
    log.push({ name, at: Date.now(), result })
    await setKV('pendingMigrations', (await getKV<string[]>('pendingMigrations', [])).filter((n) => n !== name))
  }
  await setKV('migrationLog', log.slice(-20))
  return pending.length
}
