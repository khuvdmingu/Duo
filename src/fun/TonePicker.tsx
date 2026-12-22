import { Check } from 'lucide-react'
import type { Settings } from '@/data/types'
import { cn } from '@/lib/utils'
import { TONES, toggleTone, tonesOf } from './tones'

/** 설정 → 도파민 모드 → 주접 채팅 → 말투 (12/22). 여러 개 고르면 반응마다 섞여 나오고, 하나는 늘 남는다 */
export function TonePicker({ value, onChange }: { value: Settings['hypeTones']; onChange: (v: NonNullable<Settings['hypeTones']>) => void }) {
  const on = tonesOf(value).map((t) => t.key)
  return (
    <div role="group" aria-label="채팅 말투" className="flex flex-col gap-2 rounded-xl bg-muted/40 p-3">
      <span className="text-note font-semibold">채팅 말투</span>
      <p className="text-cap leading-5 break-keep text-muted-foreground">여러 개 고르면 반응마다 섞여 나와요.</p>
      {TONES.map((t) => {
        const sel = on.includes(t.key)
        return (
          <button
            key={t.key}
            role="checkbox"
            aria-checked={sel}
            onClick={() => onChange(toggleTone(value, t.key))}
            className={cn('flex items-center gap-3 rounded-lg border bg-card px-3 py-2 text-left', sel && 'border-primary bg-primary/10')}
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-note font-semibold">
                {t.emoji} {t.title}
              </span>
              <span className="text-cap leading-5 break-keep text-muted-foreground">맞힘: {t.sample[0]}</span>
              <span className="text-cap leading-5 break-keep text-muted-foreground">틀림: {t.sample[1]}</span>
            </span>
            <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full border', sel ? 'border-primary bg-primary text-primary-foreground' : 'text-transparent')} aria-hidden>
              <Check className="size-4" />
            </span>
          </button>
        )
      })}
    </div>
  )
}
