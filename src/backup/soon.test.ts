import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

let hide: (() => void) | null = null
const doc = { hidden: false, addEventListener: (_: string, f: () => void) => (hide = f), removeEventListener: () => (hide = null) }
vi.stubGlobal('document', doc)
const { autoBackupSoon, listAutoBackups } = await import('@/backup/backup')
const { db, getKV, setKV } = await import('@/db/db')
const { word } = await import('@/srs/testkit')

const wrote = () => getKV<number>('lastAutoBackupAt', 0)
beforeEach(async () => {
  doc.hidden = false
  await db.words.put(word({ id: 'a#n', status: 'learning' }))
  await setKV('lastAutoBackupAt', 0)
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
})
afterEach(() => vi.useRealTimers())
const settle = async () => {
  vi.useRealTimers()
  await vi.waitFor(async () => expect(await wrote()).toBeGreaterThan(0), 5000)
}

it('학습을 끝낸 백업은 끝 화면이 움직이는 동안 쓰지 않고, 조금 뒤에 한 번 쓴다', async () => {
  autoBackupSoon()
  autoBackupSoon()
  vi.advanceTimersByTime(5000)
  expect(await wrote()).toBe(0)
  vi.advanceTimersByTime(4000)
  expect(hide).toBeNull()
  await settle()
  expect((await listAutoBackups()).length).toBe(1)
})

it('기다리는 동안 앱을 내리면 바로 쓴다', async () => {
  autoBackupSoon()
  hide!() // 아직 앞에 있으면 아무것도 하지 않는다
  expect(hide).not.toBeNull()
  doc.hidden = true
  hide!()
  expect(hide).toBeNull()
  await settle()
})
