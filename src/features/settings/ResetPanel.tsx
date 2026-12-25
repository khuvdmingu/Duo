import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { DateField } from '@/components/ui/picker'
import { ask } from '@/lib/ask'
import { dayText } from '@/lib/calendar'
import { dayKey } from '@/srs/streak'
import { applyReset, planReset, type ResetPlan } from '@/srs/reset'

/** 공부 기록 되돌리기: 날짜를 골라 → 바뀔 내용 보기 → 되돌리기 (자동 백업을 먼저 만든다) */
export function ResetPanel() {
  const today = dayKey()
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)
  const [plan, setPlan] = useState<ResetPlan | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const a = from <= to ? from : to
  const b = from <= to ? to : from

  // 세는 동안 날짜를 바꾸면 앞 기간의 결과는 버린다 (12/25: 바꾼 기간에 앞 기간의 수가 붙었다)
  const lookSeq = useRef(0)
  const dropPlan = () => {
    lookSeq.current++
    setPlan(null)
  }

  async function look() {
    const my = ++lookSeq.current
    setBusy(true)
    setMsg('')
    try {
      const p = await planReset(a, b)
      if (my === lookSeq.current) setPlan(p)
    } catch (e) {
      setMsg(`되돌릴 내용을 세지 못했어요. 다시 눌러 주세요. (${e instanceof Error ? e.message : String(e)})`)
    } finally {
      setBusy(false)
    }
  }

  async function run() {
    if (!plan) return
    const ok = await ask({
      title: '학습 기록을 되돌릴까요?',
      facts: [['기간', a === b ? dayText(a, true) : `${dayText(a, true)} ~ ${dayText(b, true)}`]],
      text: '바로 전 상태를 자동 백업에 먼저 저장해요. 마음이 바뀌면 「학습 기록 백업」의 자동 백업에서 되살릴 수 있어요.',
      yes: '되돌리기',
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      await applyReset(a, b)
      setMsg('되돌렸어요. 화면을 새로 불러올게요.')
      setTimeout(() => window.location.reload(), 900)
    } catch (e) {
      setMsg(`되돌리지 못했어요. 기록은 그대로예요. (${e instanceof Error ? e.message : String(e)})`)
      setBusy(false)
    }
  }

  const nothing = plan && !plan.logs && !plan.newAgain && !plan.knownAgain && !plan.days && !plan.batches && !plan.compose
  return (
    <div className="flex flex-col gap-3">
      {/* 글자를 키우거나 폭이 좁으면 두 줄로 (12/23: 날짜 칸이 줄지 않아 화면이 옆으로 밀렸다) */}
      <div className="flex flex-wrap items-center gap-2">
        <DateField label="시작 날짜" short value={from} max={today} onChange={(k) => (setFrom(k), dropPlan())} className="w-auto min-w-[9.5rem] flex-1" />
        <span className="text-muted-foreground">~</span>
        <DateField label="끝 날짜" short value={to} max={today} onChange={(k) => (setTo(k), dropPlan())} className="w-auto min-w-[9.5rem] flex-1" />
      </div>
      {!plan ? (
        <Button variant="outline" disabled={busy} onClick={() => void look()}>
          되돌릴 내용 보기
        </Button>
      ) : nothing ? (
        <p className="text-sm text-muted-foreground">이 기간엔 학습 기록이 없어요.</p>
      ) : (
        <div className="flex flex-col gap-3 rounded-md border border-danger/40 bg-danger-soft/40 px-4 py-3">
          <ul className="flex flex-col gap-1 text-note leading-6">
            <li>답 기록 {plan.logs}개를 지워요.</li>
            {plan.newAgain > 0 && <li>이 기간에 처음 배운 단어 {plan.newAgain}개는 다시 새 단어가 돼요.</li>}
            {plan.knownAgain > 0 && <li>「아는 단어」로 뺀 {plan.knownAgain}개도 다시 새 단어가 돼요.</li>}
            {plan.replay > 0 && <li>전에 배우던 카드 {plan.replay}장은 남은 기록으로 복습 날짜를 다시 계산해요.</li>}
            {plan.days > 0 && <li>출석, 연속 학습 {plan.days}일 기록을 지워요.</li>}
            {plan.batches > 0 && <li>빠른 거르기 기록 {plan.batches}개를 지워요.</li>}
            {plan.compose > 0 && <li>문장 만들기 기록 {plan.compose}개를 지우고 약점을 다시 계산해요.</li>}
          </ul>
          <p className="text-cap text-muted-foreground">
            되돌리기 직전 상태는 자동 백업에 남아요.
          </p>
          <div className="flex gap-2">
            <Button variant="ghost" className="flex-1" disabled={busy} onClick={() => setPlan(null)}>
              그만두기
            </Button>
            <Button className="flex-1 bg-danger text-background" disabled={busy} onClick={() => void run()}>
              되돌리기
            </Button>
          </div>
        </div>
      )}
      {msg && <p className="text-sm text-muted-foreground">{msg}</p>}
    </div>
  )
}
