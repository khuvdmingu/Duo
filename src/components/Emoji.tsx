import { cn } from '@/lib/utils'

/*
 * 3D 이모지 (Microsoft Fluent Emoji 3D, MIT 라이선스 — public/emoji/)
 * 포인트로만 쓴다: 연속 학습 불꽃, 끝 화면, 목표, 빠른 버튼, 단계 안내.
 * 뒤로·되돌리기 같은 작은 조작 아이콘은 lucide 선 아이콘을 그대로 쓴다.
 */
export type EmojiName =
  | 'fire'
  | 'trophy'
  | 'brain'
  | 'eyes'
  | 'bullseye'
  | 'check-mark-button'
  | 'chart-increasing'
  | 'memo'
  | 'smiling-face-with-sunglasses'
  | 'party-popper'
  | 'card-index-dividers'

export function Emoji({ name, className }: { name: EmojiName | string; className?: string }) {
  return (
    <img
      src={`${import.meta.env.BASE_URL}emoji/${name}.webp`}
      alt=""
      aria-hidden
      draggable={false}
      className={cn('pointer-events-none inline-block shrink-0 select-none object-contain', className)}
    />
  )
}
