import type { PointerEvent } from 'react'

/**
 * 작은 칸이 촘촘한 그림(연간 학습, 숙련도 막대)에서 손가락을 대거나 문지른 칸의 data-k 를 알려 준다 (12/23).
 * 예전엔 title 말풍선이라 마우스를 올려야만 보였고, 폰에서는 숫자를 볼 길이 없었다.
 */
export function scrub(pick: (k: string) => void) {
  const at = (e: PointerEvent) => {
    const k = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-k]')?.dataset.k
    if (k) pick(k)
  }
  return { onPointerDown: at, onPointerMove: at }
}
