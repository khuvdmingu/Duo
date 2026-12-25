import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  // 12/20 (12/14 U5): 한 줄 고정(whitespace-nowrap)과 고정 높이를 풀었다 — 글자 크기를 키우거나 자리가 좁으면 글이 두 줄로 접히고
  // 단추가 같이 커진다(예전엔 글이 단추 밖으로 넘쳐 잘렸다). 두 줄이면 줄 길이를 고르게(text-balance)
  'inline-flex items-center justify-center gap-2 rounded-md text-center leading-tight font-semibold text-balance transition-colors select-none disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98] [&_svg]:size-5 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:opacity-90',
        secondary: 'bg-secondary text-secondary-foreground hover:opacity-90',
        outline: 'border bg-card text-foreground hover:bg-muted',
        ghost: 'text-foreground hover:bg-muted',
        success: 'bg-success text-primary-foreground hover:opacity-90',
        danger: 'bg-danger text-primary-foreground hover:opacity-90',
      },
      size: {
        default: 'min-h-12 px-5 py-2 text-base',
        // 누르는 크기 (12/19 접근성 T1): 작은 단추 44px, 아이콘 단추 48px (안드로이드 권장 48dp)
        sm: 'min-h-11 px-3 py-1.5 text-sm',
        lg: 'min-h-14 px-6 py-2 text-lg',
        icon: 'size-12',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

/**
 * 시각 보정: 앞에 아이콘이 붙은 버튼은 아이콘 쪽 여백을 4px 줄인다.
 * 아이콘은 글자보다 가볍고 그림 안에 빈 테두리가 있어서, 양옆을 똑같이 두면 덩어리가 오른쪽으로 밀려 보인다.
 * (부르는 쪽이 px·pl 을 직접 주면 그 값을 따른다)
 */
const OPTICAL: Record<string, string> = { default: 'pl-4', lg: 'pl-5', sm: 'pl-2' }

export function Button({ className, variant, size, children, ...props }: ButtonProps) {
  const first = React.Children.toArray(children)[0]
  const iconStart = React.isValidElement(first) && typeof first.type !== 'string'
  const custom = /(^|\s)(px|pl)-/.test(className ?? '')
  // 부르는 쪽이 높이(h-·size-)를 직접 주면 그 높이를 지킨다 (최소 높이가 덮어쓰지 않게)
  const fixedH = /(^|\s)(h|size)-/.test(className ?? '')
  return (
    <button
      data-slot="button"
      data-variant={variant ?? 'default'}
      data-size={size ?? 'default'}
      className={cn(buttonVariants({ variant, size }), iconStart && !custom && size !== 'icon' && OPTICAL[size ?? 'default'], fixedH && 'min-h-0', className)}
      {...props}
    >
      {children}
    </button>
  )
}
