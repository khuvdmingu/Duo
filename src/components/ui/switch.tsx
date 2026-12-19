import { cn } from '@/lib/utils'

/**
 * 켜짐/꺼짐 모양 (12/19 접근성 S3, 설정·듣기·도파민 모드에 따로 있던 세 벌을 하나로).
 * 모양만 그린다: 누르는 건 바깥 button 이 하고, 그 button 에 role="switch" aria-checked 를 준다.
 * 꺼짐 바탕도 테두리(--input)로 카드와 3:1 이상 갈리게 (V4)
 */
export function SwitchMark({ on, className }: { on: boolean; className?: string }) {
  return (
    <span aria-hidden className={cn('relative inline-block h-7 w-12 shrink-0 rounded-full border-2 transition-colors', on ? 'border-primary bg-primary' : 'border-input bg-muted', className)}>
      <span className={cn('absolute top-0.5 size-5 rounded-full transition-all', on ? 'left-[22px] bg-background' : 'left-0.5 bg-muted-foreground')} />
    </span>
  )
}
