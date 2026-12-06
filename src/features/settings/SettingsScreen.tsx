import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { TopBar } from '@/components/TopBar'
import { db, setKV } from '@/db/db'
import { LEVELS, type Level, type Settings } from '@/data/types'
import { cn } from '@/lib/utils'
import { getSettings } from '@/srs/session'
import { cancelDailyReminder, remindersSupported, scheduleDailyReminder } from '@/native/reminder'

export function SettingsScreen({ onExit }: { onExit: () => void }) {
  const [s, setS] = useState<Settings | null>(null)
  const [msg, setMsg] = useState('')
  const file = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void getSettings().then(setS)
  }, [])

  if (!s) return null

  const update = (patch: Partial<Settings>) => setS({ ...s, ...patch })
  const toggleLevel = (l: Level) =>
    update({ goalLevels: s.goalLevels.includes(l) ? s.goalLevels.filter((x) => x !== l) : [...s.goalLevels, l].sort() as Level[] })

  async function save() {
    await setKV('settings', s)
    if (remindersSupported()) {
      if (s!.reminderOn) await scheduleDailyReminder(s!.reminderTime, 0, false).catch(() => false)
      else await cancelDailyReminder()
    }
    onExit()
  }

  // 데이터는 이 기기 브라우저에만 있으니 가끔 백업 파일로 내려받는다
  async function exportBackup() {
    const data = {
      version: 1,
      at: new Date().toISOString(),
      words: await db.words.toArray(),
      cards: await db.cards.toArray(),
      logs: await db.logs.toArray(),
      kv: await db.kv.toArray(),
    }
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `duo-backup-${data.at.slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  async function importBackup(f: File) {
    const data = JSON.parse(await f.text())
    const revive = (c: { fsrs: { dueAt: string; lastReviewAt: string | null } }) => ({
      ...c,
      fsrs: { ...c.fsrs, dueAt: new Date(c.fsrs.dueAt), lastReviewAt: c.fsrs.lastReviewAt ? new Date(c.fsrs.lastReviewAt) : null },
    })
    await db.transaction('rw', db.words, db.cards, db.logs, db.kv, async () => {
      await Promise.all([db.words.clear(), db.cards.clear(), db.logs.clear(), db.kv.clear()])
      await db.words.bulkAdd(data.words)
      await db.cards.bulkAdd(data.cards.map(revive))
      await db.logs.bulkAdd(data.logs)
      await db.kv.bulkAdd(data.kv)
    })
    setMsg('백업을 불러왔습니다.')
    setS(await getSettings())
  }

  return (
    <div className="flex min-h-full flex-col">
      <TopBar title="설정" onBack={onExit} />
      <div className="flex flex-1 flex-col gap-5 px-4 pb-4">
        <Field label="시험 날짜">
          <Input type="date" value={s.examDate} onChange={(e) => update({ examDate: e.target.value })} />
        </Field>
        <Field label="목표 점수">
          <Input type="number" inputMode="numeric" value={s.targetScore} onChange={(e) => update({ targetScore: Number(e.target.value) })} />
        </Field>
        <Field label="단기 목표 날짜" hint="이 날까지 목표 단어를 아래 비율만큼 안다">
          <Input type="date" value={s.goalDate} onChange={(e) => update({ goalDate: e.target.value })} />
        </Field>
        <Field label={`목표 비율 ${Math.round(s.goalRatio * 100)}%`}>
          <input type="range" min={50} max={100} step={5} value={s.goalRatio * 100} onChange={(e) => update({ goalRatio: Number(e.target.value) / 100 })} className="w-full accent-[var(--primary)]" />
        </Field>
        <Field label="목표 수준" hint="Oxford 5000 의 이 수준 단어를 목표로 센다">
          <div className="flex gap-2">
            {LEVELS.map((l) => (
              <button
                key={l}
                onClick={() => toggleLevel(l)}
                className={cn('h-10 flex-1 rounded-md border text-sm font-semibold', s.goalLevels.includes(l) ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
              >
                {l}
              </button>
            ))}
          </div>
        </Field>
        <Field label="하루 새 단어" hint={s.dailyNewMode === 'auto' ? '목표 날짜에 맞춰 자동으로 계산 (5~40개)' : undefined}>
          <div className="flex gap-2">
            {(['auto', 'fixed'] as const).map((m) => (
              <button
                key={m}
                onClick={() => update({ dailyNewMode: m })}
                className={cn('h-10 flex-1 rounded-md border text-sm font-semibold', s.dailyNewMode === m ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
              >
                {m === 'auto' ? '자동' : '직접'}
              </button>
            ))}
          </div>
          {s.dailyNewMode === 'fixed' && (
            <Input type="number" inputMode="numeric" min={0} max={60} value={s.dailyNew} onChange={(e) => update({ dailyNew: Number(e.target.value) })} />
          )}
        </Field>
        <Field label="넘기기 방식" hint="스와이프: 오른쪽 안다 · 왼쪽 모른다 · 위 겨우 / 슬라이더: 뜻 카드를 0~100으로 채점">
          <div className="flex gap-2">
            {(['swipe', 'buttons', 'slider'] as const).map((m) => (
              <button
                key={m}
                onClick={() => update({ inputStyle: m })}
                className={cn('h-10 flex-1 rounded-md border text-sm font-semibold', s.inputStyle === m ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
              >
                {{ swipe: '스와이프', buttons: '버튼', slider: '슬라이더' }[m]}
              </button>
            ))}
          </div>
        </Field>
        {remindersSupported() && (
          <Field label="매일 복습 알림" hint="정한 시간에 오늘 복습할 단어 수를 알려 줍니다">
            <div className="flex gap-2">
              <button
                onClick={() => update({ reminderOn: !s.reminderOn })}
                className={cn('h-12 w-24 rounded-md border text-sm font-semibold', s.reminderOn ? 'border-primary bg-secondary text-secondary-foreground' : 'text-muted-foreground')}
              >
                {s.reminderOn ? '켜짐' : '꺼짐'}
              </button>
              <Input type="time" value={s.reminderTime} disabled={!s.reminderOn} onChange={(e) => update({ reminderTime: e.target.value })} />
            </div>
          </Field>
        )}
        <Field label={`발음 속도 ${s.speechRate.toFixed(1)}배`}>
          <input type="range" min={0.6} max={1.2} step={0.1} value={s.speechRate} onChange={(e) => update({ speechRate: Number(e.target.value) })} className="w-full accent-[var(--primary)]" />
        </Field>
        <Field label="백업" hint="학습 기록은 이 기기에만 저장됩니다. 가끔 내려받아 두세요.">
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={exportBackup}>
              내려받기
            </Button>
            <Button variant="outline" onClick={() => file.current?.click()}>
              불러오기
            </Button>
          </div>
          <input ref={file} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importBackup(e.target.files[0])} />
          {msg && <p className="text-sm text-success">{msg}</p>}
        </Field>
      </div>
      <div className="action-bar sticky bottom-0 bg-background/90 backdrop-blur">
        <Button size="lg" className="w-full" onClick={save}>
          저장
        </Button>
      </div>
    </div>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-semibold">{label}</span>
      {hint && <span className="-mt-1 text-xs text-muted-foreground">{hint}</span>}
      {children}
    </div>
  )
}
