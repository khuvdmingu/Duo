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

let running: Promise<number> | null = null

/**
 * 걸려 있는 옮기기를 돌린다. 돌린 단계 수를 돌려준다.
 * 이미 도는 중이면 그 결과를 같이 기다린다 (Duet B11: 개발 모드 StrictMode 에서 두 번 동시에 돌아 직전 백업도 두 개 생겼다).
 * afterRestore: 복원 바로 뒤에 부를 때. 지금 상태는 방금 고른 백업 파일 그대로이고 복원 전 상태는 「복원 직전」에 남겼으니
 * 「업데이트 직전」 백업을 또 만들지 않는다 (Duet B1: 복원마다 직전 백업 두 개가 쌓여 진짜 원래 상태가 빨리 정리되었다)
 */
export function runDataMigrations(opts: { afterRestore?: boolean } = {}): Promise<number> {
  running ??= run(opts).finally(() => {
    running = null
  })
  return running
}

async function run(opts: { afterRestore?: boolean }): Promise<number> {
  const pending = (await getKV<string[]>('pendingMigrations', [])).filter((n): n is MigrationName => (MIGRATIONS as readonly string[]).includes(n))
  if (!pending.length) return 0
  // 실패한 단계는 켤 때마다 다시 도는데, 그때마다 직전 백업을 만들면 다섯 개 한도에서 「복원 직전」이 밀려난다.
  // 같은 단계를 다시 하는 것이면 처음 남긴 백업으로 충분하다 (12/28 Duet Q10)
  const key = pending.join()
  if (!opts.afterRestore && (await getKV<string>('migrateBackupFor', '')) !== key) {
    if (!(await autoBackup('before-migrate'))) return 0
    await setKV('migrateBackupFor', key)
  }
  const log = await getKV<MigrationLog[]>('migrationLog', [])
  for (const name of pending) {
    const result = await STEPS[name]()
    log.push({ name, at: Date.now(), result })
    await setKV('migrationLog', log.slice(-20)) // 다음 단계가 실패해도 한 것은 남긴다
    await setKV('pendingMigrations', (await getKV<string[]>('pendingMigrations', [])).filter((n) => n !== name))
  }
  await setKV('migrateBackupFor', '')
  return pending.length
}
