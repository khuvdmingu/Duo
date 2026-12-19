import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md font-semibold transition-colors select-none disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98] [&_svg]:size-5 [&_svg]:shrink-0',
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
        default: 'h-12 px-5 text-base',
        // 누르는 크기 (12/19 접근성 T1): 작은 단추 44px, 아이콘 단추 48px (안드로이드 권장 48dp)
        sm: 'h-11 px-3 text-sm',
        lg: 'h-14 px-6 text-lg',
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
  return (
    <button
      data-slot="button"
      data-variant={variant ?? 'default'}
      className={cn(buttonVariants({ variant, size }), iconStart && !custom && size !== 'icon' && OPTICAL[size ?? 'default'], className)}
      {...props}
    >
      {children}
    </button>
  )
}
