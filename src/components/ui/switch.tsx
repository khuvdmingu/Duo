import { cn } from '@/lib/utils'

/**
 * 켜짐/꺼짐 모양 (12/19 접근성 S3, 설정·듣기·도파민 모드에 따로 있던 세 벌을 하나로).
 * 모양만 그린다: 누르는 건 바깥 button 이 하고, 그 button 에 role="switch" aria-checked 를 준다.
 * 꺼짐 바탕도 테두리(--input)로 카드와 3:1 이상 갈리게 (V4)
 * iOS 화면 모양에서는 src/hig.css 가 data-slot="switch" 를 보고 애플 스위치 모양(초록 바탕, 흰 손잡이)으로 바꾼다 (12/25)
 */
export function SwitchMark({ on, className }: { on: boolean; className?: string }) {
  return (
    <span aria-hidden data-slot="switch" data-on={on ? '' : undefined} className={cn('relative inline-block h-7 w-12 shrink-0 rounded-full border-2 transition-colors', on ? 'border-primary bg-primary' : 'border-input bg-muted', className)}>
      {/* 켜짐 자리는 칸 너비에서 잰다: 22px 로 박아 두면 글자를 키웠을 때(칸과 손잡이는 rem 으로 커진다) 손잡이가 가운데에서 멈췄다 (12/24 QA) */}
      {/* 위아래는 가운데에 둔다: top 을 rem 으로 주면 테두리(2px)는 그대로라 큰 글자에서 손잡이가 1px 위로 올라갔다 (12/25) */}
      <span className={cn('absolute top-1/2 size-5 -translate-y-1/2 rounded-full transition-all', on ? 'left-[calc(100%-1.375rem)] bg-background' : 'left-0.5 bg-muted-foreground')} />
    </span>
  )
}
