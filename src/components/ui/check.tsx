import { Check, Minus } from 'lucide-react'
import { cn } from '@/lib/utils'

/** 체크 상자 (12/23): 기본 체크 상자 대신. 'mixed' 는 묶음 가운데 일부만 켜진 것. 보이는 상자는 24px, 누르는 자리는 44px */
export function CheckBox({ checked, label, disabled, onChange }: { checked: boolean | 'mixed'; label: string; disabled?: boolean; onChange: (on: boolean) => void }) {
  const on = checked !== false
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      // 일부만 켜졌으면 누를 때 전부 켠다
      onClick={() => onChange(checked !== true)}
      className={cn('tap-44 grid size-6 shrink-0 place-items-center rounded-[8px] border-2 transition-colors disabled:opacity-50', on ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-card')}
    >
      {checked === 'mixed' ? <Minus className="size-4" strokeWidth={3} aria-hidden /> : on && <Check className="size-4" strokeWidth={3} aria-hidden />}
    </button>
  )
}
