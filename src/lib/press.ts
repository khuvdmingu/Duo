import type { KeyboardEvent } from 'react'

/**
 * 단추가 아닌 칸을 누르게 할 때 (12/19 접근성 A4): 화면 읽기·자판에서도 단추처럼.
 * 새로 만들 땐 <button> 을 쓰고, 문단처럼 글 모양을 지켜야 하는 곳에만 쓴다.
 */
export function pressable(fn: () => void, label?: string) {
  return {
    role: 'button' as const,
    tabIndex: 0,
    ...(label ? { 'aria-label': label } : {}),
    onClick: fn,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        fn()
      }
    },
  }
}
