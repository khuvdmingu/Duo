import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import Dexie from 'dexie'
import { allLogs, db, dropLogs, getKV, logsMark, MIGRATIONS, setKV, type KV } from '@/db/db'
import type { CardRow, FilterBatch, LogRow, Word } from '@/data/types'
import { schedulerPromise } from '@/srs/scheduler'
import { appWordMap, brokenWord, hydrateWords, slimWords, type SlimWord } from '@/data/load'

/*
 * 학습 기록 백업 (세 겹)
 * 1. 자동 백업: 학습을 끝낼 때마다(+ 하루 한 번 앱을 열 때)
 *    - 앱: 폰의 문서/Duo/auto 폴더에 날짜별 파일, 최근 14일치. 앱을 지워도 남는다.
 *    - 웹: 브라우저 안 별도 저장소에 최근 3개 (브라우저 데이터를 지우면 함께 사라짐)
 * 2. 내보내기: 앱은 공유 창(구글 드라이브·카톡 등), 웹은 파일 내려받기
 * 3. 복원: 복원 직전 상태를 먼저 자동 저장하고, 내용(날짜·단어·기록 수)을 확인받은 뒤 바꾼다
 */

export const APP_ID = 'duo-vocab'
/**
 * 3 (12/9 D4): 단어는 줄여서 담는다(slim) — 내 진도 칸과 앱 단어 파일과 다른 내용 칸만. 되돌릴 때 앱 파일로 다시 채운다.
 * 2 이하(단어 내용 통째로)도 그대로 읽는다.
 */
export const BACKUP_VERSION = 3
const KEEP_NATIVE = 14
const KEEP_WEB = 3
/** 폰: 옮기기·복원·지우기 직전 백업은 최근 몇 개만 (답 기록 전체가 들어 있어 쌓이면 크다, 12/10 K5) */
const KEEP_BEFORE_NATIVE = 5
const AUTO_DIR = 'Duo/auto'
const EXPORT_DIR = 'Duo'

export interface BackupFile {
  app: typeof APP_ID
  version: number
  at: string
  counts: { words: number; cards: number; logs: number }
  /** slim 이면 줄인 단어 (data/load.ts slimWords), 아니면 통째로 */
  words: SlimWord[]
  slim?: boolean
  cards: CardRow[]
  logs: LogRow[]
  kv: KV[]
  /** 빠른 거르기 기록 (12/8 부터, 예전 백업엔 없음) */
  batches?: FilterBatch[]
}

export interface BackupSummary {
  at: string
  words: number
  learned: number
  logs: number
}

const native = () => Capacitor.isNativePlatform()

