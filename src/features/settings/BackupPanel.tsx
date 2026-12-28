import { Capacitor } from '@capacitor/core'
import { useEffect, useRef, useState } from 'react'
import { SceneArt } from '@/components/SceneArt'
import { DatabaseBackup, FileUp, History, Share2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { lines } from '@/components/Lines'
import { ask } from '@/lib/ask'
import { getKV } from '@/db/db'
import { runDataMigrations } from '@/db/migrate'
import {
  autoBackup,
  backupLocation,
  exportBackup,
  listAutoBackups,
  readAutoBackup,
  readBackupFile,
  restore,
  summarize,
  type AutoBackupEntry,
  type BackupFile,
} from '@/backup/backup'
import { cn } from '@/lib/utils'

const fmt = (ms: number) =>
  ms ? new Date(ms).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '없음'

/** 자동 백업 파일 이름을 읽기 쉽게: 되돌리기 직전 2026-12-23 09:10 */
const autoName = (n: string) =>
  n.replace('.json', '').replace('duo-auto-', '').replace('duo-before-restore-', '복원 직전 ').replace('duo-before-reset-', '되돌리기 직전 ').replace('duo-before-migrate-', '업데이트 직전 ').replace(/-(\d{2})(\d{2})(\d{2})?$/, ' $1:$2')

export function BackupPanel({ onRestored }: { onRestored: () => void | Promise<void> }) {
  const [lastAuto, setLastAuto] = useState(0)
  const [autoError, setAutoError] = useState<{ at: number; text: string } | null>(null)
  const [lastExport, setLastExport] = useState(0)
  const [autos, setAutos] = useState<AutoBackupEntry[]>([])
  const [showAutos, setShowAutos] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; wait?: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  // 복원한 뒤 새로 불러오기를 기다리는 중. 그 사이 이 화면을 떠나면 기다리지 않고 바로 불러온다
  const reloading = useRef(false)
  useEffect(
    () => () => {
      if (reloading.current) window.location.reload()
    },
    [],
  )

  const refresh = async () => {
    setLastAuto(await getKV<number>('lastAutoBackupAt', 0))
    // Z2: 자동 백업이 마지막에 실패했으면 그 내용을 보여 준다 (예전 판은 글자만 남겼다)
    const err = await getKV<{ at: number; text: string } | string | null>('lastAutoBackupError', null)
    setAutoError(typeof err === 'string' ? { at: 0, text: err } : err && typeof err.text === 'string' ? err : null)
    setLastExport(await getKV<number>('lastExportAt', 0))
    setAutos(await listAutoBackups())
  }
  useEffect(() => {
    void refresh()
  }, [])

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setMsg(null)
    try {
      await fn()
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(false)
      void refresh()
    }
  }

  /** 복원 전에 무엇으로 바뀌는지 보여 주고 확인받는다 */
  async function confirmRestore(b: BackupFile, label: string) {
    const s = summarize(b)
    const when = s.at ? new Date(s.at).toLocaleString('ko-KR', { dateStyle: 'long', timeStyle: 'short' }) : '날짜 모름'
    const ok = await ask({
      title: '지금 기록을 이 백업으로 바꿀까요?',
      facts: [
        ['백업', label],
        ['만든 때', when],
        ['배운 단어', `${s.learned}개 / 전체 ${s.words}개`],
        ['학습 기록', `${s.logs}건`],
      ],
      text: '바꾸기 전에 지금 상태를 자동 백업에 따로 남겨 둬요.',
      yes: '이 백업으로 바꾸기',
      danger: true,
    })
    if (!ok) return
    // 기록이 많으면 몇 초 걸린다(1년치면 PC 에서도 5초쯤). 단추만 흐려져 멈춘 것처럼 보이지 않게 (12/28)
    setMsg({ ok: true, wait: true, text: '되돌리는 중이에요. 끝날 때까지 이 화면에 있어 주세요.' })
    const { dropped, fixed } = await restore(b)
    // 옛 백업이면 지금 규칙으로 다시 옮긴다 (예: 확인을 맞힌 원래 아는 단어는 33일 뒤로, 12/9)
    await runDataMigrations({ afterRestore: true })
    // 되돌린 설정과 알림을 다 적용한 뒤에 새로 불러온다
    await onRestored()
    const notes = [
      ...(dropped ? [`지금 앱에 없는 단어 ${dropped}개는 빼고 되돌렸어요 (공부 기록은 남겨 뒀어요).`] : []),
      ...(fixed ? [`깨진 카드 ${fixed}장은 처음부터 다시 외우는 카드로 바꿨어요.`] : []),
    ]
    setMsg({ ok: true, text: ['백업으로 복원했어요.', ...notes, `${notes.length ? '잠시 뒤 ' : ''}화면을 새로 불러올게요.`].join(' ') })
    // 옛 백업에 없는 앱의 새 단어는 앱을 켤 때 채운다 (data/load.ts ensureOxford). 안 불러오면 다시 켤 때까지 빠져 있었다 (12/25)
    // 뺀 단어가 있으면 그 말을 읽을 시간을 준다
    reloading.current = true
    await new Promise((r) => setTimeout(r, notes.length ? 6000 : 900))
    window.location.reload()
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-md border bg-card p-3 text-sm leading-relaxed">
        <p>
          <b>자동 백업</b> {fmt(lastAuto)}
        </p>
        <p className="text-muted-foreground">학습을 끝낼 때마다 {backupLocation()}</p>
        {autoError && (
          <p className="text-danger">
            마지막 자동 백업이 실패했어요{autoError.at ? ` (${fmt(autoError.at)})` : ''}: {autoError.text.slice(0, 120)}
          </p>
        )}
        <p className="mt-2">
          <b>마지막 내보내기</b> {fmt(lastExport)}
        </p>
        <p className="text-muted-foreground">폰을 잃어버려도 기록이 남도록 2주에 한 번은 구글 드라이브 등으로 내보내 두세요.</p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" disabled={busy} onClick={() => run(async () => setMsg({ ok: true, text: `내보냈어요: ${await exportBackup()}` }))}>
          <Share2 /> 내보내기
        </Button>
        <Button variant="outline" disabled={busy} onClick={() => run(async () => {
          // Z2: autoBackup 은 실패해도 던지지 않고 false 를 돌려준다
          if (!(await autoBackup('manual'))) throw new Error(Capacitor.isNativePlatform() ? '저장하지 못했어요. 폰 저장 공간과 「문서」 폴더 권한을 확인해 주세요.' : '저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.')
          setMsg({ ok: true, text: '지금 상태를 자동 백업에 저장했어요.' })
        })}>
          <DatabaseBackup /> 지금 저장
        </Button>
        <Button variant="outline" disabled={busy} onClick={() => file.current?.click()}>
          <FileUp /> 파일에서 복원
        </Button>
        <Button variant="outline" disabled={busy} onClick={() => setShowAutos((v) => !v)}>
          <History /> 자동 백업 복원
        </Button>
      </div>

      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void run(async () => confirmRestore(await readBackupFile(f), f.name))
        }}
      />

      {showAutos && (
        <div className="flex flex-col gap-1 rounded-md border bg-card p-2">
          {autos.length === 0 && <p className="p-2 text-sm text-muted-foreground">{Capacitor.isNativePlatform() ? '여기에 보이는 자동 백업이 없어요.' : '아직 자동 백업이 없어요.'}</p>}
          {autos.map((a) => (
            <button
              key={a.name}
              disabled={busy}
              className="rounded-md px-2 py-2 text-left text-sm hover:bg-muted"
              onClick={() => run(async () => confirmRestore(await readAutoBackup(a.name), autoName(a.name)))}
            >
              {autoName(a.name)}
            </button>
          ))}
          {/* 안드로이드 11 부터 지우기 전의 앱이 만든 파일은 목록에 안 나온다. 파일은 남아 있으니 직접 고르게 (12/28: 기록을 다 잃은 줄 안다) */}
          {Capacitor.isNativePlatform() && (
            <div className="flex flex-col items-start gap-2 p-2">
              <p className="text-meta text-muted-foreground">{lines('앱을 다시 설치했다면 전에 저장한 백업은 이 목록에 나오지 않아요. 파일은 폰에 남아 있으니 「문서」의 Duo, auto 폴더에서 직접 고르세요.')}</p>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => file.current?.click()}>
                <FileUp /> 파일에서 고르기
              </Button>
            </div>
          )}
        </div>
      )}

      {/* 12/12: 백업·내보내기가 잘 됐을 때 금고를 안은 클로드 */}
      {msg?.ok && !msg.wait && <SceneArt name="backup" className="max-w-40 self-center" />}
      {msg && <p role="status" className={cn('text-sm', msg.wait ? 'text-muted-foreground' : msg.ok ? 'text-success' : 'text-danger')}>{lines(msg.text)}</p>}
    </div>
  )
}
