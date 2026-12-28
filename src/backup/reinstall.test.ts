import 'fake-indexeddb/auto'
import { beforeEach, expect, it, vi } from 'vitest'

/** 안드로이드 11 이상의 「문서」: 지우기 전의 앱이 만든 파일(old)은 목록에 안 나오고, 쓰기와 지우기, 이름 바꾸기가 거절된다 */
const { files, old, full } = vi.hoisted(() => ({ files: new Map<string, string>(), old: new Set<string>(), full: { on: false } }))
const base = (p: string) => p.split('/').pop()!
const guard = (p: string) => {
  if (full.on || old.has(base(p))) throw new Error('EACCES')
}
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true }, registerPlugin: () => ({}) }))
vi.mock('@capacitor/share', () => ({ Share: {} }))
vi.mock('@capacitor/filesystem', () => ({
  Directory: {},
  Encoding: {},
  Filesystem: {
    writeFile: async ({ path, data }: { path: string; data: string }) => (guard(path), files.set(base(path), data)),
    deleteFile: async ({ path }: { path: string }) => {
      guard(path)
      if (!files.delete(base(path))) throw new Error('ENOENT')
    },
    rename: async ({ from, to }: { from: string; to: string }) => {
      guard(to)
      files.set(base(to), files.get(base(from))!)
      files.delete(base(from))
    },
    readdir: async () => ({ files: [...files.keys()].map((name) => ({ name, mtime: 1 })) }),
  },
}))
const { autoBackup, stamp } = await import('@/backup/backup')
const { db } = await import('@/db/db')
const { word } = await import('@/srs/testkit')

const today = () => `duo-auto-${stamp()}.json`
beforeEach(async () => {
  files.clear()
  old.clear()
  full.on = false
  await db.words.put(word({ id: 'a#n', status: 'learning' }))
})

it('보통은 오늘 이름 하나에 덮어쓴다', async () => {
  expect(await autoBackup('session')).toBe(true)
  expect(await autoBackup('session')).toBe(true)
  expect([...files.keys()]).toEqual([today()])
})

it('같은 날 다시 설치해 오늘 이름이 막혀 있으면 시각을 붙인 이름으로 쓰고, 그날은 그 이름을 이어 쓴다', async () => {
  old.add(today())
  expect(await autoBackup('session')).toBe(true)
  const [name] = [...files.keys()]
  expect(name).toMatch(new RegExp(`^duo-auto-${stamp()}-\\d{6}\\.json$`))
  expect(await autoBackup('manual')).toBe(true)
  expect([...files.keys()]).toEqual([name])
})

it('저장 공간이 없으면 전처럼 실패를 알린다', async () => {
  full.on = true
  expect(await autoBackup('manual')).toBe(false)
  expect(files.size).toBe(0)
})

it('학습 끝 백업과 하루 백업이 겹쳐도 차례로 돌고, 오늘 것을 방금 썼으면 또 쓰지 않는다 (12/28)', async () => {
  const { autoBackupIfDue } = await import('@/backup/backup')
  const { setKV } = await import('@/db/db')
  await setKV('lastAutoBackupAt', 0)
  let busy = 0
  let most = 0
  let writes = 0
  const { Filesystem } = await import('@capacitor/filesystem')
  const write = Filesystem.writeFile
  ;(Filesystem as { writeFile: unknown }).writeFile = async (o: never) => {
    most = Math.max(most, ++busy)
    writes++
    await new Promise((r) => setTimeout(r, 5))
    busy--
    return write(o)
  }
  try {
    await Promise.all([autoBackup('session'), autoBackupIfDue(), autoBackupIfDue()])
  } finally {
    ;(Filesystem as { writeFile: unknown }).writeFile = write
  }
  expect(most).toBe(1)
  expect(writes).toBe(1)
  expect([...files.keys()]).toEqual([today()])
})