export function stamp(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function stampTime(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0')
  // 초까지 (Duet B1): 분 단위면 1분 안에 두 번 복원할 때 첫 「복원 직전」 백업을 두 번째가 덮어써 원래 상태를 잃었다
  return `${stamp(d)}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

export async function snapshot(): Promise<BackupFile> {
  // 앱 단어 파일은 트랜잭션 밖에서 먼저 읽는다 (안에서 다른 걸 기다리면 트랜잭션이 끝나 버린다)
  const app = await appWordMap()
  // 답 기록은 다른 화면과 같이 쓰는 것을 쓴다 (12/28). 그 사이에 답이 붙거나 지워졌으면 거래 안에서 다시 읽어 카드와 어긋나지 않게
  const read = await allLogs()
  const mark = `${read.at(-1)?.id ?? 0}/${read.length}`
  const b = await db.transaction('r', db.words, db.cards, db.logs, db.kv, db.batches, async () => {
    const same = (await logsMark()) === mark
    const [words, cards, logs, kv, batches] = await Promise.all([db.words.toArray(), db.cards.toArray(), same ? read : db.logs.toArray(), db.kv.toArray(), db.batches.toArray()])
    return { words, cards, logs, kv, batches }
  })
  return {
    app: APP_ID,
    version: BACKUP_VERSION,
    at: new Date().toISOString(),
    counts: { words: b.words.length, cards: b.cards.length, logs: b.logs.length },
    words: slimWords(b.words, app, new Set(b.cards.filter((c) => c.skill === 'sense').map((c) => c.wordId))),
    slim: true,
    cards: b.cards,
    logs: b.logs,
    kv: b.kv,
    batches: b.batches,
  }
}

/** 파일 내용을 확인한다. 이 앱의 백업이 아니거나 깨졌으면 한국어 오류를 던진다 */
export function validate(raw: unknown): BackupFile {
  const x = raw as Partial<BackupFile>
  if (!x || typeof x !== 'object') throw new Error('백업 파일을 읽을 수 없어요.')
  if (x.app && x.app !== APP_ID) throw new Error('「발목 잡히지마!」 앱의 백업 파일이 아니에요.')
  for (const k of ['words', 'cards', 'logs', 'kv'] as const) {
    if (!Array.isArray(x[k])) throw new Error(`백업 파일에 ${k} 항목이 없어요. 파일이 깨졌을 수 있어요.`)
  }
  // 일부만 옮겨진 파일로 지금 기록을 바꾸지 않게 (12/28 Duet Z3): 파일이 스스로 적은 수와 견주고, 카드 모양을 본다
  if (!x.words!.length) throw new Error('백업 파일에 단어가 하나도 없어요. 다른 파일을 골라 주세요.')
  const c = x.counts
  if (c && (['words', 'cards', 'logs'] as const).some((k) => typeof c[k] === 'number' && c[k] > x[k]!.length)) throw new Error('백업 파일의 일부가 빠져 있어요. 다른 날짜의 백업을 골라 주세요.')
  // 몇 장만 깨졌으면 받는다: 그 카드만 새 카드로 바꾼다 (reviveCards). 한 장 때문에 백업 전체를 못 쓰면 폰을 잃었을 때 다 잃는다 (12/28)
  const broken = x.cards!.filter(brokenCard).length
  if (x.cards!.some((k) => !k || typeof k.id !== 'string' || typeof k.wordId !== 'string') || broken * 2 > x.cards!.length) throw new Error('백업 파일의 카드 기록이 깨져 있어요. 다른 날짜의 백업을 골라 주세요.')
  if ((x.version ?? 1) > BACKUP_VERSION) throw new Error('더 새 버전의 앱에서 만든 백업이에요. 앱을 먼저 업데이트해 주세요.')
  return {
    app: APP_ID,
    version: x.version ?? 1,
    at: x.at ?? '',
    counts: { words: x.words!.length, cards: x.cards!.length, logs: x.logs!.length },
    words: x.words!,
    cards: x.cards!,
    logs: x.logs!,
    // 값이 빈 칸은 없는 칸과 같다: 그대로 넣으면 기본값 대신 빈 값이 읽혀 출석을 적다가 멈췄다 (12/28)
    kv: x.kv!.filter((r) => !r || typeof r !== 'object' || (r.value !== null && r.value !== undefined)),
    ...(x.slim ? { slim: true } : {}),
    // 12/9: 빠른 거르기 기록도 넘긴다 (전엔 여기서 빠져 파일로 복원하면 사라졌다 — 백업 왕복 시험에서 찾음)
    ...(Array.isArray(x.batches) ? { batches: x.batches } : {}),
  }
}

export function summarize(b: BackupFile): BackupSummary {
  return {
    at: b.at,
    words: b.words.length,
    learned: b.words.filter((w) => w.status !== 'new').length,
    logs: b.logs.length,
  }
}

/** 기억 상태를 읽을 수 없는 카드 (NaN 은 파일에 null 로 적힌다) */
const brokenCard = (c: CardRow | null) => !c?.fsrs || !Number.isFinite(c.fsrs.stability) || !Number.isFinite(c.fsrs.difficulty)

async function reviveCards(cards: CardRow[]): Promise<CardRow[]> {
  const sched = await schedulerPromise
  return cards.map((c) => {
    if (brokenCard(c)) {
      const fresh = sched.newCard({ now: new Date(), cardId: c.id })
      return { ...c, due: c.unlocked === 1 ? fresh.dueAt.getTime() : Number.isFinite(c.due) ? c.due : fresh.dueAt.getTime(), fsrs: fresh } as CardRow
    }
    const f = c.fsrs as unknown as { dueAt: string | Date; lastReviewAt: string | Date | null }
    const ok = (d: Date) => Number.isFinite(d.getTime())
    // 날짜가 깨진 카드는 오늘 복습으로: 그대로 넣으면 다시는 복습에 나오지 않는다 (12/28 Duet Z3)
    const at = new Date(f.dueAt)
    const due = Number.isFinite(c.due) ? c.due : ok(at) ? at.getTime() : Date.now()
    const last = f.lastReviewAt ? new Date(f.lastReviewAt) : null
    return {
      ...c,
      due,
      fsrs: { ...c.fsrs, dueAt: ok(at) ? at : new Date(due), lastReviewAt: last && ok(last) ? last : null },
    } as CardRow
  })
}

/**
 * 복원해도 이 폰의 지금 값을 그대로 두는 kv 칸 (12/25). 공부 기록이 아니라 이 폰의 파일, 권한, 백업 상태를 적은 칸이라,
 * 백업의 값으로 바꾸면 폰의 실제 모습과 어긋난다. 지금 값이 없으면 백업의 값도 넣지 않는다 (다른 폰의 값일 수 있다).
 * - myMusic, myMemes, radioFiles: 이 폰에 넣어 둔 파일의 목록. 백업한 뒤에 넣은 곡과 짤이 목록에서 사라져 파일만 남았다
 * - lastAutoBackupAt, lastAutoBackupError: 이 폰에서 자동 백업이 된 때와 실패한 까닭
 * - notifyDenied: 이 폰에서 알림 권한을 거절했나
 * - listenReadyKey: 이 폰의 재생 서비스에 넘겨 둔 듣기 판
 */
export const DEVICE_KEYS: readonly string[] = ['myMusic', 'myMemes', 'radioFiles', 'lastAutoBackupAt', 'lastAutoBackupError', 'notifyDenied', 'listenReadyKey']

/** 복원: 지금 상태를 먼저 따로 저장해 두고 전부 바꾼다 (이 폰에만 맞는 칸은 남긴다, DEVICE_KEYS) */
export async function restore(b: BackupFile): Promise<{ dropped: number; /** 기억 상태가 깨져 있어 새 카드로 바꾼 수 */ fixed: number }> {
  // 지금 상태를 못 남겼으면 지우지 않고 멈춘다 (12/10 K4: 예전엔 실패해도 그대로 전부 지웠다)
  if (!(await autoBackup('before-restore'))) throw new Error('지금 기록을 먼저 백업하지 못해서 복원을 멈췄어요. 저장 공간을 확인하고 다시 해 주세요.')
  // 줄인 단어(판 3)는 앱 단어 파일로 다시 채운다. 통째로 든 예전 백업은 그대로 넣는다 (다음 실행의 ensureOxford 가 예전처럼 새 내용으로 고침)
  const all = b.slim ? hydrateWords(b.words, await appWordMap()) : (b.words as Word[])
  dropLogs()
  // 앱 단어 파일에 없어 내용을 못 채운 단어는 단어·카드를 빼고 넣는다. 공부 기록(logs)은 남긴다 (12/9)
  const gone = new Set(all.filter(brokenWord).map((w) => w.id))
  const words = gone.size ? all.filter((w) => !gone.has(w.id)) : all
  const cards = gone.size ? b.cards.filter((c) => !gone.has(c.wordId)) : b.cards
  const revived = await reviveCards(cards)
  await db.transaction('rw', db.words, db.cards, db.logs, db.kv, db.batches, async () => {
    const mine = await db.kv.where('key').anyOf([...DEVICE_KEYS]).toArray()
    await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear(), db.batches.clear()])
    await db.words.bulkAdd(words)
    await db.cards.bulkAdd(revived)
    await db.logs.bulkAdd(b.logs)
    await db.kv.bulkAdd([...b.kv.filter((r) => !DEVICE_KEYS.includes(r.key)), ...mine])
    if (b.batches?.length) await db.batches.bulkAdd(b.batches)
    // 옛 백업(지금 규칙 전)을 되돌려도 지금 규칙으로 다시 옮기게 옮기기 단계를 모두 걸어 둔다.
    // 부른 쪽이 runDataMigrations 를 돌린다 (src/db/migrate.ts, 단계는 몇 번 돌려도 같다)
    // 같은 트랜잭션 안에서 (Duet B6): 밖에서 하면 그 사이 앱이 꺼질 때 옛 백업이 옮겨지지 않은 채 남는다
    await db.kv.put({ key: 'lastRestoreAt', value: Date.now() })
    await db.kv.put({ key: 'pendingMigrations', value: [...MIGRATIONS] })
  })
  dropLogs()
  return { dropped: gone.size, fixed: cards.filter(brokenCard).length }
}

/* ---------------- 자동 백업 ---------------- */

// 웹: 학습 DB 와 따로 둔 저장소 (학습 DB 가 꼬여도 남도록)
class WebBackupDB extends Dexie {
  snaps!: Dexie.Table<{ id: string; at: number; data: string }, string>
  constructor() {
    super('duo-vocab-backups')
    this.version(1).stores({ snaps: 'id, at' })
  }
}
let webDb: WebBackupDB | null = null
const wdb = () => (webDb ??= new WebBackupDB())

export type AutoReason = 'daily' | 'session' | 'manual' | 'before-restore' | 'before-reset' | 'before-migrate'

/**
 * 자동 백업. 저장했거나 저장할 기록이 없으면 true, 실패하면 false (폰 기록 옮기기는 false 면 멈춘다).
 * 학습 기록이 없어도 「지금 저장」(manual)과 복원, 되돌리기 직전에는 쓴다 (12/25: 안 쓰고 저장했다고 했고, 직접 넣은 단어도 못 남겼다)
 */
export function autoBackup(reason: AutoReason = 'session'): Promise<boolean> {
  return inTurn(() => writeBackup(reason))
}

/*
 * 백업은 한 번에 하나씩 (12/28): 학습 끝 백업과 하루 백업이 겹치면 같은 임시 파일에 두 번 쓰고,
 * 뒤의 것은 이름 바꾸기가 실패해 오늘 파일에 바로 썼다(쓰는 도중 앱이 꺼지면 그날 백업이 잘린다)
 */
let turn: Promise<unknown> = Promise.resolve()
function inTurn<T>(f: () => Promise<T>): Promise<T> {
  const p = turn.then(f, f)
  turn = p.catch(() => {})
  return p
}

async function writeBackup(reason: AutoReason): Promise<boolean> {
  let fresh = false // 아직 학습 기록이 없나
  try {
    const b = await snapshot()
    fresh = !b.logs.length && !b.words.some((w) => w.status === 'learning' || w.status === 'known')
    if (fresh && (reason === 'daily' || reason === 'session' || reason === 'before-migrate')) return true // 아직 학습 기록이 없으면 건너뜀
    const data = JSON.stringify(b)
    const name = reason.startsWith('before-') ? `duo-${reason}-${stampTime()}.json` : `duo-auto-${stamp()}.json`
    if (native()) {
      if (name.startsWith('duo-auto-')) await writeToday(name, data)
      else await writeWhole(`${AUTO_DIR}/${name}`, data)
      for (const old of backupsToPrune((await listAutoBackups()).map((x) => x.name))) {
        await Filesystem.deleteFile({ path: `${AUTO_DIR}/${old}`, directory: Directory.Documents }).catch(() => {})
      }
    } else {
      await wdb().snaps.put({ id: name, at: Date.now(), data })
      // 폰과 같은 규칙으로 (12/27: 웹은 그날 첫 「복원 직전」도 지워서, 하루에 네 번 되돌리면 원래 상태가 없어졌다)
      await wdb().snaps.bulkDelete(backupsToPrune((await wdb().snaps.toCollection().primaryKeys()) as string[], KEEP_WEB, KEEP_WEB))
    }
    await setKV('lastAutoBackupAt', Date.now())
    // Z2: 성공하면 지난 실패 표시를 지운다 (설정 「백업」 칸이 읽는다)
    await db.kv.delete('lastAutoBackupError').catch(() => {})
    return true
  } catch (e) {
    console.warn('자동 백업 실패', e)
    // DB 자체가 닫혔거나 꽉 찼으면 이 기록도 실패할 수 있다. 그래도 false 를 돌려주도록 삼킨다
    await setKV('lastAutoBackupError', { at: Date.now(), text: String(e) }).catch(() => {})
    // 새 폰처럼 학습 기록이 없으면 직전 백업을 못 써도 복원과 되돌리기를 막지 않는다 (예전과 같음)
    return fresh && reason !== 'manual'
  }
}

/**
 * 폰: 오늘 자동 백업을 쓴다 (12/28). 안드로이드 11 부터 앱은 「문서」에서 지금 설치된 자신이 만든 파일만 보고 고칠 수 있다.
 * 앱을 지웠다가 같은 날 다시 설치하면 오늘 이름의 파일이 이미 있는데 보이지도, 덮어써지지도 않는다.
 * 그때는 시각을 붙인 이름으로 쓰고, 그날은 그 이름을 이어 쓴다 (목록에는 내가 만든 것만 나온다)
 */
async function writeToday(name: string, data: string): Promise<void> {
  const day = name.replace(/\.json$/, '')
  const mine = (await listAutoBackups()).map((x) => x.name)
  const used = mine.includes(name) ? name : (mine.filter((n) => n.startsWith(`${day}-`)).sort().at(-1) ?? name)
  try {
    await writeWhole(`${AUTO_DIR}/${used}`, data)
  } catch (e) {
    if (mine.includes(used)) throw e
    await writeWhole(`${AUTO_DIR}/duo-auto-${stampTime()}.json`, data)
  }
}

/**
 * 폰: 다 쓴 뒤에 바꿔 넣는다 (Duet B5). 오늘 자동 백업은 학습을 끝낼 때마다 같은 이름에 덮어쓰는데, 쓰는 도중 앱이 꺼지면
 * 그날 하나뿐인 백업이 잘렸다. 임시 파일(.tmp, 목록에는 .json 만 나온다)에 다 쓴 뒤 이름을 바꾸고,
 * 이름 바꾸기가 안 되는 기기면 예전처럼 바로 쓴다 (백업이 아예 안 되는 것보다 낫다)
 */
async function writeWhole(path: string, data: string): Promise<void> {
  const tmp = `${path}.tmp`
  const dir = Directory.Documents
  await Filesystem.writeFile({ path: tmp, data, directory: dir, encoding: Encoding.UTF8, recursive: true })
  try {
    await Filesystem.deleteFile({ path, directory: dir }).catch(() => {})
    await Filesystem.rename({ from: tmp, to: path, directory: dir })
  } catch {
    try {
      await Filesystem.writeFile({ path, data, directory: dir, encoding: Encoding.UTF8, recursive: true })
    } finally {
      await Filesystem.deleteFile({ path: tmp, directory: dir }).catch(() => {})
    }
  }
}

/**
 * 폰에서 지울 자동 백업 이름: 날마다 백업(duo-auto-)은 최근 14개, 직전 백업(duo-before-*)은 종류와 상관없이 최근 5개만 남긴다.
 * 직전 백업은 이름이 duo-before-<종류>-<날짜-시각> 이라 이름 순서가 시간 순서가 아니어서 날짜-시각으로 줄 세운다.
 */
export function backupsToPrune(names: string[], keepAuto = KEEP_NATIVE, keepBefore = KEEP_BEFORE_NATIVE): string[] {
  const autos = names.filter((n) => n.startsWith('duo-auto-')).sort((a, b) => b.localeCompare(a))
  const when = (n: string) => n.replace(/^duo-before-[a-z]+-/, '')
  const befores = names.filter((n) => n.startsWith('duo-before-')).sort((a, b) => when(b).localeCompare(when(a)))
  // 가장 최근에 복원한 날의 첫 「복원 직전」은 남긴다 (Duet B1): 그날 여러 번 되돌리면 진짜 원래 상태가 5개 한도에서 밀려 지워졌다
  const restores = befores.filter((n) => n.startsWith('duo-before-restore-'))
  const day = restores[0] ? when(restores[0]).slice(0, 10) : ''
  const firstOfDay = restores.filter((n) => when(n).startsWith(day)).at(-1)
  return [...autos.slice(keepAuto), ...befores.slice(keepBefore).filter((n) => n !== firstOfDay)]
}

/*
 * 학습을 끝낸 뒤의 백업 (12/28): 기록이 많으면 파일을 만드는 동안 화면이 잠깐 멈춰서, 끝 화면이 움직이는 때를 피해 조금 뒤에 한다.
 * 그 전에 앱을 내리면 바로 한다. 기다리는 동안 또 끝내면 한 번만 쓴다
 */
const SOON_MS = 8000
let soon: ReturnType<typeof setTimeout> | null = null
function runSoon(): void {
  if (soon === null) return
  clearTimeout(soon)
  soon = null
  document.removeEventListener('visibilitychange', onHide)
  void autoBackup('session')
}
function onHide(): void {
  if (document.hidden) runSoon()
}
export function autoBackupSoon(): void {
  if (document.hidden) return void autoBackup('session')
  if (soon !== null) return
  soon = setTimeout(runSoon, SOON_MS)
  document.addEventListener('visibilitychange', onHide)
}

/** 하루에 한 번: 앱을 열었을 때 오늘 자동 백업이 없으면 만든다 */
export async function autoBackupIfDue(): Promise<void> {
  // 학습 끝 백업이 잡혀 있으면 그것이 오늘 몫이다 (곧 돈다. 앱을 내리면 바로 돈다)
  if (soon !== null) return
  // 앞선 백업이 끝난 뒤에 날짜를 본다: 방금 쓴 것이 있으면 또 쓰지 않는다
  await inTurn(async () => {
    const last = await getKV<number>('lastAutoBackupAt', 0)
    if (stamp(new Date(last)) !== stamp()) await writeBackup('daily')
  })
}

export interface AutoBackupEntry {
  name: string
  at: number
}

/** 백업 이름에서 날짜-시각 부분: duo-auto-2026-12-19 → 2026-12-19, duo-before-restore-2026-12-19-153012 → 2026-12-19-153012 */
export function backupWhen(name: string): string {
  return name.replace(/\.json$/, '').replace(/^duo-(auto|before-[a-z]+)-/, '')
}

/** 최신순 */
export async function listAutoBackups(): Promise<AutoBackupEntry[]> {
  if (native()) {
    try {
      const r = await Filesystem.readdir({ path: AUTO_DIR, directory: Directory.Documents })
      return r.files
        .filter((f) => f.name.endsWith('.json'))
        .map((f) => ({ name: f.name, at: Number(f.mtime) || 0 }))
        // 최신순 (Duet B2): 이름순이면 duo-before-* 가 날짜와 상관없이 모두 duo-auto-* 위에 왔다. 날짜 → 고친 시각 → 시각 순
        .sort((a, b) => backupWhen(b.name).slice(0, 10).localeCompare(backupWhen(a.name).slice(0, 10)) || b.at - a.at || backupWhen(b.name).localeCompare(backupWhen(a.name)))
    } catch {
      return []
    }
  }
  return (await wdb().snaps.orderBy('at').reverse().toArray()).map((s) => ({ name: s.id, at: s.at }))
}

export async function readAutoBackup(name: string): Promise<BackupFile> {
  if (native()) {
    const r = await Filesystem.readFile({ path: `${AUTO_DIR}/${name}`, directory: Directory.Documents, encoding: Encoding.UTF8 })
    let parsed: unknown
    try {
      parsed = JSON.parse(String(r.data))
    } catch {
      // 쓰는 도중 앱이 꺼져 잘린 파일 (Duet B5): 영어 SyntaxError 대신 알아들을 말로
      throw new Error('이 백업 파일이 깨져 있어요. 다른 날짜의 백업을 골라 주세요.')
    }
    return validate(parsed)
  }
  const s = await wdb().snaps.get(name)
  if (!s) throw new Error('백업을 찾을 수 없어요.')
  let parsed: unknown
  try {
    parsed = JSON.parse(s.data)
  } catch {
    throw new Error('이 백업 파일이 깨져 있어요. 다른 날짜의 백업을 골라 주세요.')
  }
  return validate(parsed)
}

/* ---------------- 내보내기 ---------------- */

export async function exportBackup(): Promise<string> {
  const b = await snapshot()
  const data = JSON.stringify(b)
  const name = `duo-backup-${stampTime()}.json`
  if (native()) {
    const w = await Filesystem.writeFile({ path: `${EXPORT_DIR}/${name}`, data, directory: Directory.Documents, encoding: Encoding.UTF8, recursive: true })
    await setKV('lastExportAt', Date.now())
    try {
      await Share.share({ title: '발목 잡히지마! 백업', text: `학습 기록 백업 (${stamp()})`, files: [w.uri], dialogTitle: '백업 파일 보내기' })
    } catch {
      // 공유 창을 닫아도 파일은 문서/Duo 에 남아 있다
    }
    return `문서/Duo/${name}`
  }
  const blob = new Blob([data], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 5_000)
  await setKV('lastExportAt', Date.now())
  return name
}

export async function readBackupFile(f: File): Promise<BackupFile> {
  let raw: unknown
  try {
    raw = JSON.parse(await f.text())
  } catch {
    throw new Error('JSON 파일이 아니에요. Duo 백업 파일(.json)을 골라 주세요.')
  }
  return validate(raw)
}

/** 웹: 저장 공간이 부족해도 브라우저가 기록을 지우지 않도록 요청 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (native() || !navigator.storage?.persist) return true
  try {
    return (await navigator.storage.persisted()) || (await navigator.storage.persist())
  } catch {
    return false
  }
}

export const backupLocation = () =>
  native() ? `폰의 문서/Duo/auto 폴더에 저장해요. 최근 ${KEEP_NATIVE}일치를 두고, 앱을 지워도 남아요.` : `이 브라우저 안에 저장해요. 최근 ${KEEP_WEB}개를 두고, 브라우저 데이터를 지우면 함께 사라져요.`
